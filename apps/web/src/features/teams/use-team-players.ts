import { useQueries } from '@tanstack/react-query';
import type { PlayerSummary, Team } from '@/api/models';
import { useEvents } from '@/features/events/api';
import { teamsQuery } from './api';

const playersOf = (lists: (Team[] | undefined)[]) => {
  const players = new Map<string, PlayerSummary>();
  for (const list of lists) {
    for (const team of list ?? []) for (const p of team.players ?? []) players.set(p.id, p);
  }
  return players;
};

export function useTeamPlayers(tournamentId: string, enabled: boolean) {
  const events = useEvents(tournamentId);
  return useQueries({
    queries: (enabled ? (events.data ?? []) : []).map((event) => teamsQuery(event.id)),
    combine: (results) => playersOf(results.map((r) => r.data)),
  });
}
