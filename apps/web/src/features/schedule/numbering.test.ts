import { describe, expect, it } from 'vitest';
import { testMatch } from '@/features/matches/test-match';
import { scheduleNumbers } from './numbering';

const courts: Record<string, number> = { c1: 1, c2: 2 };
const courtNumber = (id: string | null) => (id ? (courts[id] ?? null) : null);
const at = (time: string) => `2026-11-14T${time}:00.000Z`;

describe('scheduleNumbers', () => {
  it('numbers the matches in schedule order, from 1 before match day', () => {
    const matches = [
      testMatch({ id: 'a', number: 1, plannedStartAt: at('10:25'), plannedCourtId: 'c1' }),
      testMatch({ id: 'b', number: 2, plannedStartAt: at('10:00'), plannedCourtId: 'c2' }),
      testMatch({
        id: 'c',
        number: 3,
        status: 'SCHEDULED',
        plannedStartAt: at('10:00'),
        plannedCourtId: 'c1',
      }),
      testMatch({ id: 'd', number: 4, status: 'SCHEDULED' }),
    ];
    expect(Object.fromEntries(scheduleNumbers(matches, courtNumber))).toEqual({
      c: 1,
      b: 2,
      a: 3,
      d: 4,
    });
  });

  it('keeps the numbers of the matches on a court, waiting for a score or over', () => {
    const matches = [
      testMatch({ id: 'done', number: 4, status: 'FINISHED' }),
      testMatch({ id: 'court', number: 7, status: 'IN_PROGRESS' }),
      testMatch({ id: 'later', number: 2, status: 'AWAITING_SCORE' }),
      testMatch({ id: 'x', number: 1, plannedStartAt: at('11:00'), plannedCourtId: 'c1' }),
      testMatch({ id: 'y', number: 3, plannedStartAt: at('10:30'), plannedCourtId: 'c2' }),
    ];
    const numbers = scheduleNumbers(matches, courtNumber);
    expect(Object.fromEntries(numbers)).toEqual({ y: 8, x: 9 });
  });
});
