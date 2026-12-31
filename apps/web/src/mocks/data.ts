import type {
  Court,
  Tie,
  Organization,
  ScheduleEventSetting,
  ScheduleStatus,
  Tablet,
  Tournament,
  Event,
  ScoreCorrection,
} from '@/api/models';
import { clubs, players } from './people';
import { seedPlay } from './matches';
import { seedPreparation } from './preparation';
import { seedRegistrations } from './registrations';
import {
  seedRelayCup,
  seedTeamCup,
  seedTeamTournament,
  type LineupRecord,
  type SentEmail,
} from './team-tournament';

const now = '2026-10-28T00:00:00.000Z';

const organizations: Organization[] = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Ligue de Badminton de Polynésie',
    createdAt: now,
  },
];

const tournaments: Tournament[] = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    organizationId: organizations[0].id,
    name: 'Open de Papeete',
    startsAt: '2026-11-14T18:00:00.000Z',
    endsAt: '2026-11-16T04:00:00.000Z',
    minimumRestMinutes: 20,
    averageMatchMinutes: 25,
    convocationLeadMinutes: 30,
    warmupMinutes: 3,
    publicVisibility: 'ON_PUBLISH',
    createdAt: now,
    updatedAt: now,
    competitionType: 'INDIVIDUAL',
    drawFormat: 'POOLS_THEN_ELIMINATION',
    playMode: 'SETS',
    scoring: { gamesToWin: 2, pointsToWin: 21, twoPointLead: true, pointCap: 30 },
    disciplines: ['MS', 'WS', 'MD', 'WD', 'XD'],
    forbiddenCombinations: [['MS', 'XD']],
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    organizationId: organizations[0].id,
    name: 'Championnat de Polynésie',
    startsAt: '2026-12-05T18:00:00.000Z',
    endsAt: '2026-12-07T04:00:00.000Z',
    minimumRestMinutes: 20,
    averageMatchMinutes: 25,
    convocationLeadMinutes: 30,
    warmupMinutes: 3,
    publicVisibility: 'ON_PUBLISH',
    createdAt: now,
    updatedAt: now,
    competitionType: 'INDIVIDUAL',
    drawFormat: 'POOLS_THEN_ELIMINATION',
    playMode: 'SETS',
    scoring: { gamesToWin: 2, pointsToWin: 21, twoPointLead: true, pointCap: 30 },
    disciplines: ['MS', 'WS', 'MD', 'WD', 'XD'],
    forbiddenCombinations: [],
  },
];

const courts: Court[] = [1, 2, 3, 4].map((n) => ({
  id: `20000000-0000-4000-8000-00000000000${n}`,
  tournamentId: tournaments[0].id,
  number: n,
  active: true,
}));

const events: Event[] = [
  {
    id: '30000000-0000-4000-8000-000000000001',
    tournamentId: tournaments[0].id,
    name: 'Simple Homme',
    discipline: 'MS',
    categoryType: 'OPEN',
    categoryLabel: null,
    plannedDate: '2026-11-14T18:00:00.000Z',
    plannedEndDate: null,
    thirdPlaceMatch: true,
    maxEntries: 24,
    minBirthYear: null,
    maxBirthYear: null,
    poolCount: null,
    poolSize: null,
    qualifiersPerPool: null,
    parentEventId: null,
  },
  {
    id: '30000000-0000-4000-8000-000000000002',
    tournamentId: tournaments[0].id,
    name: 'Simple Homme Cadet',
    discipline: 'MS',
    categoryType: 'AGE',
    categoryLabel: 'Cadet U17',
    plannedDate: '2026-11-14T18:00:00.000Z',
    plannedEndDate: null,
    thirdPlaceMatch: false,
    maxEntries: null,
    minBirthYear: 2011,
    maxBirthYear: null,
    poolCount: null,
    poolSize: null,
    qualifiersPerPool: null,
    parentEventId: null,
  },
  {
    id: '30000000-0000-4000-8000-000000000003',
    tournamentId: tournaments[0].id,
    name: 'Double Mixte',
    discipline: 'XD',
    categoryType: 'OPEN',
    categoryLabel: null,
    plannedDate: '2026-11-16T00:00:00.000Z',
    plannedEndDate: null,
    thirdPlaceMatch: false,
    maxEntries: 16,
    minBirthYear: null,
    maxBirthYear: null,
    poolCount: null,
    poolSize: null,
    qualifiersPerPool: null,
    parentEventId: null,
  },
  {
    id: '30000000-0000-4000-8000-000000000004',
    tournamentId: tournaments[0].id,
    name: 'Simple Dame',
    discipline: 'WS',
    categoryType: 'OPEN',
    categoryLabel: null,
    plannedDate: '2026-11-15T18:00:00.000Z',
    plannedEndDate: null,
    thirdPlaceMatch: false,
    maxEntries: 16,
    minBirthYear: null,
    maxBirthYear: null,
    poolCount: null,
    poolSize: null,
    qualifiersPerPool: null,
    parentEventId: null,
  },
];

const registrations = seedRegistrations(events, players);

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const tablets: Tablet[] = [
  {
    id: '70000000-0000-4000-8000-000000000001',
    courtId: courts[0].id,
    courtNumber: 1,
    deviceName: 'Galaxy Tab A8',
    pairedAt: minutesAgo(90),
    lastSeenAt: minutesAgo(0),
    revokedAt: null,
  },
  {
    id: '70000000-0000-4000-8000-000000000002',
    courtId: courts[1].id,
    courtNumber: 2,
    deviceName: 'iPad 9',
    pairedAt: minutesAgo(80),
    lastSeenAt: minutesAgo(25),
    revokedAt: null,
  },
  {
    id: '70000000-0000-4000-8000-000000000003',
    courtId: courts[1].id,
    courtNumber: 2,
    deviceName: null,
    pairedAt: minutesAgo(200),
    lastSeenAt: minutesAgo(150),
    revokedAt: minutesAgo(120),
  },
];

const { draws, matches } = seedPlay(events, registrations, courts);
const preparation = seedPreparation(tournaments[1], players);
const team = seedTeamTournament(organizations[0].id, now, clubs);
tournaments.push(team.tournament);
const cup = seedTeamCup(organizations[0].id, now, clubs, team.players, team.captainAccounts[0].id);
tournaments.push(cup.tournament);
const relay = seedRelayCup(organizations[0].id, now, clubs, team.players);
tournaments.push(relay.tournament);
const schedules: {
  tournamentId: string;
  status: ScheduleStatus;
  generatedAt: string | null;
  publishedAt: string | null;
  eventSettings: ScheduleEventSetting[];
}[] = [cup.schedule, relay.schedule];

export const db = {
  organizations,
  tournaments,
  courts: [...courts, ...preparation.courts, ...team.courts, ...cup.courts, ...relay.courts],
  events: [...events, ...preparation.events, ...team.events, ...cup.events, ...relay.events],
  clubs,
  players: [...players, ...team.players],
  registrations: [...registrations, ...preparation.registrations],
  draws: [...draws, cup.draw, relay.draw],
  tablets,
  matches: [...matches, ...cup.matches, ...relay.matches],
  schedules,
  scoreCorrections: [] as ScoreCorrection[],
  teamRules: [...team.teamRules, ...cup.teamRules, ...relay.teamRules],
  teams: [...team.teams, ...cup.teams, ...relay.teams],
  captainAccounts: team.captainAccounts,
  sentEmails: [] as SentEmail[],
  ties: [...cup.ties, ...relay.ties] as Tie[],
  lineups: [...cup.lineups, ...relay.lineups] as LineupRecord[],
};
