import type { Match } from '@/api/models';

const MINUTE = 60_000;

export function playStartedAt(match: Match, warmupMinutes: number): number | null {
  if (match.startedAt) return Date.parse(match.startedAt);
  if (!match.calledAt) return null;
  return Date.parse(match.calledAt) + warmupMinutes * MINUTE;
}

export function durationMinutes(match: Match): number | null {
  if (!match.startedAt || !match.endedAt) return null;
  const ms = Date.parse(match.endedAt) - Date.parse(match.startedAt);
  return ms >= 0 ? Math.round(ms / MINUTE) : null;
}
