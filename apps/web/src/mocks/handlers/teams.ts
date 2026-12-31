import { delay, http, HttpResponse } from 'msw';
import type { TeamRulesRequest, TieBreak } from '@/api/models';
import {
  DEFAULT_TEAM_RULES,
  neededPlayers,
  relayFits,
  teamRulesFromRequest,
  TIE_BREAKS,
} from '@/features/teams/rules';
import { db } from '../data';
import { problem } from './utils';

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
];
