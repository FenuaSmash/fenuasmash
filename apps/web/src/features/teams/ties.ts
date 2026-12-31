import type {
  Draw,
  DrawEntry,
  Event,
  Match,
  Team,
  TeamRef,
  Tie,
  TieSlot,
  TieSource,
} from '@/api/models';
import { generateEventMatches } from '@/features/schedule/generate';
import { byStrength, effectiveStrength } from './roster';

const toTieSource = (source: Match['sourceA']): TieSource | null =>
  source == null
    ? null
    : source.kind === 'POOL_RANK'
      ? source
      : { kind: source.kind, tieId: source.matchId };

export function createTies({
  event,
  draw,
  slots,
  teams,
  firstTieNumber,
  firstMatchNumber,
  newId,
  now,
}: {
  event: Event;
  draw: Draw;
  slots: TieSlot[];
  teams: Map<string, TeamRef>;
  firstTieNumber: number;
  firstMatchNumber: number;
  newId: () => string;
  now: string;
}): { ties: Tie[]; matches: Match[] } {
  const pairs = generateEventMatches(event, draw, firstTieNumber, newId, true);
  const team = (id: string | null) => (id === null ? null : (teams.get(id) ?? null));
  const ties: Tie[] = pairs.map((pair) => ({
    id: pair.id,
    tournamentId: event.tournamentId,
    eventId: event.id,
    number: pair.number,
    teamA: team(pair.sideA),
    teamB: team(pair.sideB),
    sourceA: toTieSource(pair.sourceA),
    sourceB: toTieSource(pair.sourceB),
    round: pair.round,
    pool: pair.pool ?? null,
    bracketPosition: pair.bracketPosition ?? null,
    phase: pair.phase ?? null,
    status: pair.sideA !== null && pair.sideB !== null ? 'READY' : 'SCHEDULED',
    startsAt: null,
    plannedCourtIds: [],
    maxCourts: null,
    lineupDeadline: null,
    lineupA: null,
    lineupB: null,
    lineupsPublishedAt: null,
    order: slots.map((s) => s.slot),
    orderWarnings: [],
    matchCount: slots.length,
    pointsA: 0,
    pointsB: 0,
    winner: null,
    outcome: null,
    matchesWonA: 0,
    matchesWonB: 0,
    gamesWonA: 0,
    gamesWonB: 0,
    rallyPointsA: 0,
    rallyPointsB: 0,
    createdAt: now,
  }));

  let number = firstMatchNumber;
  const matches: Match[] = ties.flatMap((tie) =>
    slots.map((slot) => ({
      id: newId(),
      tournamentId: tie.tournamentId,
      eventId: tie.eventId,
      number: number++,
      round: null,
      phase: null,
      pool: null,
      bracketPosition: null,
      sideA: tie.teamA?.id ?? null,
      sideB: tie.teamB?.id ?? null,
      sourceA: null,
      sourceB: null,
      courtId: null,
      status: 'SCHEDULED',
      winner: null,
      outcome: null,
      startedAt: null,
      endedAt: null,
      plannedStartAt: null,
      plannedCourtId: null,
      tieId: tie.id,
      tieSlot: slot.slot,
      stateVersion: 0,
      createdAt: now,
      updatedAt: now,
    })),
  );

  return { ties, matches };
}

export const isComplete = (team: Pick<Team, 'issues'>) => team.issues.length === 0;

export const teamRef = (team: Pick<Team, 'id' | 'name' | 'clubName'>): TeamRef => ({
  id: team.id,
  name: team.name,
  clubName: team.clubName,
});

export const teamDrawEntries = (teams: Team[]): DrawEntry[] =>
  teams
    .filter(isComplete)
    .sort(byStrength)
    .map((team) => ({
      registrationId: team.id,
      seed: null,
      points: effectiveStrength(team),
      player: null,
      partner: null,
      team: teamRef(team),
    }));
