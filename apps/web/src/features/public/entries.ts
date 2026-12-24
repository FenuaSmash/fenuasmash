import type { Match, PublicEntry, Tournament } from '@/api/models';

export const entryName = (entry: PublicEntry) =>
  entry.players.map((p) => `${p.firstName} ${p.lastName}`.trim()).join(' / ');

export const entryClubs = (entry: PublicEntry) =>
  [...new Set(entry.players.map((p) => p.clubName))].join(' / ');

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

export function searchEntries(entries: PublicEntry[], query: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.join('').length < 2) return [];
  return entries.filter((entry) => {
    const text = normalize(
      entry.players.map((p) => `${p.firstName} ${p.lastName} ${p.clubName}`).join(' '),
    );
    return words.every((word) => text.includes(word));
  });
}

export function isPubliclyVisible(tournament: Tournament, now = Date.now()) {
  return tournament.publicVisibility !== 'AT_START' || now >= Date.parse(tournament.startsAt);
}

export function matchesOfEntry(matches: Match[], registrationId: string) {
  return matches
    .filter((m) => m.sideA === registrationId || m.sideB === registrationId)
    .sort(
      (a, b) =>
        (a.plannedStartAt ?? '￿').localeCompare(b.plannedStartAt ?? '￿') ||
        (a.number ?? 0) - (b.number ?? 0),
    );
}

export function callTime(matches: Match[], leadMinutes: number) {
  const first = matches.find(
    (m) =>
      m.plannedStartAt &&
      !['AWAITING_SCORE', 'FINISHED', 'WALKOVER', 'CANCELLED'].includes(m.status),
  );
  if (!first?.plannedStartAt) return null;
  return {
    at: new Date(Date.parse(first.plannedStartAt) - leadMinutes * 60_000).toISOString(),
    match: first,
  };
}
