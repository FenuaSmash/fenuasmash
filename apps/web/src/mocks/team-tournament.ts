import type {
  Club,
  Court,
  Event,
  Gender,
  Player,
  TeamCaptain,
  TeamRules,
  Tournament,
} from '@/api/models';
import {
  DEFAULT_TEAM_RULES,
  teamRulesFromRequest,
  toTeamRulesRequest,
} from '@/features/teams/rules';

export const TEAM_TOURNAMENT_ID = '10000000-0000-4000-8000-000000000003';

export type TeamRecord = {
  id: string;
  tournamentId: string;
  eventId: string;
  name: string;
  clubId: string | null;
  playerIds: string[];
  managerAccountId: string | null;
  captain: TeamCaptain | null;
  strengthOverride: number | null;
  createdAt: string;
};

export type CaptainAccount = {
  id: string;
  email: string;
  password: string;
  loggedIn: boolean;
};

export type SentEmail = { to: string; subject: string; body: string; sentAt: string };

const pad = (n: number, length: number) => String(n).padStart(length, '0');

const WOMEN = ['Hinatea', 'Maeva', 'Tehani', 'Vaea', 'Poema', 'Ranitea'];
const MEN = ['Taiarii', 'Heimana', 'Teiki', 'Matahi', 'Tavita', 'Rahiti'];
const FAMILIES = ['Atger', 'Bonno', 'Faatau', 'Lehartel', 'Mai', 'Pambrun', 'Salmon', 'Tinomana'];

function teamPlayers(clubs: Club[]): Player[] {
  const list: Player[] = [];
  clubs.forEach((club, c) => {
    const base = 1100 - c * 150;
    const women = c === 3 ? 2 : 3;
    const roster: Gender[] = [
      ...Array<Gender>(women).fill('FEMALE'),
      ...Array<Gender>(3).fill('MALE'),
    ];
    roster.forEach((gender, j) => {
      const n = list.length + 1;
      const ranked = c < 3;
      const points = (offset: number) =>
        ranked
          ? { points: base - j * 40 - offset, position: n + offset / 10 }
          : { points: null, position: null };
      list.push({
        id: `51000000-0000-4000-8000-${pad(n, 12)}`,
        firstName: (gender === 'FEMALE' ? WOMEN : MEN)[(j + c) % 6],
        lastName: FAMILIES[(n * 3) % FAMILIES.length],
        gender,
        birthDate: `${1985 + ((n * 5) % 20)}-${pad((n % 12) + 1, 2)}-${pad((n % 27) + 1, 2)}`,
        club: { id: club.id, name: club.name, logoUrl: club.logoUrl },
        licenseNumber: `PF${pad(20_000 + n * 13, 6)}`,
        email: `equipier${n}@example.com`,
        phone: null,
        rankings: { singles: points(0), doubles: points(30), mixed: points(60) },
      });
    });
  });
  return list;
}

export function seedTeamTournament(organizationId: string, now: string, clubs: Club[]) {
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

  const players = teamPlayers(clubs);
  const ofClub = (clubId: string) => players.filter((p) => p.club.id === clubId).map((p) => p.id);
  const captainAccounts: CaptainAccount[] = [
    {
      id: '91000000-0000-4000-8000-000000000001',
      email: 'capitaine@fenuasmash.pf',
      password: 'capitaine',
      loggedIn: true,
    },
  ];
  const teams: TeamRecord[] = clubs.map((club, c) => ({
    id: `61000000-0000-4000-8000-00000000000${c + 1}`,
    tournamentId: tournament.id,
    eventId: events[0].id,
    name: `${club.name} 1`,
    clubId: club.id,
    playerIds: ofClub(club.id),
    managerAccountId: c === 0 ? captainAccounts[0].id : null,
    captain:
      c === 0
        ? {
            email: captainAccounts[0].email,
            playerId: ofClub(club.id).at(-1) ?? null,
            status: 'ACTIVE',
            invitedAt: now,
          }
        : null,
    strengthOverride: c === 3 ? 450 : null,
    createdAt: now,
  }));

  return { tournament, courts, events, teamRules, players, teams, captainAccounts };
}
