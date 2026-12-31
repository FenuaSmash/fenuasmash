import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type {
  Lineup,
  LineupRequest,
  MatchSide,
  Team,
  Tie,
  TieMatch,
  UpdateTieRequest,
} from '@/api/models';
import { api, ApiError } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';

export function useMyTeams() {
  return useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api<Team[]>('/teams/mine') });
}

export function useTournamentTies(tournamentId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.tournamentTies(tournamentId),
    queryFn: () => api<Tie[]>(`/tournaments/${tournamentId}/ties`),
    enabled: enabled && tournamentId !== '',
  });
}

export function useLineup(tieId: string, teamId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.lineup(tieId, teamId),
    queryFn: async () => {
      try {
        return await api<Lineup>(`/ties/${tieId}/lineups/${teamId}`);
      } catch (error) {
        if (error instanceof ApiError && error.code === 'LINEUP_NOT_FOUND') return null;
        throw error;
      }
    },
    enabled: enabled && tieId !== '' && teamId !== '',
  });
}

export function useTieMatches(tieId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.tieMatches(tieId),
    queryFn: () => api<TieMatch[]>(`/ties/${tieId}/matches`),
    enabled: enabled && tieId !== '',
  });
}

const refreshTies = (qc: QueryClient, tieId: string) =>
  Promise.all([
    qc.invalidateQueries({ predicate: (query) => query.queryKey[2] === 'ties' }),
    qc.invalidateQueries({ queryKey: ['ties', tieId] }),
    qc.invalidateQueries({
      predicate: (query) => query.queryKey[0] === 'events' && query.queryKey[2] === 'draw',
    }),
    qc.invalidateQueries({
      predicate: (query) =>
        query.queryKey[0] === 'tournaments' &&
        ['matches', 'schedule', 'match-queue'].includes(String(query.queryKey[2])),
    }),
  ]);

function useTieMutation<TInput, TResult>(
  tieId: string,
  request: (input: TInput) => Promise<TResult>,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => refreshTies(qc, tieId),
  });
}

export const useSaveLineup = (tieId: string, teamId: string) =>
  useTieMutation(tieId, (input: LineupRequest) =>
    api<Lineup>(`/ties/${tieId}/lineups/${teamId}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  );

export const useValidateLineup = (tieId: string, teamId: string) =>
  useTieMutation(tieId, () =>
    api<Lineup>(`/ties/${tieId}/lineups/${teamId}/validate`, { method: 'POST' }),
  );

export const useRejectLineup = (tieId: string, teamId: string) =>
  useTieMutation(tieId, (reason: string) =>
    api<Lineup>(`/ties/${tieId}/lineups/${teamId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  );

export const useReopenLineup = (tieId: string, teamId: string) =>
  useTieMutation(tieId, (until: string | null) =>
    api<Lineup>(`/ties/${tieId}/lineups/${teamId}/reopen`, {
      method: 'POST',
      body: JSON.stringify({ until }),
    }),
  );

export const usePublishLineups = (tieId: string) =>
  useTieMutation(tieId, () => api<Tie>(`/ties/${tieId}/publish-lineups`, { method: 'POST' }));

export const useUpdateTie = (tieId: string) =>
  useTieMutation(tieId, (input: UpdateTieRequest) =>
    api<Tie>(`/ties/${tieId}`, { method: 'PATCH', body: JSON.stringify(input) }),
  );

export const useSetTieOrder = (tieId: string) =>
  useTieMutation(tieId, (slots: number[]) =>
    api<Tie>(`/ties/${tieId}/order`, { method: 'PUT', body: JSON.stringify({ slots }) }),
  );

export function useTie(tieId: string) {
  return useQuery({
    queryKey: ['ties', tieId],
    queryFn: () => api<Tie>(`/ties/${tieId}`),
    enabled: tieId !== '',
  });
}

export const useForfeitTie = (tieId: string) =>
  useTieMutation(tieId, (winner: MatchSide) =>
    api<Tie>(`/ties/${tieId}/walkover`, { method: 'POST', body: JSON.stringify({ winner }) }),
  );

export const useDecideTie = (tieId: string) =>
  useTieMutation(tieId, (winner: MatchSide) =>
    api<Tie>(`/ties/${tieId}/decide`, { method: 'POST', body: JSON.stringify({ winner }) }),
  );
