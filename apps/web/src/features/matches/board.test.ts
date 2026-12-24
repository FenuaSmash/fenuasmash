import { describe, expect, it } from 'vitest';
import type { Court, Match, Registration } from '@/api/models';
import {
  buildPlayerIndex,
  canCall,
  courtTileState,
  matchesToPlay,
  playsElsewhere,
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

  it('counts the warm-up from the call', () => {
    const called = match({ status: 'CALLED', calledAt: minutesAgo(1) });
    expect(courtTileState(court(), called, 3, NOW)).toEqual({
      kind: 'warmup',
      remainingMs: 120_000,
    });
    const late = match({ status: 'WARMUP', calledAt: minutesAgo(5) });
    expect(courtTileState(court(), late, 3, NOW)).toEqual({
      kind: 'warmup',
      remainingMs: -120_000,
    });
  });

  it('never counts more than the warm-up time', () => {
    const justCalled = match({ status: 'CALLED', calledAt: minutesAgo(-0.1) });
    expect(courtTileState(court(), justCalled, 3, NOW)).toEqual({
      kind: 'warmup',
      remainingMs: 180_000,
    });
  });

  it('shows a match in progress', () => {
    expect(courtTileState(court(), match({ status: 'IN_PROGRESS' }), 3, NOW)).toEqual({
      kind: 'playing',
    });
  });
});

describe('warmupMinutesLeft', () => {
  it('rounds up what is left and down what is over', () => {
    expect(warmupMinutesLeft(61_000)).toBe(2);
    expect(warmupMinutesLeft(0)).toBe(0);
    expect(warmupMinutesLeft(-61_000)).toBe(-1);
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

describe('playsElsewhere', () => {
  const registrations = [registration('rA', 'ana'), registration('rB', 'bea')];

  it('tells a player on another court from one on the target court', () => {
    const live = match({ id: 'live', sideB: 'rX', status: 'IN_PROGRESS', courtId: 'c2' });
    const next = match({ id: 'next' });
    const index = buildPlayerIndex(registrations, [live, next], 20, NOW);
    expect(playsElsewhere(next, 'c1', index, [live, next])).toBe(true);
    expect(playsElsewhere(next, 'c2', index, [live, next])).toBe(false);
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
