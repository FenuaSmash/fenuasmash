import type {
  Club,
  Court,
  Draw,
  DrawEntry,
  Event,
  LineupStatus,
  Match,
  Tie,
  Gender,
  Player,
  TeamCaptain,
  TeamRules,
  Tournament,
} from '@/api/models';
import {
  DEFAULT_TEAM_RULES,
  teamRulesFromRequest,
  toTeamRulesRequest,
} from '@/features/teams/rules';
import { makeDraw } from '@/features/draw/algorithm';
import type { SlotChoice } from '@/features/teams/lineup';
import { teamStrength } from '@/features/teams/roster';
import { layTie } from '@/features/schedule/tie-planner';
import { tieResult } from '@/features/teams/results';
import { createTies } from '@/features/teams/ties';
import { seededRandom } from './matches';

export const TEAM_TOURNAMENT_ID = '10000000-0000-4000-8000-000000000003';

export type TeamRecord = {
  id: string;
  tournamentId: string;
  eventId: string;
  name: string;
  clubId: string | null;
  playerIds: string[];
  managerAccountId: string | null;
  captain: TeamCaptain | null;
  strengthOverride: number | null;
  createdAt: string;
};

export type CaptainAccount = {
  id: string;
  email: string;
  password: string;
  loggedIn: boolean;
};

export type LineupRecord = {
  tieId: string;
  teamId: string;
  status: LineupStatus;
  slots: SlotChoice[];
  submittedAt: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  reopenedUntil: string | null;
  updatedBy: 'CAPTAIN' | 'ORGANIZER' | null;
};

export const TEAM_CUP_ID = '10000000-0000-4000-8000-000000000004';

export type SentEmail = { to: string; subject: string; body: string; sentAt: string };

const pad = (n: number, length: number) => String(n).padStart(length, '0');

const WOMEN = ['Hinatea', 'Maeva', 'Tehani', 'Vaea', 'Poema', 'Ranitea'];
const MEN = ['Taiarii', 'Heimana', 'Teiki', 'Matahi', 'Tavita', 'Rahiti'];
const FAMILIES = ['Atger', 'Bonno', 'Faatau', 'Lehartel', 'Mai', 'Pambrun', 'Salmon', 'Tinomana'];

function teamPlayers(clubs: Club[]): Player[] {
  const list: Player[] = [];
  clubs.forEach((club, c) => {
    const base = 1100 - c * 150;
    const women = c === 3 ? 2 : 3;
    const roster: Gender[] = [
      ...Array<Gender>(women).fill('FEMALE'),
      ...Array<Gender>(3).fill('MALE'),
    ];
    roster.forEach((gender, j) => {
      const n = list.length + 1;
      const ranked = c < 3;
      const points = (offset: number) =>
        ranked
          ? { points: base - j * 40 - offset, position: n + offset / 10 }
          : { points: null, position: null };
      list.push({
        id: `51000000-0000-4000-8000-${pad(n, 12)}`,
        firstName: (gender === 'FEMALE' ? WOMEN : MEN)[(j + c) % 6],
        lastName: FAMILIES[(n * 3) % FAMILIES.length],
        gender,
        birthDate: `${1985 + ((n * 5) % 20)}-${pad((n % 12) + 1, 2)}-${pad((n % 27) + 1, 2)}`,
        club: { id: club.id, name: club.name, logoUrl: club.logoUrl },
        licenseNumber: `PF${pad(20_000 + n * 13, 6)}`,
        email: `equipier${n}@example.com`,
        phone: null,
        rankings: { singles: points(0), doubles: points(30), mixed: points(60) },
      });
    });
  });
  return list;
}

export function seedTeamTournament(organizationId: string, now: string, clubs: Club[]) {
  const tournament: Tournament = {
    id: TEAM_TOURNAMENT_ID,
    organizationId,
    name: 'Interclubs de Polynésie',
    startsAt: '2027-01-16T18:00:00.000Z',
    endsAt: '2027-01-17T04:00:00.000Z',
    minimumRestMinutes: 20,
    averageMatchMinutes: 25,
    convocationLeadMinutes: 30,
    warmupMinutes: 3,
    publicVisibility: 'ON_PUBLISH',
    createdAt: now,
    updatedAt: now,
    competitionType: 'TEAM',
    drawFormat: 'SINGLE_POOL',
    playMode: 'SETS',
    relayStep: null,
    scoring: { gamesToWin: 2, pointsToWin: 21, twoPointLead: true, pointCap: 30 },
    disciplines: ['MS', 'WS', 'MD', 'WD', 'XD'],
    forbiddenCombinations: [],
  };

  const courts: Court[] = [1, 2, 3, 4, 5, 6].map((n) => ({
    id: `22000000-0000-4000-8000-00000000000${n}`,
    tournamentId: tournament.id,
    number: n,
    active: true,
  }));

  const events: Event[] = [
    {
      id: '32000000-0000-4000-8000-000000000001',
      tournamentId: tournament.id,
      name: 'Division 1',
      discipline: 'MS',
      categoryType: 'LEVEL',
      categoryLabel: 'Division 1',
      plannedDate: tournament.startsAt,
      plannedEndDate: null,
      thirdPlaceMatch: false,
      maxEntries: null,
      minBirthYear: null,
      maxBirthYear: null,
      poolCount: null,
      poolSize: null,
      qualifiersPerPool: null,
      parentEventId: null,
    },
  ];

  const teamRules: TeamRules[] = [
    teamRulesFromRequest(tournament.id, toTeamRulesRequest(DEFAULT_TEAM_RULES, 'SETS'), false),
  ];

  const players = teamPlayers(clubs);
  const ofClub = (clubId: string) => players.filter((p) => p.club.id === clubId).map((p) => p.id);
  const captainAccounts: CaptainAccount[] = [
    {
      id: '91000000-0000-4000-8000-000000000001',
      email: 'capitaine@fenuasmash.pf',
      password: 'capitaine',
      loggedIn: true,
    },
  ];
  const teams: TeamRecord[] = clubs.map((club, c) => ({
    id: `61000000-0000-4000-8000-00000000000${c + 1}`,
    tournamentId: tournament.id,
    eventId: events[0].id,
    name: `${club.name} 1`,
    clubId: club.id,
    playerIds: ofClub(club.id),
    managerAccountId: c === 0 ? captainAccounts[0].id : null,
    captain:
      c === 0
        ? {
            email: captainAccounts[0].email,
            playerId: ofClub(club.id).at(-1) ?? null,
            status: 'ACTIVE',
            invitedAt: now,
          }
        : null,
    strengthOverride: c === 3 ? 450 : null,
    createdAt: now,
  }));

  return { tournament, courts, events, teamRules, players, teams, captainAccounts };
}

const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

function standardLineup(players: Player[]): SlotChoice[] {
  const women = players.filter((p) => p.gender === 'FEMALE').map((p) => p.id);
  const men = players.filter((p) => p.gender === 'MALE').map((p) => p.id);
  return [
    { slot: 1, playerIds: [men[0]] },
    { slot: 2, playerIds: [women[0]] },
    { slot: 3, playerIds: [men[1], men[2]] },
    { slot: 4, playerIds: [women[1], women[2]] },
    { slot: 5, playerIds: [men[0], women[0]] },
  ];
}

export const RELAY_CUP_ID = '10000000-0000-4000-8000-000000000005';

type CupConfig = {
  id: string;
  name: string;
  digit: number;
  playMode: 'SETS' | 'RELAY';
  teamCount: number;
  captainAccountId: string | null;
};

type LiveMatch = {
  status: Match['status'];
  winner?: 'A' | 'B';
  games?: { a: number; b: number }[];
  court?: number;
  calledMinutesAgo?: number;
};

function seedCup(
  config: CupConfig,
  organizationId: string,
  now: string,
  clubs: Club[],
  players: Player[],
) {
  const relay = config.playMode === 'RELAY';
  const tournament: Tournament = {
    id: config.id,
    organizationId,
    name: config.name,
    startsAt: minutesFromNow(-60),
    endsAt: minutesFromNow(10 * 60),
    minimumRestMinutes: 20,
    averageMatchMinutes: relay ? 15 : 25,
    convocationLeadMinutes: 30,
    warmupMinutes: 3,
    publicVisibility: 'ON_PUBLISH',
    createdAt: now,
    updatedAt: now,
    competitionType: 'TEAM',
    drawFormat: 'SINGLE_POOL',
    playMode: config.playMode,
    relayStep: relay ? 7 : null,
    scoring: relay
      ? { gamesToWin: 1, pointsToWin: 35, twoPointLead: true, pointCap: 40 }
      : { gamesToWin: 2, pointsToWin: 21, twoPointLead: true, pointCap: 30 },
    disciplines: ['MS', 'WS', 'MD', 'WD', 'XD'],
    forbiddenCombinations: [],
  };
  const prefix = (kind: number) => `${kind + config.digit}000000`;
  const courts: Court[] = [1, 2, 3, 4].map((n) => ({
    id: `${prefix(23)}-0000-4000-8000-00000000000${n}`,
    tournamentId: tournament.id,
    number: n,
    active: true,
  }));
  const event: Event = {
    id: `${prefix(33)}-0000-4000-8000-000000000001`,
    tournamentId: tournament.id,
    name: relay ? 'Relais' : 'Coupe',
    discipline: 'MS',
    categoryType: 'LEVEL',
    categoryLabel: relay ? 'Relais' : 'Coupe',
    plannedDate: tournament.startsAt,
    plannedEndDate: null,
    thirdPlaceMatch: false,
    maxEntries: null,
    minBirthYear: null,
    maxBirthYear: null,
    poolCount: 1,
    poolSize: null,
    qualifiersPerPool: null,
    parentEventId: null,
  };
  const rules = teamRulesFromRequest(
    tournament.id,
    toTeamRulesRequest(DEFAULT_TEAM_RULES, config.playMode),
    true,
  );

  const chosen = clubs.slice(0, config.teamCount);
  const rosters = chosen.map((club) => players.filter((p) => p.club.id === club.id));
  const teams: TeamRecord[] = chosen.map((club, c) => ({
    id: `${prefix(62)}-0000-4000-8000-00000000000${c + 1}`,
    tournamentId: tournament.id,
    eventId: event.id,
    name: club.name,
    clubId: club.id,
    playerIds: rosters[c].map((p) => p.id),
    managerAccountId: c === 0 ? config.captainAccountId : null,
    captain:
      c === 0 && config.captainAccountId
        ? {
            email: 'capitaine@fenuasmash.pf',
            playerId: rosters[c].at(-1)?.id ?? null,
            status: 'ACTIVE',
            invitedAt: now,
          }
        : null,
    strengthOverride: null,
    createdAt: now,
  }));

  const entries: DrawEntry[] = teams.map((team, c) => ({
    registrationId: team.id,
    seed: null,
    points: teamStrength(rosters[c]),
    player: null,
    partner: null,
    team: { id: team.id, name: team.name, clubName: team.name },
  }));
  const plan = makeDraw({
    format: 'SINGLE_POOL',
    ranked: entries,
    poolCount: 1,
    qualifiersPerPool: null,
    seedCount: null,
    random: seededRandom(11),
  });
  const draw: Draw = {
    eventId: event.id,
    status: 'PUBLISHED',
    seedCount: plan.seedCount,
    pools: plan.pools,
    bracket: plan.bracket,
    excludedRegistrationIds: [],
    createdAt: now,
    publishedAt: now,
  };
  let id = 0;
  const created = createTies({
    event,
    draw,
    slots: rules.slots,
    teams: new Map(teams.map((t) => [t.id, { id: t.id, name: t.name, clubName: t.name }])),
    firstTieNumber: 1,
    firstMatchNumber: 1,
    newId: () => `7${2 * config.digit + (id < 9 ? 1 : 2)}000000-0000-4000-8000-${pad(++id, 12)}`,
    now,
  });
  const captainTeam = config.captainAccountId ? teams[0].id : null;
  const live =
    created.ties.find((t) => t.teamA?.id !== captainTeam && t.teamB?.id !== captainTeam) ??
    created.ties[0];
  const others = created.ties.filter((t) => t !== live);
  const starts = new Map<Tie | undefined, number>([
    [live, -40],
    [others[0], 150],
    [others[1], 300],
  ]);
  const courtCount = relay ? 1 : 2;
  const ties: Tie[] = created.ties.map((tie) => {
    const start = minutesFromNow(starts.get(tie) ?? 400);
    return {
      ...tie,
      startsAt: start,
      lineupDeadline: new Date(
        Date.parse(start) - rules.lineupDeadlineMinutes * 60_000,
      ).toISOString(),
      plannedCourtIds: courts.slice(0, courtCount).map((c) => c.id),
    };
  });

  const rosterOf = (teamId: string) => rosters[teams.findIndex((t) => t.id === teamId)];
  const lineup = (
    tie: Tie | undefined,
    teamId: string | undefined,
    status: LineupStatus,
    partial = false,
  ): LineupRecord[] => {
    if (!tie || !teamId) return [];
    const slots = standardLineup(rosterOf(teamId));
    return [
      {
        tieId: tie.id,
        teamId,
        status,
        slots: partial ? slots.map((s, i) => (i < 2 ? s : { ...s, playerIds: [] })) : slots,
        submittedAt: status === 'DRAFT' ? null : minutesFromNow(-90),
        reviewedAt: status === 'VALIDATED' ? minutesFromNow(-60) : null,
        rejectionReason: null,
        reopenedUntil: null,
        updatedBy: 'CAPTAIN',
      },
    ];
  };
  const liveTie = ties.find((t) => t.id === live.id) as Tie;
  const second = ties.find((t) => t.id === others[0]?.id);
  const third = ties.find((t) => t.id === others[1]?.id);
  const opponent = (tie: Tie | undefined) =>
    tie?.teamA?.id === captainTeam ? tie?.teamB?.id : tie?.teamA?.id;
  const lineups: LineupRecord[] = [
    ...lineup(liveTie, liveTie.teamA?.id, 'VALIDATED'),
    ...lineup(liveTie, liveTie.teamB?.id, 'VALIDATED'),
    ...(captainTeam
      ? [
          ...lineup(second, captainTeam, 'DRAFT', true),
          ...lineup(second, opponent(second), 'SUBMITTED'),
          ...lineup(third, opponent(third), 'VALIDATED'),
        ]
      : []),
  ];
  liveTie.lineupsPublishedAt = minutesFromNow(-50);
  for (const tie of ties) {
    const status = (teamId: string | undefined) =>
      lineups.find((l) => l.tieId === tie.id && l.teamId === teamId)?.status ?? null;
    tie.lineupA = status(tie.teamA?.id);
    tie.lineupB = status(tie.teamB?.id);
  }
  const matches: Match[] = created.matches;
  const duration = (tournament.averageMatchMinutes ?? 25) * 60_000;
  for (const tie of ties) {
    for (const placement of layTie(
      tie,
      Date.parse(tie.startsAt ?? now),
      tie.plannedCourtIds,
      matches.filter((m) => m.tieId === tie.id),
      new Map(),
      duration,
    )) {
      const match = matches.find((m) => m.id === placement.matchId);
      if (match) Object.assign(match, placement);
    }
  }

  const script: LiveMatch[] = relay
    ? [
        { status: 'FINISHED', winner: 'A', games: [{ a: 7, b: 5 }] },
        { status: 'IN_PROGRESS', games: [{ a: 10, b: 9 }], court: 1, calledMinutesAgo: 12 },
      ]
    : [
        {
          status: 'FINISHED',
          winner: 'A',
          games: [
            { a: 21, b: 15 },
            { a: 21, b: 18 },
          ],
        },
        {
          status: 'FINISHED',
          winner: 'B',
          games: [
            { a: 19, b: 21 },
            { a: 21, b: 17 },
            { a: 14, b: 21 },
          ],
        },
        {
          status: 'IN_PROGRESS',
          games: [
            { a: 21, b: 19 },
            { a: 8, b: 11 },
          ],
          court: 1,
          calledMinutesAgo: 18,
        },
        { status: 'CALLED', court: 2, calledMinutesAgo: 1 },
      ];
  const liveMatches = matches
    .filter((m) => m.tieId === liveTie.id)
    .sort((a, b) => (a.tieSlot ?? 0) - (b.tieSlot ?? 0));
  const playersOf = (teamId: string | undefined, slot: number | null | undefined) =>
    lineups
      .find((l) => l.tieId === liveTie.id && l.teamId === teamId)
      ?.slots.find((s) => s.slot === slot)?.playerIds ?? [];
  let running: { a: number; b: number } | null = { a: 0, b: 0 };
  liveMatches.forEach((match, index) => {
    match.playersA = playersOf(liveTie.teamA?.id, match.tieSlot);
    match.playersB = playersOf(liveTie.teamB?.id, match.tieSlot);
    if (relay) {
      match.relayStart = running;
      match.relayTarget = index === liveMatches.length - 1 ? 35 : (index + 1) * 7;
      running = null;
    }
    const step = script[index];
    if (!step) {
      match.status = relay ? 'SCHEDULED' : 'READY';
      return;
    }
    const called = minutesFromNow(-(step.calledMinutesAgo ?? 40 - index * 10));
    match.status = step.status;
    match.calledAt = called;
    match.courtId = step.court ? courts[step.court - 1].id : null;
    match.score = step.games ? { games: step.games, winner: step.winner ?? null } : null;
    if (step.status !== 'CALLED') {
      match.startedAt = new Date(Date.parse(called) + 3 * 60_000).toISOString();
    }
    if (step.status === 'FINISHED') {
      match.winner = step.winner ?? null;
      match.outcome = 'NORMAL';
      match.endedAt = minutesFromNow(-(20 - index * 5));
      if (relay && step.games) running = step.games[0];
    }
  });
  Object.assign(
    liveTie,
    tieResult({
      tie: liveTie,
      matches: liveMatches,
      scoring: tournament.scoring ?? {
        gamesToWin: 2,
        pointsToWin: 21,
        twoPointLead: true,
        pointCap: 30,
      },
      relay,
    }),
  );

  const schedule = {
    tournamentId: tournament.id,
    status: 'PUBLISHED' as const,
    generatedAt: minutesFromNow(-24 * 60),
    publishedAt: minutesFromNow(-24 * 60),
    eventSettings: [],
  };

  return {
    schedule,
    tournament,
    courts,
    events: [event],
    teamRules: [rules],
    teams,
    draw,
    ties,
    matches,
    lineups,
  };
}

export const seedTeamCup = (
  organizationId: string,
  now: string,
  clubs: Club[],
  players: Player[],
  captainAccountId: string,
) =>
  seedCup(
    {
      id: TEAM_CUP_ID,
      name: 'Coupe des clubs de Tahiti',
      digit: 0,
      playMode: 'SETS',
      teamCount: 3,
      captainAccountId,
    },
    organizationId,
    now,
    clubs,
    players,
  );

export const seedRelayCup = (
  organizationId: string,
  now: string,
  clubs: Club[],
  players: Player[],
) =>
  seedCup(
    {
      id: RELAY_CUP_ID,
      name: 'Relais de Moorea',
      digit: 1,
      playMode: 'RELAY',
      teamCount: 3,
      captainAccountId: null,
    },
    organizationId,
    now,
    clubs,
    players,
  );
