import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ChangeMatchStatusRequest,
  CorrectScoreRequest,
  CourtAssignment,
  CreateMatchRequest,
  Match,
  MatchOfficialsRequest,
  QueuedMatch,
  ScoreCorrection,
} from '@/api/models';
import { ApiError, api } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { LIVE_REFRESH_MS } from './status';

export const tournamentMatchesQuery = (tournamentId: string) =>
  queryOptions({
    queryKey: queryKeys.matches(tournamentId),
    queryFn: () => api<Match[]>(`/tournaments/${tournamentId}/matches`),
  });

export function useTournamentMatches(tournamentId: string) {
  return useQuery({ ...tournamentMatchesQuery(tournamentId), refetchInterval: LIVE_REFRESH_MS });
}

export function useMatchQueue(tournamentId: string) {
  return useQuery({
    queryKey: queryKeys.matchQueue(tournamentId),
    queryFn: () => api<QueuedMatch[]>(`/tournaments/${tournamentId}/match-queue`),
    refetchInterval: LIVE_REFRESH_MS,
  });
}

export function useCourtAssignments(tournamentId: string) {
  return useQuery({
    queryKey: queryKeys.courtAssignments(tournamentId),
    queryFn: () => api<CourtAssignment[]>(`/tournaments/${tournamentId}/court-assignments`),
    refetchInterval: LIVE_REFRESH_MS,
  });
}

function useRefreshMatches(tournamentId: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: queryKeys.matches(tournamentId) }),
      qc.invalidateQueries({ queryKey: queryKeys.matchQueue(tournamentId) }),
      qc.invalidateQueries({ queryKey: queryKeys.courtAssignments(tournamentId) }),
      qc.invalidateQueries({ queryKey: queryKeys.tournamentTies(tournamentId) }),
      qc.invalidateQueries({ queryKey: ['ties'] }),
      qc.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === 'events' &&
          (query.queryKey[2] === 'ties' || query.queryKey[3] === 'standings'),
      }),
    ]);
}

const isConflict = (error: Error) => error instanceof ApiError && error.status === 409;

export function useAssignCourt(tournamentId: string) {
  const refresh = useRefreshMatches(tournamentId);
  return useMutation({
    mutationFn: ({ match, courtId }: { match: Match; courtId: string }) =>
      api<Match>(`/matches/${match.id}/court`, {
        method: 'POST',
        body: JSON.stringify({ courtId, stateVersion: match.stateVersion }),
      }),
    onSuccess: refresh,
    onError: (error) => (isConflict(error) ? refresh() : undefined),
  });
}

export function useChangeMatchStatus(tournamentId: string) {
  const refresh = useRefreshMatches(tournamentId);
  return useMutation({
    mutationFn: ({
      match,
      ...input
    }: Omit<ChangeMatchStatusRequest, 'stateVersion'> & {
      match: Match;
    }) =>
      api<Match>(`/matches/${match.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ ...input, stateVersion: match.stateVersion }),
      }),
    onSuccess: refresh,
    onError: (error) => (isConflict(error) ? refresh() : undefined),
  });
}

export function useCreateMatch(tournamentId: string) {
  const refresh = useRefreshMatches(tournamentId);
  return useMutation({
    mutationFn: ({ eventId, ...input }: CreateMatchRequest & { eventId: string }) =>
      api<Match>(`/events/${eventId}/matches`, { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: refresh,
  });
}

export function useScoreCorrections(matchId: string) {
  return useQuery({
    queryKey: queryKeys.scoreCorrections(matchId),
    queryFn: () => api<ScoreCorrection[]>(`/matches/${matchId}/score-corrections`),
  });
}

export function useCorrectScore(tournamentId: string) {
  const qc = useQueryClient();
  const refresh = useRefreshMatches(tournamentId);
  const refreshAll = (match: Match) =>
    Promise.all([
      refresh(),
      qc.invalidateQueries({ queryKey: queryKeys.scoreCorrections(match.id) }),
      qc.invalidateQueries({ queryKey: queryKeys.poolStandings(match.eventId) }),
    ]);
  return useMutation({
    mutationFn: ({
      match,
      ...input
    }: Omit<CorrectScoreRequest, 'stateVersion'> & { match: Match }) =>
      api<Match>(`/matches/${match.id}/score-corrections`, {
        method: 'POST',
        body: JSON.stringify({ ...input, stateVersion: match.stateVersion }),
      }),
    onSuccess: (_, { match }) => refreshAll(match),
    onError: (error, { match }) => (isConflict(error) ? refreshAll(match) : undefined),
  });
}

export function useUpdateOfficials(tournamentId: string) {
  const refresh = useRefreshMatches(tournamentId);
  return useMutation({
    mutationFn: ({
      match,
      ...input
    }: Omit<MatchOfficialsRequest, 'stateVersion'> & { match: Match }) =>
      api<Match>(`/matches/${match.id}/officials`, {
        method: 'PATCH',
        body: JSON.stringify({ ...input, stateVersion: match.stateVersion }),
      }),
    onSuccess: refresh,
    onError: (error) => (isConflict(error) ? refresh() : undefined),
  });
}

export function useEnterScore(tournamentId: string) {
  const changeStatus = useChangeMatchStatus(tournamentId);
  const correct = useCorrectScore(tournamentId);
  const submit = (
    match: Match,
    { games, outcome, winner }: Pick<CorrectScoreRequest, 'games' | 'outcome' | 'winner'>,
    onSuccess: () => void,
  ) =>
    match.status === 'FINISHED'
      ? correct.mutate({ match, games, outcome, winner, reason: null }, { onSuccess })
      : changeStatus.mutate({ match, status: 'FINISHED', games, outcome, winner }, { onSuccess });
  return {
    submit,
    isPending: changeStatus.isPending || correct.isPending,
    error: changeStatus.error ?? correct.error,
    reset: () => {
      changeStatus.reset();
      correct.reset();
    },
  };
}
