import type { Match } from '@/api/models';

const LAST = Number.MAX_SAFE_INTEGER;

export const bySchedule =
  (courtNumber: (courtId: string | null) => number | null = () => null) =>
  (a: Match, b: Match) =>
    (a.plannedStartAt ?? '\uffff').localeCompare(b.plannedStartAt ?? '\uffff') ||
    (courtNumber(a.plannedCourtId ?? null) ?? LAST) -
      (courtNumber(b.plannedCourtId ?? null) ?? LAST) ||
    (a.number ?? LAST) - (b.number ?? LAST);
