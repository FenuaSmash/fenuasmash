import type { Match, MatchStatus } from '@/api/models';
import { bySchedule } from '@/features/matches/order';

const RENUMBERED: MatchStatus[] = ['SCHEDULED', 'READY'];

export function scheduleNumbers(
  matches: Match[],
  courtNumber: (courtId: string | null) => number | null,
): Map<string, number> {
  const kept = matches.filter((m) => !RENUMBERED.includes(m.status));
  let next = Math.max(0, ...kept.map((m) => m.number ?? 0)) + 1;
  const numbers = new Map<string, number>();
  for (const match of matches
    .filter((m) => RENUMBERED.includes(m.status))
    .sort(bySchedule(courtNumber))) {
    numbers.set(match.id, next);
    next += 1;
  }
  return numbers;
}
