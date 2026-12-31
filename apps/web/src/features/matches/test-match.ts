import type { Match } from '@/api/models';

export const testMatch = (overrides: Partial<Match>): Match => ({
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
  createdAt: '2026-11-14T08:00:00.000Z',
  updatedAt: '2026-11-14T08:00:00.000Z',
  ...overrides,
});
