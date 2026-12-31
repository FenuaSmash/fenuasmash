import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useCourts } from '@/features/courts/api';
import { registrationClubs } from '@/features/draw/bracket';
import { useEvents } from '@/features/events/api';
import { useTournamentRegistrations } from '@/features/registrations/api';
import { useTeamRules } from '@/features/teams/api';
import { useTournamentTies } from '@/features/teams/lineups-api';
import { useTournament } from '@/features/tournaments/api';
import { tournamentMatchesQuery } from './api';
import { buildMatchLabels } from './build-labels';
import { registrationLabel, type MatchLabels } from './labels';

export function useMatchLabels(tournamentId: string): MatchLabels {
  const { t } = useTranslation();
  const events = useEvents(tournamentId);
  const registrations = useTournamentRegistrations(tournamentId);
  const courts = useCourts(tournamentId);
  const matches = useQuery(tournamentMatchesQuery(tournamentId));
  const tournament = useTournament(tournamentId);
  const team = tournament.data?.competitionType === 'TEAM';
  const ties = useTournamentTies(tournamentId, team);
  const rules = useTeamRules(tournamentId, team);

  return useMemo(
    () =>
      buildMatchLabels(t, {
        entryNames: new Map((registrations.data ?? []).map((r) => [r.id, registrationLabel(r)])),
        entryClubs: new Map((registrations.data ?? []).map((r) => [r.id, registrationClubs(r)])),
        events: events.data ?? [],
        courts: courts.data ?? [],
        matches: matches.data ?? [],
        ties: ties.data ?? [],
        slots: rules.data?.slots ?? [],
      }),
    [registrations.data, events.data, courts.data, matches.data, ties.data, rules.data, t],
  );
}
