import { delay, http, HttpResponse } from 'msw';
import type {
  CaptainRequest,
  CurrentUser,
  LineupIssue,
  Team,
  TeamIssueCode,
  TeamRequest,
  TeamRulesRequest,
  TieBreak,
} from '@/api/models';
import { addPlayerProblem, byStrength, teamIssues, teamStrength } from '@/features/teams/roster';
import {
  DEFAULT_TEAM_RULES,
  neededPlayers,
  relayFits,
  teamRulesFromRequest,
  TIE_BREAKS,
} from '@/features/teams/rules';
import { db } from '../data';
import { toPlayerSummary } from '../registrations';
import type { TeamRecord } from '../team-tournament';
import { accountByEmail, accountFrom } from './auth';
import { normalize, problem } from './utils';

const between = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

const optionalBetween = (value: unknown, min: number, max: number) =>
  value == null || between(value, min, max);

export const teamRulesLocked = (tournamentId: string) => {
  const events = new Set(db.events.filter((e) => e.tournamentId === tournamentId).map((e) => e.id));
  return db.draws.some((d) => events.has(d.eventId) && d.status === 'PUBLISHED');
};

function invalidFields(
  body: TeamRulesRequest,
  disciplines: string[],
  relay: { step: number; target: number } | null,
) {
  const fields: string[] = [];
  const check = (ok: boolean, field: string) => ok || fields.push(field);
  check(between(body.minPlayers, 1, 30), 'minPlayers');
  check(between(body.maxPlayers, 1, 30) && body.maxPlayers >= body.minPlayers, 'maxPlayers');
  check(optionalBetween(body.minWomen, 0, 30), 'minWomen');
  check(optionalBetween(body.minMen, 0, 30), 'minMen');
  check(
    optionalBetween(body.maxWomen, 0, 30) && (body.maxWomen ?? 30) >= (body.minWomen ?? 0),
    'maxWomen',
  );
  check(optionalBetween(body.maxMen, 0, 30) && (body.maxMen ?? 30) >= (body.minMen ?? 0), 'maxMen');
  check(
    Array.isArray(body.slots) &&
      body.slots.length >= 1 &&
      body.slots.length <= 20 &&
      body.slots.every((d) => disciplines.includes(d)),
    'slots',
  );
  check(optionalBetween(body.maxMatchesPerPlayer, 1, 20), 'maxMatchesPerPlayer');
  check(optionalBetween(body.lineupDeadlineMinutes, 0, 10080), 'lineupDeadlineMinutes');
  check(optionalBetween(body.maxCourtsPerTie, 1, 20), 'maxCourtsPerTie');
  const points = body.tiePoints ?? DEFAULT_TEAM_RULES.tiePoints;
  check(
    [points.win, points.draw, points.loss, points.forfeit].every((p) => between(p, 0, 10)),
    'tiePoints',
  );
  const breaks = body.tieBreaks ?? [];
  check(
    breaks.every((b) => TIE_BREAKS.includes(b)) && new Set(breaks).size === breaks.length,
    'tieBreaks',
  );
  if (fields.length === 0) {
    const needed = neededPlayers(
      body.slots,
      body.maxMatchesPerPlayer ?? null,
      body.forbiddenCombinations ?? [],
    );
    const mixed =
      body.maxWomen != null ||
      body.maxMen != null ||
      (body.minWomen ?? 0) > 0 ||
      (body.minMen ?? 0) > 0;
    if (mixed) {
      check((body.maxWomen ?? body.maxPlayers) >= needed.women, 'maxWomen');
      check((body.maxMen ?? body.maxPlayers) >= needed.men, 'maxMen');
    } else {
      check(body.maxPlayers >= needed.players, 'maxPlayers');
    }
    if (relay) check(relayFits(body.slots.length, relay.step, relay.target), 'slots');
  }
  return fields;
}

const ISSUE_MESSAGES: Record<TeamIssueCode, string> = {
  TEAM_SIZE: 'The roster size is outside the limits',
  NOT_ENOUGH_WOMEN: 'Not enough women',
  NOT_ENOUGH_MEN: 'Not enough men',
  TOO_MANY_WOMEN: 'Too many women',
  TOO_MANY_MEN: 'Too many men',
  PLAYER_NOT_IN_TEAM_CLUB: 'A player is not from the club of the team',
};

const rosterOf = (team: TeamRecord) =>
  team.playerIds.flatMap((id) => db.players.filter((p) => p.id === id));

const rulesOf = (tournamentId: string) => db.teamRules.find((r) => r.tournamentId === tournamentId);

const drawPublished = (eventId: string) =>
  db.draws.some((d) => d.eventId === eventId && d.status === 'PUBLISHED');

const asRoster = (players: ReturnType<typeof rosterOf>) =>
  players.map((p) => ({ ...p, clubId: p.club.id }));

export const playsTies = (teamId: string) =>
  db.ties.some((t) => t.teamA?.id === teamId || t.teamB?.id === teamId);

function dropDraftDraw(eventId: string) {
  db.draws = db.draws.filter((d) => d.eventId !== eventId || d.status === 'PUBLISHED');
}

export function eventTeams(eventId: string) {
  return db.teams.filter((t) => t.eventId === eventId).map((t) => toTeam(t, undefined));
}

function toTeam(team: TeamRecord, viewer: CurrentUser | undefined): Team {
  const players = rosterOf(team);
  const rules = rulesOf(team.tournamentId);
  const issues: LineupIssue[] = rules
    ? teamIssues(rules, asRoster(players), team.clubId).map((code) => ({
        code,
        slot: null,
        playerId: null,
        message: ISSUE_MESSAGES[code],
      }))
    : [];
  const account = db.captainAccounts.find((a) => a.id === team.managerAccountId);
  const sees =
    viewer !== undefined && (viewer.role !== 'TEAM_MANAGER' || viewer.id === team.managerAccountId);
  return {
    id: team.id,
    tournamentId: team.tournamentId,
    eventId: team.eventId,
    name: team.name,
    clubId: team.clubId,
    clubName: db.clubs.find((c) => c.id === team.clubId)?.name ?? null,
    managerAccountId: team.managerAccountId,
    captain:
      sees && team.captain
        ? { ...team.captain, status: account?.loggedIn ? 'ACTIVE' : 'INVITED' }
        : null,
    playerCount: players.length,
    strength: teamStrength(players),
    strengthOverride: team.strengthOverride,
    issues,
    players: sees ? players.map(toPlayerSummary) : null,
    createdAt: team.createdAt,
  };
}

const forbidden = () => problem(403, 'FORBIDDEN', 'Not allowed');

const temporaryPassword = () =>
  Array.from(
    { length: 10 },
    () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)],
  ).join('');

function invalidTeam(body: Partial<TeamRequest>) {
  const fields: { field: string; message: string }[] = [];
  if (typeof body.name !== 'string' || body.name.trim() === '' || body.name.length > 100) {
    fields.push({ field: 'name', message: 'invalid' });
  }
  if (body.clubId != null && !db.clubs.some((c) => c.id === body.clubId)) {
    fields.push({ field: 'clubId', message: 'invalid' });
  }
  if (
    body.strengthOverride != null &&
    (typeof body.strengthOverride !== 'number' || body.strengthOverride < 0)
  ) {
    fields.push({ field: 'strengthOverride', message: 'invalid' });
  }
  return fields;
}

const nameUsed = (eventId: string, name: string, except?: string) =>
  db.teams.some(
    (t) => t.eventId === eventId && t.id !== except && normalize(t.name) === normalize(name),
  );

function findTeam(request: Request, teamId: unknown) {
  const viewer = accountFrom(request);
  const team = db.teams.find((t) => t.id === teamId);
  return { viewer, team };
}

function sendEmail(to: string, subject: string, body: string) {
  db.sentEmails = [...db.sentEmails, { to, subject, body, sentAt: new Date().toISOString() }];
}

export const teamHandlers = [
  http.get('/api/tournaments/:tournamentId/team-rules', async ({ params }) => {
    await delay();
    const tournament = db.tournaments.find((t) => t.id === params.tournamentId);
    if (!tournament) return problem(404, 'TOURNAMENT_NOT_FOUND', 'Tournament not found');
    const rules = db.teamRules.find((r) => r.tournamentId === tournament.id);
    if (!rules) return problem(404, 'TEAM_RULES_NOT_FOUND', 'Team rules not set yet');
    return HttpResponse.json({ ...rules, locked: teamRulesLocked(tournament.id) });
  }),

  http.put('/api/tournaments/:tournamentId/team-rules', async ({ params, request }) => {
    await delay();
    const tournament = db.tournaments.find((t) => t.id === params.tournamentId);
    if (!tournament) return problem(404, 'TOURNAMENT_NOT_FOUND', 'Tournament not found');
    if (tournament.competitionType !== 'TEAM') {
      return problem(409, 'NOT_A_TEAM_COMPETITION', 'Not a team tournament');
    }
    if (teamRulesLocked(tournament.id)) {
      return problem(409, 'TEAM_RULES_LOCKED', 'A draw of the tournament is published');
    }

    const body = (await request.json()) as TeamRulesRequest;
    const relay =
      tournament.playMode === 'RELAY' && tournament.relayStep
        ? { step: tournament.relayStep, target: tournament.scoring?.pointsToWin ?? 21 }
        : null;
    const fields = invalidFields(body, tournament.disciplines ?? [], relay);
    if (fields.length > 0) {
      return problem(
        400,
        'VALIDATION_FAILED',
        'Invalid team rules',
        fields.map((field) => ({ field, message: 'invalid' })),
      );
    }

    const saved: TeamRulesRequest = {
      ...body,
      minWomen: body.minWomen ?? 0,
      minMen: body.minMen ?? 0,
      maxWomen: body.maxWomen ?? null,
      maxMen: body.maxMen ?? null,
      maxMatchesPerPlayer: body.maxMatchesPerPlayer ?? null,
      strengthOrder: body.strengthOrder ?? false,
      lineupDeadlineMinutes: body.lineupDeadlineMinutes ?? 30,
      rosterRule: body.rosterRule ?? 'TEAM_CLUB',
      disciplineGenders: body.disciplineGenders ?? true,
      forbiddenCombinations: body.forbiddenCombinations ?? [],
      matchOrder: relay ? 'FIXED' : (body.matchOrder ?? 'FIXED'),
      simultaneousMatches: relay ? false : (body.simultaneousMatches ?? true),
      maxCourtsPerTie: relay ? null : (body.maxCourtsPerTie ?? null),
      tiePoints: body.tiePoints ?? DEFAULT_TEAM_RULES.tiePoints,
      tieBreaks: (body.tieBreaks ?? [...TIE_BREAKS]) as TieBreak[],
    };
    const rules = teamRulesFromRequest(tournament.id, saved, false);
    db.teamRules = [...db.teamRules.filter((r) => r.tournamentId !== tournament.id), rules];
    return HttpResponse.json(rules);
  }),

  http.get('/api/events/:eventId/teams', async ({ params, request }) => {
    await delay();
    const event = db.events.find((e) => e.id === params.eventId);
    if (!event) return problem(404, 'EVENT_NOT_FOUND', 'Event not found');
    const viewer = accountFrom(request);
    const teams = db.teams.filter((t) => t.eventId === event.id).map((t) => toTeam(t, viewer));
    return HttpResponse.json(teams.sort(byStrength));
  }),

  http.post('/api/events/:eventId/teams', async ({ params, request }) => {
    await delay();
    const viewer = accountFrom(request);
    if (viewer?.role === 'TEAM_MANAGER' || viewer?.role === 'CLUB') return forbidden();
    const event = db.events.find((e) => e.id === params.eventId);
    if (!event) return problem(404, 'EVENT_NOT_FOUND', 'Event not found');
    const tournament = db.tournaments.find((t) => t.id === event.tournamentId);
    if (tournament?.competitionType !== 'TEAM') {
      return problem(409, 'NOT_A_TEAM_COMPETITION', 'Not a team tournament');
    }
    if (!rulesOf(event.tournamentId)) {
      return problem(409, 'TEAM_RULES_NOT_FOUND', 'Team rules not set yet');
    }
    if (drawPublished(event.id)) return problem(409, 'DRAW_PUBLISHED', 'The draw is published');
    const body = (await request.json()) as TeamRequest;
    const fields = invalidTeam(body);
    if (fields.length > 0) return problem(400, 'VALIDATION_FAILED', 'Invalid team', fields);
    if (nameUsed(event.id, body.name)) {
      return problem(409, 'TEAM_NAME_ALREADY_USED', 'A team of the event has this name');
    }
    const team: TeamRecord = {
      id: crypto.randomUUID(),
      tournamentId: event.tournamentId,
      eventId: event.id,
      name: body.name.trim(),
      clubId: body.clubId ?? null,
      playerIds: [],
      managerAccountId: null,
      captain: null,
      strengthOverride: body.strengthOverride ?? null,
      createdAt: new Date().toISOString(),
    };
    db.teams = [...db.teams, team];
    dropDraftDraw(team.eventId);
    return HttpResponse.json(toTeam(team, viewer), { status: 201 });
  }),

  http.get('/api/teams/mine', async ({ request }) => {
    await delay();
    const viewer = accountFrom(request);
    if (viewer?.role !== 'TEAM_MANAGER') return forbidden();
    return HttpResponse.json(
      db.teams.filter((t) => t.managerAccountId === viewer.id).map((t) => toTeam(t, viewer)),
    );
  }),

  http.get('/api/teams/:teamId', async ({ params, request }) => {
    await delay();
    const { viewer, team } = findTeam(request, params.teamId);
    if (!team) return problem(404, 'TEAM_NOT_FOUND', 'Team not found');
    return HttpResponse.json(toTeam(team, viewer));
  }),

  http.patch('/api/teams/:teamId', async ({ params, request }) => {
    await delay();
    const { viewer, team } = findTeam(request, params.teamId);
    if (viewer?.role === 'TEAM_MANAGER' || viewer?.role === 'CLUB') return forbidden();
    if (!team) return problem(404, 'TEAM_NOT_FOUND', 'Team not found');
    const body = (await request.json()) as TeamRequest;
    const fields = invalidTeam(body);
    if (fields.length > 0) return problem(400, 'VALIDATION_FAILED', 'Invalid team', fields);
    if (nameUsed(team.eventId, body.name, team.id)) {
      return problem(409, 'TEAM_NAME_ALREADY_USED', 'A team of the event has this name');
    }
    const override =
      body.strengthOverride === undefined ? team.strengthOverride : body.strengthOverride;
    if (override !== team.strengthOverride && drawPublished(team.eventId)) {
      return problem(409, 'DRAW_PUBLISHED', 'The draw is published');
    }
    const clubId = body.clubId === undefined ? team.clubId : body.clubId;
    if (override !== team.strengthOverride || clubId !== team.clubId) dropDraftDraw(team.eventId);
    team.name = body.name.trim();
    team.clubId = clubId;
    team.strengthOverride = override;
    return HttpResponse.json(toTeam(team, viewer));
  }),

  http.delete('/api/teams/:teamId', async ({ params, request }) => {
    await delay();
    const { viewer, team } = findTeam(request, params.teamId);
    if (viewer?.role === 'TEAM_MANAGER' || viewer?.role === 'CLUB') return forbidden();
    if (!team) return problem(404, 'TEAM_NOT_FOUND', 'Team not found');
    if (playsTies(team.id)) return problem(409, 'TEAM_IN_TIE', 'The team plays ties');
    if (drawPublished(team.eventId)) return problem(409, 'DRAW_PUBLISHED', 'The draw is published');
    db.teams = db.teams.filter((t) => t.id !== team.id);
    dropDraftDraw(team.eventId);
    return new HttpResponse(null, { status: 204 });
  }),

  http.post('/api/teams/:teamId/members', async ({ params, request }) => {
    await delay();
    const { viewer, team } = findTeam(request, params.teamId);
    if (viewer?.role === 'CLUB') return forbidden();
    if (!team) return problem(404, 'TEAM_NOT_FOUND', 'Team not found');
    if (viewer?.role === 'TEAM_MANAGER' && team.managerAccountId !== viewer.id) {
      return problem(403, 'NOT_TEAM_MANAGER', 'Not the captain of this team');
    }
    const { playerId } = (await request.json()) as { playerId?: string };
    const player = db.players.find((p) => p.id === playerId);
    if (!player) return problem(400, 'INVALID_PLAYER', 'Unknown player');
    const rules = rulesOf(team.tournamentId);
    if (!rules) return problem(409, 'TEAM_RULES_NOT_FOUND', 'Team rules not set yet');
    const event = db.events.find((e) => e.id === team.eventId);
    const tournamentTeams = db.teams.filter((t) => t.tournamentId === team.tournamentId);
    const issue = addPlayerProblem({
      rules,
      roster: rosterOf(team),
      teamClubId: team.clubId,
      player: { ...player, clubId: player.club.id },
      otherTeamOf: (id) =>
        tournamentTeams.find((t) => t.id !== team.id && t.playerIds.includes(id))?.id ?? null,
      birthYears: { min: event?.minBirthYear ?? null, max: event?.maxBirthYear ?? null },
    });
    if (issue === 'PLAYER_IN_TEAM') return HttpResponse.json(toTeam(team, viewer));
    if (issue) return problem(409, issue, 'The player cannot join this team');
    team.playerIds = [...team.playerIds, player.id];
    dropDraftDraw(team.eventId);
    return HttpResponse.json(toTeam(team, viewer));
  }),

  http.delete('/api/teams/:teamId/members/:playerId', async ({ params, request }) => {
    await delay();
    const { viewer, team } = findTeam(request, params.teamId);
    if (viewer?.role === 'CLUB') return forbidden();
    if (!team) return problem(404, 'TEAM_NOT_FOUND', 'Team not found');
    if (viewer?.role === 'TEAM_MANAGER' && team.managerAccountId !== viewer.id) {
      return problem(403, 'NOT_TEAM_MANAGER', 'Not the captain of this team');
    }
    if (!team.playerIds.includes(String(params.playerId))) {
      return problem(404, 'TEAM_MEMBER_NOT_FOUND', 'Not a player of this team');
    }
    team.playerIds = team.playerIds.filter((id) => id !== params.playerId);
    dropDraftDraw(team.eventId);
    const captain = team.captain;
    if (captain && captain.playerId === params.playerId)
      team.captain = { ...captain, playerId: null };
    return HttpResponse.json(toTeam(team, viewer));
  }),

  http.put('/api/teams/:teamId/captain', async ({ params, request }) => {
    await delay();
    const { viewer, team } = findTeam(request, params.teamId);
    if (viewer?.role === 'TEAM_MANAGER' || viewer?.role === 'CLUB') return forbidden();
    if (!team) return problem(404, 'TEAM_NOT_FOUND', 'Team not found');
    const body = (await request.json()) as CaptainRequest;
    const playerId = body.playerId ?? null;
    if (playerId !== null && !team.playerIds.includes(playerId)) {
      return problem(400, 'PLAYER_NOT_IN_TEAM', 'Not a player of this team');
    }
    const player = db.players.find((p) => p.id === playerId);
    const email = (body.email?.trim() || player?.email || '').toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return problem(400, 'VALIDATION_FAILED', 'An email is needed', [
        { field: 'email', message: 'invalid' },
      ]);
    }
    const existing = accountByEmail(email);
    if (existing && existing.role !== 'TEAM_MANAGER') {
      return problem(409, 'EMAIL_USED_BY_OTHER_ROLE', 'This email is used by another account');
    }
    const link = `${location.origin}/login?email=${encodeURIComponent(email)}`;
    let account = db.captainAccounts.find((a) => a.email === email);
    if (!account) {
      account = { id: crypto.randomUUID(), email, password: temporaryPassword(), loggedIn: false };
      db.captainAccounts = [...db.captainAccounts, account];
    } else if (!account.loggedIn) {
      account.password = temporaryPassword();
    }
    sendEmail(
      email,
      `Captain of ${team.name}`,
      account.loggedIn
        ? `You are the captain of ${team.name}. ${link}`
        : `You are the captain of ${team.name}. Log in at ${link} with the password ${account.password}.`,
    );
    team.managerAccountId = account.id;
    team.captain = {
      email,
      playerId,
      status: account.loggedIn ? 'ACTIVE' : 'INVITED',
      invitedAt: new Date().toISOString(),
    };
    return HttpResponse.json(toTeam(team, viewer));
  }),

  http.delete('/api/teams/:teamId/captain', async ({ params, request }) => {
    await delay();
    const { viewer, team } = findTeam(request, params.teamId);
    if (viewer?.role === 'TEAM_MANAGER' || viewer?.role === 'CLUB') return forbidden();
    if (!team) return problem(404, 'TEAM_NOT_FOUND', 'Team not found');
    team.captain = null;
    team.managerAccountId = null;
    return HttpResponse.json(toTeam(team, viewer));
  }),
];
