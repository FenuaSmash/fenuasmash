import type { Court, Event, TeamRules, Tournament } from '@/api/models';
import {
  DEFAULT_TEAM_RULES,
  teamRulesFromRequest,
  toTeamRulesRequest,
} from '@/features/teams/rules';

export const TEAM_TOURNAMENT_ID = '10000000-0000-4000-8000-000000000003';

export function seedTeamTournament(organizationId: string, now: string) {
  const tournament: Tournament = {
    id: TEAM_TOURNAMENT_ID,
    organizationId,
    name: 'Interclubs de Polynésie',
    startsAt: '2027-01-16T18:00:00.000Z',
    endsAt: '2027-01-17T04:00:00.000Z',
    minimumRestMinutes: 20,
    averageMatchMinutes: 25,
    convocationLeadMinutes: 30,
    warmupMinutes: 3,
    publicVisibility: 'ON_PUBLISH',
    createdAt: now,
    updatedAt: now,
    competitionType: 'TEAM',
    drawFormat: 'SINGLE_POOL',
    playMode: 'SETS',
    relayStep: null,
    scoring: { gamesToWin: 2, pointsToWin: 21, twoPointLead: true, pointCap: 30 },
    disciplines: ['MS', 'WS', 'MD', 'WD', 'XD'],
    forbiddenCombinations: [],
  };

  const courts: Court[] = [1, 2, 3, 4, 5, 6].map((n) => ({
    id: `22000000-0000-4000-8000-00000000000${n}`,
    tournamentId: tournament.id,
    number: n,
    active: true,
  }));

  const events: Event[] = [
    {
      id: '32000000-0000-4000-8000-000000000001',
      tournamentId: tournament.id,
      name: 'Division 1',
      discipline: 'MS',
      categoryType: 'LEVEL',
      categoryLabel: 'Division 1',
      plannedDate: tournament.startsAt,
      plannedEndDate: null,
      thirdPlaceMatch: false,
      maxEntries: null,
      minBirthYear: null,
      maxBirthYear: null,
      poolCount: null,
      poolSize: null,
      qualifiersPerPool: null,
      parentEventId: null,
    },
  ];

  const teamRules: TeamRules[] = [
    teamRulesFromRequest(tournament.id, toTeamRulesRequest(DEFAULT_TEAM_RULES, 'SETS'), false),
  ];

  return { tournament, courts, events, teamRules };
}
