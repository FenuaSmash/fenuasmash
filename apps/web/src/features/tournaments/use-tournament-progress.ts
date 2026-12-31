import { useQueries, useQuery } from '@tanstack/react-query';
import { useCourts } from '@/features/courts/api';
import { drawQuery } from '@/features/draw/api';
import { useEvents } from '@/features/events/api';
import { tournamentMatchesQuery } from '@/features/matches/api';
import { scheduleQuery } from '@/features/schedule/api';
import { useTournamentRegistrations } from '@/features/registrations/api';
import { teamsQuery, useTeamRules } from '@/features/teams/api';
import { useTournament } from './api';
import { computeProgress, drawableEvents } from './progress';

export function useTournamentProgress(tournamentId: string) {
  const tournament = useTournament(tournamentId);
  const team = tournament.data?.competitionType === 'TEAM';
  const teamRules = useTeamRules(tournamentId, team);
  const courts = useCourts(tournamentId);
  const events = useEvents(tournamentId);
  const registrations = useTournamentRegistrations(tournamentId);
  const matches = useQuery(tournamentMatchesQuery(tournamentId));
  const schedule = useQuery(scheduleQuery(tournamentId));
  const playable = drawableEvents(events.data ?? []);
  const draws = useQueries({ queries: playable.map((event) => drawQuery(event.id)) });
  const teams = useQueries({
    queries: playable.map((event) => ({ ...teamsQuery(event.id), enabled: team })),
  });

  if (
    !tournament.data ||
    (team && teamRules.isPending) ||
    !courts.data ||
    !events.data ||
    !registrations.data ||
    draws.some((d) => d.isPending) ||
    (team && teams.some((q) => q.isPending))
  ) {
    return null;
  }

  return computeProgress({
    courts: courts.data,
    events: events.data,
    registrations: registrations.data,
    draws: new Map(playable.map((event, i) => [event.id, draws[i].data ?? null])),
    matches: matches.data ?? [],
    schedule: schedule.data ?? null,
    teamRulesMissing: team && teamRules.data === null,
    teams: team ? teams.flatMap((q) => q.data ?? []) : undefined,
  });
}
