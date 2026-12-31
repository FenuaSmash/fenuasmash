import { delay, http, HttpResponse } from 'msw';
import type {
  ChangeMatchStatusRequest,
  CreateMatchRequest,
  Match,
  MatchOfficialsRequest,
  MatchStatus,
} from '@/api/models';
import {
  DEFAULT_SCORING,
  MAX_CORRECTION_GAMES,
  validateCorrection,
} from '@/features/matches/scoring';
import { bySchedule } from '@/features/matches/order';
import {
  canMove,
  DEFAULT_WARMUP_MINUTES,
  NEEDS_BOTH_SIDES,
  NEEDS_GAMES,
  ON_COURT,
} from '@/features/matches/status';
import { matchScoring, relayScoreIssue } from '@/features/teams/results';
import { advance } from '../advance';
import { db } from '../data';
import { refreshTieOf, tiePlayers } from '../tie-results';
import { problem } from './utils';

const byRoundThenCreation = (a: Match, b: Match) =>
  (a.round ?? Number.MAX_SAFE_INTEGER) - (b.round ?? Number.MAX_SAFE_INTEGER) ||
  a.createdAt.localeCompare(b.createdAt);

const courtNumber = (courtId: string | null) =>
  db.courts.find((c) => c.id === courtId)?.number ?? null;

const MINUTE = 60_000;

const warmupEnd = (match: Match) => {
  if (!match.calledAt) return null;
  const tournament = db.tournaments.find((t) => t.id === match.tournamentId);
  const warmup = tournament?.warmupMinutes ?? DEFAULT_WARMUP_MINUTES;
  return Date.parse(match.calledAt) + warmup * MINUTE;
};

const settleStart = (match: Match, now = Date.now()) => {
  if (!ON_COURT.includes(match.status) || match.startedAt) return;
  const end = warmupEnd(match);
  if (end !== null && end <= now) match.startedAt = new Date(end).toISOString();
};

const settleStarts = (tournamentId: string) =>
  db.matches.filter((m) => m.tournamentId === tournamentId).forEach((m) => settleStart(m));

const matchesOf = (tournamentId: string) =>
  db.matches.filter((m) => m.tournamentId === tournamentId).sort(byRoundThenCreation);

const onCourt = (tournamentId: string) =>
  db.matches.filter((m) => m.tournamentId === tournamentId && ON_COURT.includes(m.status));

const sides = (match: Match) =>
  match.tieId
    ? tiePlayers(match)
    : [match.sideA, match.sideB].filter((s): s is string => s !== null);

const sideOnAnotherCourt = (match: Match, courtId: string) =>
  onCourt(match.tournamentId).some(
    (other) =>
      other.id !== match.id &&
      other.courtId !== courtId &&
      sides(other).some((side) => sides(match).includes(side)),
  );

const courtTaken = (match: Match, courtId: string) =>
  onCourt(match.tournamentId).some((other) => other.id !== match.id && other.courtId === courtId);

const touch = (match: Match) => {
  match.stateVersion += 1;
  match.updatedAt = new Date().toISOString();
  return HttpResponse.json(match);
};

const findMatch = (id: unknown) => db.matches.find((m) => m.id === id);
const notFound = () => problem(404, 'MATCH_NOT_FOUND', 'Match not found');
const versionConflict = () =>
  problem(409, 'STATE_VERSION_CONFLICT', 'The match changed since it was read');

export const matchHandlers = [
  http.get('/api/tournaments/:tournamentId/matches', async ({ params, request }) => {
    await delay();
    settleStarts(String(params.tournamentId));
    const statuses = new URL(request.url).searchParams.getAll('status');
    const matches = matchesOf(String(params.tournamentId));
    return HttpResponse.json(
      statuses.length ? matches.filter((m) => statuses.includes(m.status)) : matches,
    );
  }),

  http.get('/api/events/:eventId/matches', async ({ params }) => {
    await delay();
    return HttpResponse.json(
      db.matches.filter((m) => m.eventId === params.eventId).sort(byRoundThenCreation),
    );
  }),

  http.post('/api/events/:eventId/matches', async ({ params, request }) => {
    await delay();
    const event = db.events.find((e) => e.id === params.eventId);
    if (!event) return problem(404, 'EVENT_NOT_FOUND', 'Event not found');
    const {
      round = null,
      sideA = null,
      sideB = null,
    } = (await request.json()) as Partial<CreateMatchRequest>;
    if ((round !== null && (round < 1 || round > 20)) || (sideA !== null && sideA === sideB)) {
      return problem(400, 'VALIDATION_FAILED', 'Invalid match');
    }
    const now = new Date().toISOString();
    const match: Match = {
      id: crypto.randomUUID(),
      tournamentId: event.tournamentId,
      eventId: event.id,
      round,
      sideA,
      sideB,
      courtId: null,
      status: 'SCHEDULED',
      winner: null,
      outcome: null,
      stateVersion: 0,
      startedAt: null,
      endedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    db.matches.push(match);
    return HttpResponse.json(match, { status: 201 });
  }),

  http.get('/api/tournaments/:tournamentId/match-queue', async ({ params }) => {
    await delay();
    const tournamentId = String(params.tournamentId);
    const busy = new Set(onCourt(tournamentId).flatMap(sides));
    return HttpResponse.json(
      matchesOf(tournamentId)
        .filter((m) => m.status === 'READY')
        .sort(bySchedule(courtNumber))
        .map((match) => ({ match, available: !sides(match).some((side) => busy.has(side)) })),
    );
  }),

  http.get('/api/tournaments/:tournamentId/court-assignments', async ({ params }) => {
    await delay();
    const tournamentId = String(params.tournamentId);
    settleStarts(tournamentId);
    const playing = onCourt(tournamentId);
    return HttpResponse.json(
      db.courts
        .filter((c) => c.tournamentId === tournamentId)
        .sort((a, b) => a.number - b.number)
        .map((court) => ({ court, match: playing.find((m) => m.courtId === court.id) ?? null })),
    );
  }),

  http.get('/api/matches/:matchId', async ({ params }) => {
    await delay();
    const match = findMatch(params.matchId);
    if (match) settleStart(match);
    return match ? HttpResponse.json(match) : notFound();
  }),

  http.patch('/api/matches/:matchId/officials', async ({ params, request }) => {
    await delay();
    const match = findMatch(params.matchId);
    if (!match) return notFound();
    const body = (await request.json()) as Partial<MatchOfficialsRequest>;
    const name = (value: unknown) =>
      value === null || value === undefined || (typeof value === 'string' && value.length <= 100);
    if (typeof body.stateVersion !== 'number' || !name(body.umpire) || !name(body.serviceJudge)) {
      return problem(400, 'VALIDATION_FAILED', 'Invalid request');
    }
    if (body.stateVersion !== match.stateVersion) return versionConflict();
    if (['FINISHED', 'WALKOVER', 'CANCELLED'].includes(match.status)) {
      return problem(409, 'MATCH_ALREADY_OVER', 'The match is over');
    }
    match.umpire = body.umpire?.trim() || null;
    match.serviceJudge = body.serviceJudge?.trim() || null;
    return touch(match);
  }),

  http.post('/api/matches/:matchId/court', async ({ params, request }) => {
    await delay();
    const match = findMatch(params.matchId);
    if (!match) return notFound();
    const { courtId, stateVersion } = (await request.json()) as {
      courtId: string;
      stateVersion: number;
    };
    const court = db.courts.find((c) => c.id === courtId);
    if (!court) return problem(404, 'COURT_NOT_FOUND', 'Court not found');
    if (court.tournamentId !== match.tournamentId) {
      return problem(400, 'INVALID_COURT', 'The court is not in the tournament of the match');
    }
    if (stateVersion !== match.stateVersion) return versionConflict();
    const moving = ON_COURT.includes(match.status);
    if (match.status !== 'READY' && !moving) {
      return problem(409, 'INVALID_STATUS_TRANSITION', 'Only a READY match or a match on court');
    }
    if (!court.active) return problem(409, 'COURT_INACTIVE', 'The court is disabled');
    if (courtTaken(match, court.id)) return problem(409, 'COURT_OCCUPIED', 'Court occupied');
    if (sideOnAnotherCourt(match, court.id)) {
      return problem(409, 'SIDE_ON_ANOTHER_COURT', 'A side is on another court');
    }
    match.courtId = court.id;
    if (!moving) {
      match.status = 'CALLED';
      match.calledAt = new Date().toISOString();
    }
    settleStart(match);
    return touch(match);
  }),

  http.post('/api/matches/:matchId/status', async ({ params, request }) => {
    await delay();
    const match = findMatch(params.matchId);
    if (!match) return notFound();
    const {
      status,
      stateVersion,
      winner = null,
      outcome = null,
      games,
    } = (await request.json()) as ChangeMatchStatusRequest;
    if (stateVersion !== match.stateVersion) return versionConflict();
    if (status === 'CALLED' && match.status === 'READY') {
      return problem(409, 'COURT_REQUIRED', 'Call a match with POST /matches/{id}/court');
    }
    if (match.status === 'FINISHED' && db.scoreCorrections.some((c) => c.matchId === match.id)) {
      return problem(409, 'SCORE_CORRECTED', 'A corrected match cannot be reopened');
    }
    if (!canMove(match.status, status)) {
      return problem(409, 'INVALID_STATUS_TRANSITION', `${match.status} → ${status}`);
    }
    if (NEEDS_BOTH_SIDES(status) && (!match.sideA || !match.sideB)) {
      return problem(409, 'MATCH_SIDES_INCOMPLETE', 'Both sides are needed');
    }
    const tournament = db.tournaments.find((t) => t.id === match.tournamentId);
    if (games !== undefined && status !== 'FINISHED') {
      return problem(400, 'INVALID_MATCH_RESULT', 'Games only come with FINISHED');
    }
    if (status === 'FINISHED' && NEEDS_GAMES.includes(match.status) && games === undefined) {
      return problem(400, 'INVALID_MATCH_RESULT', 'The games of the match are needed');
    }
    let result = winner;
    if (games !== undefined) {
      if (!Array.isArray(games) || games.length > MAX_CORRECTION_GAMES || outcome === null) {
        return problem(400, 'VALIDATION_FAILED', 'Invalid games');
      }
      const scoring = matchScoring(match, tournament?.scoring ?? DEFAULT_SCORING);
      const checked = validateCorrection(games, outcome, winner, scoring);
      if ('issue' in checked || relayScoreIssue(match, games)) {
        return problem(400, 'INVALID_SCORE', 'The score breaks the rules');
      }
      result = checked.winner;
    }
    const needsWinner = status === 'FINISHED' || status === 'WALKOVER';
    if (needsWinner !== (result !== null) || (status === 'FINISHED') !== (outcome !== null)) {
      return problem(400, 'INVALID_MATCH_RESULT', 'Invalid result for this status');
    }
    if (match.status === 'FINISHED' && match.courtId) {
      if (courtTaken(match, match.courtId)) return problem(409, 'COURT_OCCUPIED', 'Court occupied');
      if (sideOnAnotherCourt(match, match.courtId)) {
        return problem(409, 'SIDE_ON_ANOTHER_COURT', 'A side is on another court');
      }
    }

    const now = new Date().toISOString();
    const ending: MatchStatus[] = ['AWAITING_SCORE', 'FINISHED', 'CANCELLED', 'WALKOVER'];
    const wasAwaiting = match.status === 'AWAITING_SCORE';
    match.status = status;
    match.winner = result;
    match.outcome = status === 'WALKOVER' ? 'WALKOVER' : outcome;
    if (games !== undefined) {
      match.score = {
        games: games.map(({ a, b }) => ({ a, b })),
        winner: outcome === 'NORMAL' ? result : null,
      };
    }
    if (status === 'READY' || status === 'SCHEDULED') {
      match.courtId = null;
      match.calledAt = null;
      match.startedAt = null;
    }
    if (status === 'IN_PROGRESS') match.startedAt ??= now;
    if (
      (status === 'AWAITING_SCORE' || status === 'FINISHED') &&
      !match.startedAt &&
      match.calledAt
    ) {
      match.startedAt = new Date(
        Math.min(warmupEnd(match) ?? Date.now(), Date.now()),
      ).toISOString();
    }
    if (!(wasAwaiting && status === 'FINISHED')) {
      match.endedAt = ending.includes(status) ? now : null;
    }
    advance(match, db.matches, db.draws, tournament?.scoring);
    const response = touch(match);
    refreshTieOf(match);
    return response;
  }),
];
