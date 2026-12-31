import { describe, expect, it } from 'vitest';
import type { Court, Match, Registration } from '@/api/models';
import {
  buildPlayerIndex,
  canCall,
  courtTileState,
  lastUnscored,
  matchesToPlay,
  playerAlerts,
  waitingForScore,
  warmupMinutesLeft,
} from './board';

const NOW = Date.parse('2026-11-14T20:00:00.000Z');
const minutesAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();
const court = (active = true): Court => ({ id: 'c1', tournamentId: 't', number: 1, active });

const match = (overrides: Partial<Match>): Match => ({
  id: 'm',
  tournamentId: 't',
  eventId: 'e',
  round: 1,
  sideA: 'rA',
  sideB: 'rB',
  courtId: null,
  status: 'READY',
  winner: null,
  outcome: null,
  stateVersion: 0,
  startedAt: null,
  endedAt: null,
  createdAt: minutesAgo(600),
  updatedAt: minutesAgo(600),
  ...overrides,
});

const registration = (id: string, ...players: string[]): Registration =>
  ({
    id,
    player: { id: players[0], firstName: players[0], lastName: '' },
    partner: players[1] ? { id: players[1], firstName: players[1], lastName: '' } : null,
  }) as Registration;

describe('courtTileState', () => {
  it('tells a free court from a disabled one', () => {
    expect(courtTileState(court(), null, 3, NOW)).toEqual({ kind: 'free' });
    expect(courtTileState(court(false), null, 3, NOW)).toEqual({ kind: 'disabled' });
  });

  it('counts the warm-up from the call, whatever the status', () => {
    const called = match({ status: 'CALLED', calledAt: minutesAgo(1) });
    expect(courtTileState(court(), called, 3, NOW)).toEqual({
      kind: 'warmup',
      remainingMs: 120_000,
    });
    const started = match({ status: 'IN_PROGRESS', calledAt: minutesAgo(2) });
    expect(courtTileState(court(), started, 3, NOW).kind).toBe('warmup');
  });

  it('turns to playing once the warm-up time is over, even if nobody started the match', () => {
    const late = match({ status: 'CALLED', calledAt: minutesAgo(5) });
    expect(courtTileState(court(), late, 3, NOW)).toEqual({ kind: 'playing', playedMs: 120_000 });
  });

  it('counts the time played from the start sent by the tablet', () => {
    const started = match({
      status: 'IN_PROGRESS',
      calledAt: minutesAgo(10),
      startedAt: minutesAgo(8),
    });
    expect(courtTileState(court(), started, 3, NOW)).toEqual({
      kind: 'playing',
      playedMs: 480_000,
    });
  });

  it('never counts more than the warm-up time', () => {
    const justCalled = match({ status: 'CALLED', calledAt: minutesAgo(-0.1) });
    expect(courtTileState(court(), justCalled, 3, NOW)).toEqual({
      kind: 'warmup',
      remainingMs: 180_000,
    });
  });
});

describe('warmupMinutesLeft', () => {
  it('rounds up what is left', () => {
    expect(warmupMinutesLeft(61_000)).toBe(2);
    expect(warmupMinutesLeft(1_000)).toBe(1);
  });
});

describe('buildPlayerIndex', () => {
  const registrations = [
    registration('rA', 'ana'),
    registration('rB', 'bea'),
    registration('pair', 'ana', 'cleo'),
    registration('rD', 'dina'),
  ];

  it('keeps a player resting after any of their matches, in any event', () => {
    const played = match({
      id: 'old',
      sideA: 'pair',
      sideB: 'rD',
      status: 'FINISHED',
      endedAt: minutesAgo(5),
    });
    const index = buildPlayerIndex(registrations, [played], 20, NOW);
    expect(index.state('ana', 'next')).toEqual({ kind: 'resting', until: minutesAgo(-15) });
    expect(index.state('bea', 'next')).toEqual({ kind: 'ready' });
  });

  it('starts the rest when a match waits for its score', () => {
    const awaiting = match({ id: 'aw', status: 'AWAITING_SCORE', endedAt: minutesAgo(2) });
    expect(buildPlayerIndex(registrations, [awaiting], 20, NOW).state('bea', 'next').kind).toBe(
      'resting',
    );
  });

  it('reads the players of a tie match from its line-ups, not from the team ids', () => {
    const lineup = new Map(['eva', 'fay'].map((id) => [id, registration(id, id).player] as const));
    const tieMatch = match({
      id: 'tm',
      tieId: 'tie',
      tieSlot: 1,
      sideA: 'teamA',
      sideB: 'teamB',
      playersA: ['eva'],
      playersB: ['fay'],
      status: 'IN_PROGRESS',
    });
    const index = buildPlayerIndex(registrations, [tieMatch], 20, NOW, lineup);
    expect(index.sidePlayers(tieMatch, 'A').map((p) => p.id)).toEqual(['eva']);
    expect(index.state('fay', 'next').kind).toBe('busy');
    expect(index.state('ana', 'next')).toEqual({ kind: 'ready' });
  });

  it('ignores a walkover and an old enough match', () => {
    const walkover = match({ id: 'w', status: 'WALKOVER', endedAt: minutesAgo(1) });
    const old = match({ id: 'o', sideA: 'rD', status: 'FINISHED', endedAt: minutesAgo(30) });
    const index = buildPlayerIndex(registrations, [walkover, old], 20, NOW);
    expect(index.state('ana', 'next')).toEqual({ kind: 'ready' });
    expect(index.state('dina', 'next')).toEqual({ kind: 'ready' });
  });

  it('marks a player on another court, not on their own match', () => {
    const playing = match({ id: 'live', sideA: 'pair', status: 'IN_PROGRESS' });
    const index = buildPlayerIndex(registrations, [playing], 20, NOW);
    expect(index.state('cleo', 'next')).toEqual({ kind: 'busy', matchId: 'live' });
    expect(index.state('cleo', 'live')).toEqual({ kind: 'ready' });
  });

  it('gives the players of an entry', () => {
    const index = buildPlayerIndex(registrations, [], 20, NOW);
    expect(index.playersOf('pair').map((p) => p.id)).toEqual(['ana', 'cleo']);
    expect(index.playersOf(null)).toEqual([]);
  });
});

describe('playerAlerts and canCall', () => {
  const registrations = [registration('rA', 'ana'), registration('rB', 'bea')];

  it('refuses a match with a player on a court, and only warns for a resting one', () => {
    const live = match({ id: 'live', sideB: 'rX', status: 'IN_PROGRESS', courtId: 'c2' });
    const next = match({ id: 'next' });
    const busy = buildPlayerIndex(registrations, [live, next], 20, NOW);
    expect(playerAlerts(next, busy).busy.map((p) => p.player.id)).toEqual(['ana']);
    expect(canCall(next, busy)).toBe(false);

    const done = match({
      id: 'done',
      sideA: 'rB',
      sideB: 'rX',
      status: 'FINISHED',
      endedAt: minutesAgo(5),
    });
    const resting = buildPlayerIndex(registrations, [done, next], 20, NOW);
    expect(playerAlerts(next, resting).resting.map((p) => p.player.id)).toEqual(['bea']);
    expect(canCall(next, resting)).toBe(true);
  });
});

describe('lastUnscored', () => {
  const on = (overrides: Partial<Match>) => match({ courtId: 'c1', ...overrides });

  it('prefers the match played with its score to enter, then the match on the court', () => {
    const awaiting = on({ id: 'aw', status: 'AWAITING_SCORE', endedAt: minutesAgo(10) });
    const current = on({ id: 'cur', status: 'CALLED' });
    expect(lastUnscored('c1', [current, awaiting])?.id).toBe('aw');
    expect(lastUnscored('c1', [current])?.id).toBe('cur');
    expect(lastUnscored('c2', [current, awaiting])).toBeNull();
  });

  it('falls back on the latest finished match without its games, never a walkover', () => {
    const old = on({ id: 'old', status: 'FINISHED', endedAt: minutesAgo(50) });
    const recent = on({ id: 'recent', status: 'FINISHED', endedAt: minutesAgo(5) });
    const scored = on({
      id: 'scored',
      status: 'FINISHED',
      endedAt: minutesAgo(1),
      score: {
        games: [
          { a: 21, b: 3 },
          { a: 21, b: 4 },
        ],
        winner: 'A',
      },
    });
    const walkover = on({
      id: 'wo',
      status: 'WALKOVER',
      outcome: 'WALKOVER',
      endedAt: minutesAgo(1),
    });
    expect(lastUnscored('c1', [old, recent, scored, walkover])?.id).toBe('recent');
    expect(waitingForScore(scored)).toBe(false);
    expect(waitingForScore(walkover)).toBe(false);
  });
});

describe('matchesToPlay', () => {
  it('keeps the matches to play in schedule order', () => {
    const list = [
      match({ id: 'late', number: 1, plannedStartAt: minutesAgo(-30) }),
      match({ id: 'done', status: 'FINISHED' }),
      match({ id: 'unplanned', number: 2, status: 'SCHEDULED', sideB: null }),
      match({ id: 'early', number: 3, plannedStartAt: minutesAgo(-10) }),
    ];
    expect(matchesToPlay(list).map((m) => m.id)).toEqual(['early', 'late', 'unplanned']);
  });

  it('only calls a ready match with both sides', () => {
    expect(canCall(match({}))).toBe(true);
    expect(canCall(match({ status: 'SCHEDULED' }))).toBe(false);
    expect(canCall(match({ sideB: null }))).toBe(false);
  });
});
