import { delay, http, HttpResponse } from 'msw';
import type { CorrectScoreRequest, Match, MatchResult } from '@/api/models';
import {
  DEFAULT_SCORING,
  MAX_CORRECTION_GAMES,
  validateCorrection,
} from '@/features/matches/scoring';
import { matchScoring, relayScoreIssue } from '@/features/teams/results';
import { applySideChanges, blockedChange, sideChanges } from '../advance';
import { db } from '../data';
import { isRelay, refreshTieOf, tieMatches } from '../tie-results';
import { accountFrom } from './auth';
import { problem } from './utils';

const OUTCOMES = ['NORMAL', 'RETIRED'];

const findMatch = (id: unknown) => db.matches.find((m) => m.id === id);
const notFound = () => problem(404, 'MATCH_NOT_FOUND', 'Match not found');

const resultOf = (match: Match): MatchResult => ({
  games: (match.score?.games ?? []).map((g) => ({ ...g })),
  winner: match.winner ?? 'A',
  outcome: match.outcome === 'RETIRED' ? 'RETIRED' : 'NORMAL',
});

const sameResult = (a: MatchResult, b: MatchResult) => JSON.stringify(a) === JSON.stringify(b);

function invalidRequest(body: Partial<CorrectScoreRequest>) {
  const games = body.games;
  return (
    typeof body.stateVersion !== 'number' ||
    !Array.isArray(games) ||
    games.length > MAX_CORRECTION_GAMES ||
    games.some((g) => typeof g?.a !== 'number' || typeof g?.b !== 'number') ||
    !OUTCOMES.includes(body.outcome ?? '') ||
    (body.winner != null && body.winner !== 'A' && body.winner !== 'B') ||
    (body.reason != null && (typeof body.reason !== 'string' || body.reason.length > 500))
  );
}

export const scoreCorrectionHandlers = [
  http.get('/api/matches/:matchId/score-corrections', async ({ params, request }) => {
    await delay();
    const account = accountFrom(request);
    if (account?.role === 'CLUB') return problem(403, 'FORBIDDEN', 'Not allowed');
    const match = findMatch(params.matchId);
    if (!match) return notFound();
    return HttpResponse.json(
      db.scoreCorrections
        .filter((c) => c.matchId === match.id)
        .sort((a, b) => a.correctedAt.localeCompare(b.correctedAt)),
    );
  }),

  http.post('/api/matches/:matchId/score-corrections', async ({ params, request }) => {
    await delay(300);
    const account = accountFrom(request);
    if (!account) return problem(401, 'UNAUTHORIZED', 'Missing, invalid or expired token');
    if (account.role === 'CLUB') return problem(403, 'FORBIDDEN', 'Not allowed');
    const match = findMatch(params.matchId);
    if (!match) return notFound();
    const body = (await request.json()) as Partial<CorrectScoreRequest>;
    if (invalidRequest(body)) return problem(400, 'VALIDATION_FAILED', 'Invalid request');
    const { games = [], outcome = 'NORMAL', winner = null, reason = null } = body;
    if (body.stateVersion !== match.stateVersion) {
      return problem(409, 'STATE_VERSION_CONFLICT', 'The match changed since it was read');
    }
    if (match.status !== 'FINISHED') {
      return problem(409, 'MATCH_NOT_FINISHED', 'Only a finished match can be corrected');
    }
    const tournament = db.tournaments.find((t) => t.id === match.tournamentId);
    const scoring = tournament?.scoring ?? DEFAULT_SCORING;
    const checked = validateCorrection(games, outcome, winner, matchScoring(match, scoring));
    if ('issue' in checked || relayScoreIssue(match, games)) {
      return problem(400, 'INVALID_SCORE', 'The score breaks the rules');
    }
    const tie = db.ties.find((t) => t.id === match.tieId);
    if (tie && isRelay(tie)) {
      const index = tie.order.indexOf(match.tieSlot ?? 0);
      const next = tieMatches(tie).find((m) => m.tieSlot === tie.order[index + 1]);
      if (next && !['SCHEDULED', 'READY'].includes(next.status)) {
        return problem(409, 'NEXT_MATCH_STARTED', 'The next match of the relay has started');
      }
    }

    const before = resultOf(match);
    const after: MatchResult = {
      games: games.map(({ a, b }) => ({ a, b })),
      winner: checked.winner,
      outcome,
    };
    if (sameResult(before, after)) return problem(400, 'SCORE_UNCHANGED', 'Nothing to change');

    const previous = { winner: match.winner, outcome: match.outcome, score: match.score };
    match.winner = after.winner;
    match.outcome = after.outcome;
    match.score = { games: after.games, winner: outcome === 'NORMAL' ? after.winner : null };
    const changes = sideChanges(match, db.matches, db.draws, scoring);
    if (blockedChange(changes)) {
      Object.assign(match, previous);
      return problem(409, 'NEXT_MATCH_STARTED', 'A match that would lose its player has started');
    }
    applySideChanges(changes);

    const now = new Date().toISOString();
    match.stateVersion += 1;
    match.updatedAt = now;
    db.scoreCorrections.push({
      id: crypto.randomUUID(),
      matchId: match.id,
      author: { id: account.id, email: account.email },
      correctedAt: now,
      reason: reason?.trim() ? reason.trim() : null,
      before,
      after,
    });
    refreshTieOf(match);
    return HttpResponse.json(match);
  }),
];
