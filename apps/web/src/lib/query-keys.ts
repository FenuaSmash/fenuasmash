import type { PlayerFilters } from '@/features/players/api';
import type { EligiblePlayersParams } from '@/features/registrations/api';

export const queryKeys = {
  me: ['auth', 'me'] as const,
  organizations: ['organizations'] as const,
  tournaments: ['tournaments'] as const,
  tournament: (tournamentId: string) => ['tournaments', tournamentId] as const,
  courts: (tournamentId: string) => ['tournaments', tournamentId, 'courts'] as const,
  teamRules: (tournamentId: string) => ['tournaments', tournamentId, 'team-rules'] as const,
  teams: (eventId: string) => ['events', eventId, 'teams'] as const,
  ties: (eventId: string) => ['events', eventId, 'ties'] as const,
  tournamentTies: (tournamentId: string) => ['tournaments', tournamentId, 'ties'] as const,
  myTeams: ['teams', 'mine'] as const,
  lineup: (tieId: string, teamId: string) => ['ties', tieId, 'lineups', teamId] as const,
  tieMatches: (tieId: string) => ['ties', tieId, 'matches'] as const,
  tablets: (tournamentId: string) => ['tournaments', tournamentId, 'tablets'] as const,
  matches: (tournamentId: string) => ['tournaments', tournamentId, 'matches'] as const,
  scoreCorrections: (matchId: string) => ['matches', matchId, 'score-corrections'] as const,
  schedule: (tournamentId: string) => ['tournaments', tournamentId, 'schedule'] as const,
  matchQueue: (tournamentId: string) => ['tournaments', tournamentId, 'match-queue'] as const,
  courtAssignments: (tournamentId: string) =>
    ['tournaments', tournamentId, 'court-assignments'] as const,
  events: (tournamentId: string) => ['tournaments', tournamentId, 'events'] as const,
  event: (eventId: string) => ['events', eventId] as const,
  draw: (eventId: string) => ['events', eventId, 'draw'] as const,
  poolStandings: (eventId: string) => ['events', eventId, 'draw', 'standings'] as const,
  registrations: (tournamentId: string) => ['tournaments', tournamentId, 'registrations'] as const,
  eligiblePlayersAll: (eventId: string) => ['events', eventId, 'eligible-players'] as const,
  eligiblePlayers: (eventId: string, params: EligiblePlayersParams) =>
    ['events', eventId, 'eligible-players', params] as const,
  clubs: ['clubs'] as const,
  club: (clubId: string) => ['clubs', clubId] as const,
  playersAll: ['players'] as const,
  players: (filters: PlayerFilters) => ['players', 'list', filters] as const,
  player: (playerId: string) => ['players', 'detail', playerId] as const,
};
