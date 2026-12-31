import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CaptainRequest, Team, TeamRequest, TeamRules, TeamRulesRequest } from '@/api/models';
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

export const teamsQuery = (eventId: string) =>
  queryOptions({
    queryKey: queryKeys.teams(eventId),
    queryFn: () => api<Team[]>(`/events/${eventId}/teams`),
  });

export function useTeams(eventId: string) {
  return useQuery({ ...teamsQuery(eventId), enabled: eventId !== '' });
}

function useTeamMutation<T>(eventId: string, request: (input: T) => Promise<Team | void>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.teams(eventId) }),
  });
}

export const useCreateTeam = (eventId: string) =>
  useTeamMutation(eventId, (input: TeamRequest) =>
    api<Team>(`/events/${eventId}/teams`, { method: 'POST', body: JSON.stringify(input) }),
  );

export const useUpdateTeam = (eventId: string, teamId: string) =>
  useTeamMutation(eventId, (input: TeamRequest) =>
    api<Team>(`/teams/${teamId}`, { method: 'PATCH', body: JSON.stringify(input) }),
  );

export const useDeleteTeam = (eventId: string) =>
  useTeamMutation(eventId, (teamId: string) => api<void>(`/teams/${teamId}`, { method: 'DELETE' }));

export const useAddTeamMember = (eventId: string, teamId: string) =>
  useTeamMutation(eventId, (playerId: string) =>
    api<Team>(`/teams/${teamId}/members`, {
      method: 'POST',
      body: JSON.stringify({ playerId }),
    }),
  );

export const useRemoveTeamMember = (eventId: string, teamId: string) =>
  useTeamMutation(eventId, (playerId: string) =>
    api<Team>(`/teams/${teamId}/members/${playerId}`, { method: 'DELETE' }),
  );

export const useInviteCaptain = (eventId: string, teamId: string) =>
  useTeamMutation(eventId, (input: CaptainRequest) =>
    api<Team>(`/teams/${teamId}/captain`, { method: 'PUT', body: JSON.stringify(input) }),
  );

export const useRemoveCaptain = (eventId: string, teamId: string) =>
  useTeamMutation(eventId, () => api<Team>(`/teams/${teamId}/captain`, { method: 'DELETE' }));
