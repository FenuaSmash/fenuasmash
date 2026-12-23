import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { PublicEntry } from '@/api/models';
import { useCourts } from '@/features/courts/api';
import { useEvents } from '@/features/events/api';
import { tournamentMatchesQuery } from '@/features/matches/api';
import { buildMatchLabels } from '@/features/matches/build-labels';
import { LIVE_REFRESH_MS } from '@/features/matches/status';
import { api } from '@/lib/api-client';
import { entryClubs, entryName } from './entries';

export function usePublicEntries(tournamentId: string) {
  return useQuery({
    queryKey: ['tournaments', tournamentId, 'entries'],
    queryFn: () => api<PublicEntry[]>(`/tournaments/${tournamentId}/entries`),
    staleTime: 60_000,
  });
}

export function useLiveMatches(tournamentId: string) {
  return useQuery({ ...tournamentMatchesQuery(tournamentId), refetchInterval: LIVE_REFRESH_MS });
}

export function usePublicLabels(tournamentId: string) {
  const { t } = useTranslation();
  const events = useEvents(tournamentId);
  const courts = useCourts(tournamentId);
  const entries = usePublicEntries(tournamentId);
  const matches = useLiveMatches(tournamentId);

  return useMemo(() => {
    const list = entries.data ?? [];
    return {
      labels: buildMatchLabels(t, {
        entryNames: new Map(list.map((e) => [e.registrationId, entryName(e)])),
        events: events.data ?? [],
        courts: courts.data ?? [],
        matches: matches.data ?? [],
      }),
      clubs: new Map(list.map((e) => [e.registrationId, entryClubs(e)])),
    };
  }, [entries.data, events.data, courts.data, matches.data, t]);
}
