import { describe, expect, it } from 'vitest';
import { bySchedule } from './order';
import { testMatch } from './test-match';

const courts: Record<string, number> = { c1: 1, c2: 2, c3: 3 };
const courtNumber = (id: string | null) => (id ? (courts[id] ?? null) : null);

describe('bySchedule', () => {
  it('orders by planned time, then planned court, then number', () => {
    const list = [
      testMatch({
        id: 'late',
        number: 1,
        plannedStartAt: '2026-11-14T10:30:00Z',
        plannedCourtId: 'c1',
      }),
      testMatch({ id: 'none', number: 2 }),
      testMatch({
        id: 'c3',
        number: 3,
        plannedStartAt: '2026-11-14T10:00:00Z',
        plannedCourtId: 'c3',
      }),
      testMatch({
        id: 'c1',
        number: 9,
        plannedStartAt: '2026-11-14T10:00:00Z',
        plannedCourtId: 'c1',
      }),
    ];
    expect(list.sort(bySchedule(courtNumber)).map((m) => m.id)).toEqual([
      'c1',
      'c3',
      'late',
      'none',
    ]);
  });
});
