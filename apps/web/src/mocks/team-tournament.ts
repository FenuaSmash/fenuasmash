import type {
  Club,
  Court,
  Draw,
  DrawEntry,
  Event,
  LineupStatus,
  Match,
  Tie,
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
import { makeDraw } from '@/features/draw/algorithm';
import type { SlotChoice } from '@/features/teams/lineup';
import { teamStrength } from '@/features/teams/roster';
import { layTie } from '@/features/schedule/tie-planner';
import { createTies } from '@/features/teams/ties';
import { seededRandom } from './matches';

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

export type LineupRecord = {
  tieId: string;
  teamId: string;
  status: LineupStatus;
  slots: SlotChoice[];
  submittedAt: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  reopenedUntil: string | null;
  updatedBy: 'CAPTAIN' | 'ORGANIZER' | null;
};

export const TEAM_CUP_ID = '10000000-0000-4000-8000-000000000004';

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

const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

function standardLineup(players: Player[]): SlotChoice[] {
  const women = players.filter((p) => p.gender === 'FEMALE').map((p) => p.id);
  const men = players.filter((p) => p.gender === 'MALE').map((p) => p.id);
  return [
    { slot: 1, playerIds: [men[0]] },
    { slot: 2, playerIds: [women[0]] },
    { slot: 3, playerIds: [men[1], men[2]] },
    { slot: 4, playerIds: [women[1], women[2]] },
    { slot: 5, playerIds: [men[0], women[0]] },
  ];
}

export function seedTeamCup(
  organizationId: string,
  now: string,
  clubs: Club[],
  players: Player[],
  captainAccountId: string,
) {
  const tournament: Tournament = {
    id: TEAM_CUP_ID,
    organizationId,
    name: 'Coupe des clubs de Tahiti',
    startsAt: minutesFromNow(-60),
    endsAt: minutesFromNow(10 * 60),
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
  const courts: Court[] = [1, 2, 3, 4].map((n) => ({
    id: `23000000-0000-4000-8000-00000000000${n}`,
    tournamentId: tournament.id,
    number: n,
    active: true,
  }));
  const event: Event = {
    id: '33000000-0000-4000-8000-000000000001',
    tournamentId: tournament.id,
    name: 'Coupe',
    discipline: 'MS',
    categoryType: 'LEVEL',
    categoryLabel: 'Coupe',
    plannedDate: tournament.startsAt,
    plannedEndDate: null,
    thirdPlaceMatch: false,
    maxEntries: null,
    minBirthYear: null,
    maxBirthYear: null,
    poolCount: 1,
    poolSize: null,
    qualifiersPerPool: null,
    parentEventId: null,
  };
  const rules = teamRulesFromRequest(
    tournament.id,
    toTeamRulesRequest(DEFAULT_TEAM_RULES, 'SETS'),
    true,
  );

  const rosters = clubs.slice(0, 3).map((club) => players.filter((p) => p.club.id === club.id));
  const teams: TeamRecord[] = clubs.slice(0, 3).map((club, c) => ({
    id: `62000000-0000-4000-8000-00000000000${c + 1}`,
    tournamentId: tournament.id,
    eventId: event.id,
    name: club.name,
    clubId: club.id,
    playerIds: rosters[c].map((p) => p.id),
    managerAccountId: c === 0 ? captainAccountId : null,
    captain:
      c === 0
        ? {
            email: 'capitaine@fenuasmash.pf',
            playerId: rosters[c].at(-1)?.id ?? null,
            status: 'ACTIVE',
            invitedAt: now,
          }
        : null,
    strengthOverride: null,
    createdAt: now,
  }));

  const entries: DrawEntry[] = teams.map((team, c) => ({
    registrationId: team.id,
    seed: null,
    points: teamStrength(rosters[c]),
    player: null,
    partner: null,
    team: { id: team.id, name: team.name, clubName: team.name },
  }));
  const plan = makeDraw({
    format: 'SINGLE_POOL',
    ranked: entries,
    poolCount: 1,
    qualifiersPerPool: null,
    seedCount: null,
    random: seededRandom(11),
  });
  const draw: Draw = {
    eventId: event.id,
    status: 'PUBLISHED',
    seedCount: plan.seedCount,
    pools: plan.pools,
    bracket: plan.bracket,
    excludedRegistrationIds: [],
    createdAt: now,
    publishedAt: now,
  };
  let id = 0;
  const created = createTies({
    event,
    draw,
    slots: rules.slots,
    teams: new Map(teams.map((t) => [t.id, { id: t.id, name: t.name, clubName: t.name }])),
    firstTieNumber: 1,
    firstMatchNumber: 1,
    newId: () => `7${id < 9 ? 1 : 2}000000-0000-4000-8000-${String(++id).padStart(12, '0')}`,
    now,
  });
  const papeete = teams[0].id;
  const withoutPapeete = created.ties.find(
    (t) => t.teamA?.id !== papeete && t.teamB?.id !== papeete,
  );
  const papeeteTies = created.ties.filter((t) => t !== withoutPapeete);
  const starts = new Map<Tie | undefined, number>([
    [withoutPapeete, 20],
    [papeeteTies[0], 150],
    [papeeteTies[1], 300],
  ]);
  const ties: Tie[] = created.ties.map((tie) => {
    const start = minutesFromNow(starts.get(tie) ?? 400);
    return {
      ...tie,
      startsAt: start,
      lineupDeadline: new Date(
        Date.parse(start) - rules.lineupDeadlineMinutes * 60_000,
      ).toISOString(),
      plannedCourtIds: courts.slice(0, 2).map((c) => c.id),
    };
  });

  const rosterOf = (teamId: string) => rosters[teams.findIndex((t) => t.id === teamId)];
  const lineup = (
    tie: Tie | undefined,
    teamId: string | undefined,
    status: LineupStatus,
    partial = false,
  ): LineupRecord[] => {
    if (!tie || !teamId) return [];
    const slots = standardLineup(rosterOf(teamId));
    return [
      {
        tieId: tie.id,
        teamId,
        status,
        slots: partial ? slots.map((s, i) => (i < 2 ? s : { ...s, playerIds: [] })) : slots,
        submittedAt: status === 'DRAFT' ? null : minutesFromNow(-90),
        reviewedAt: status === 'VALIDATED' ? minutesFromNow(-60) : null,
        rejectionReason: null,
        reopenedUntil: null,
        updatedBy: 'CAPTAIN',
      },
    ];
  };
  const first = ties.find((t) => t.id === withoutPapeete?.id);
  const second = ties.find((t) => t.id === papeeteTies[0]?.id);
  const opponent = (tie: Tie | undefined) =>
    tie?.teamA?.id === papeete ? tie?.teamB?.id : tie?.teamA?.id;
  const lineups: LineupRecord[] = [
    ...lineup(first, first?.teamA?.id, 'VALIDATED'),
    ...lineup(second, papeete, 'DRAFT', true),
    ...lineup(second, opponent(second), 'SUBMITTED'),
  ];
  for (const tie of ties) {
    const status = (teamId: string | undefined) =>
      lineups.find((l) => l.tieId === tie.id && l.teamId === teamId)?.status ?? null;
    tie.lineupA = status(tie.teamA?.id);
    tie.lineupB = status(tie.teamB?.id);
  }
  const matches: Match[] = created.matches;
  for (const tie of ties) {
    for (const placement of layTie(
      tie,
      Date.parse(tie.startsAt ?? now),
      tie.plannedCourtIds,
      matches.filter((m) => m.tieId === tie.id),
      new Map(),
      (tournament.averageMatchMinutes ?? 25) * 60_000,
    )) {
      const match = matches.find((m) => m.id === placement.matchId);
      if (match) Object.assign(match, placement);
    }
  }
  const schedule = {
    tournamentId: tournament.id,
    status: 'PUBLISHED' as const,
    generatedAt: minutesFromNow(-24 * 60),
    publishedAt: minutesFromNow(-24 * 60),
    eventSettings: [],
  };

  return {
    schedule,
    tournament,
    courts,
    events: [event],
    teamRules: [rules],
    teams,
    draw,
    ties,
    matches,
    lineups,
  };
}
