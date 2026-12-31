import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TeamRules, TeamRulesRequest } from '@/api/models';
import { api, ApiError } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';

export const teamRulesQuery = (tournamentId: string) =>
  queryOptions({
    queryKey: queryKeys.teamRules(tournamentId),
    queryFn: async () => {
      try {
        return await api<TeamRules>(`/tournaments/${tournamentId}/team-rules`);
      } catch (error) {
        if (error instanceof ApiError && error.code === 'TEAM_RULES_NOT_FOUND') return null;
        throw error;
      }
    },
  });

export function useTeamRules(tournamentId: string, enabled = true) {
  return useQuery({ ...teamRulesQuery(tournamentId), enabled: enabled && tournamentId !== '' });
}

export function useSaveTeamRules(tournamentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TeamRulesRequest) =>
      api<TeamRules>(`/tournaments/${tournamentId}/team-rules`, {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    onSuccess: (rules) => qc.setQueryData(queryKeys.teamRules(tournamentId), rules),
  });
}
