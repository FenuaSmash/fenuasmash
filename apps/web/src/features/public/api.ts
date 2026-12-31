import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { Match, MatchSide, PublicEntry, Tie } from '@/api/models';
import { useCourts } from '@/features/courts/api';
import { useEvents } from '@/features/events/api';
import { tournamentMatchesQuery } from '@/features/matches/api';
import { buildMatchLabels } from '@/features/matches/build-labels';
import { LIVE_REFRESH_MS } from '@/features/matches/status';
import { playerName } from '@/features/registrations/format';
import { useTeamRules } from '@/features/teams/api';
import { useTieMatches } from '@/features/teams/lineups-api';
import { useTournament } from '@/features/tournaments/api';
import { queryKeys } from '@/lib/query-keys';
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

export function useLiveTies(tournamentId: string) {
  const tournament = useTournament(tournamentId);
  return useQuery({
    queryKey: queryKeys.tournamentTies(tournamentId),
    queryFn: () => api<Tie[]>(`/tournaments/${tournamentId}/ties`),
    enabled: tournament.data?.competitionType === 'TEAM',
    refetchInterval: LIVE_REFRESH_MS,
  });
}

export function useTiePlayerNames(match: Match | null) {
  const tieId = match?.tieId ?? '';
  const entries = useTieMatches(tieId, tieId !== '');
  const entry = entries.data?.find((e) => e.slot === match?.tieSlot);
  return (side: MatchSide) => {
    const list = side === 'A' ? entry?.playersA : entry?.playersB;
    return list?.length ? list.map(playerName).join(' / ') : undefined;
  };
}

export function usePublicLabels(tournamentId: string) {
  const { t } = useTranslation();
  const events = useEvents(tournamentId);
  const courts = useCourts(tournamentId);
  const entries = usePublicEntries(tournamentId);
  const matches = useLiveMatches(tournamentId);
  const tournament = useTournament(tournamentId);
  const ties = useLiveTies(tournamentId);
  const rules = useTeamRules(tournamentId, tournament.data?.competitionType === 'TEAM');

  return useMemo(() => {
    const list = entries.data ?? [];
    return {
      labels: buildMatchLabels(t, {
        entryNames: new Map(list.map((e) => [e.registrationId, entryName(e)])),
        events: events.data ?? [],
        courts: courts.data ?? [],
        matches: matches.data ?? [],
        ties: ties.data ?? [],
        slots: rules.data?.slots ?? [],
      }),
      clubs: new Map(list.map((e) => [e.registrationId, entryClubs(e)])),
      ties: ties.data ?? [],
    };
  }, [entries.data, events.data, courts.data, matches.data, ties.data, rules.data, t]);
}
