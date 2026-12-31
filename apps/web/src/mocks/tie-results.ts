import type { Match, TeamRef, Tie } from '@/api/models';
import { DEFAULT_SCORING } from '@/features/matches/scoring';
import { MATCH_DONE, relayEnd, relayTarget, tieResult } from '@/features/teams/results';
import { teamStandings } from '@/features/teams/standings';
import { db } from './data';

const OPEN = ['SCHEDULED', 'READY'];
const DEFAULT_POINTS = { win: 3, draw: 2, loss: 1, forfeit: 0 };

const tournamentOf = (tie: Tie) => db.tournaments.find((t) => t.id === tie.tournamentId);
const rulesOf = (tie: Tie) => db.teamRules.find((r) => r.tournamentId === tie.tournamentId);
export const tieMatches = (tie: Tie) => db.matches.filter((m) => m.tieId === tie.id);

export const isRelay = (tie: Tie) => tournamentOf(tie)?.playMode === 'RELAY';

const ordered = (tie: Tie) =>
  tieMatches(tie).sort(
    (a, b) => tie.order.indexOf(a.tieSlot ?? 0) - tie.order.indexOf(b.tieSlot ?? 0),
  );

function touch(match: Match) {
  match.stateVersion += 1;
  match.updatedAt = new Date().toISOString();
}

export function syncRelay(tie: Tie) {
  const tournament = tournamentOf(tie);
  if (!tournament || tournament.playMode !== 'RELAY') return;
  const scoring = tournament.scoring ?? DEFAULT_SCORING;
  const step = tournament.relayStep ?? 7;
  const matches = ordered(tie);
  let previous: Match | null = null;
  for (const [index, match] of matches.entries()) {
    const target = relayTarget(index, matches.length, step, scoring.pointsToWin);
    const start = previous ? relayEnd(previous) : { a: 0, b: 0 };
    const changed =
      match.relayTarget !== target ||
      JSON.stringify(match.relayStart ?? null) !== JSON.stringify(start);
    if (OPEN.includes(match.status) || match.relayTarget == null) {
      match.relayTarget = target;
      match.relayStart = start;
    }
    if (OPEN.includes(match.status)) {
      const ready =
        Boolean(tie.lineupsPublishedAt) &&
        match.sideA !== null &&
        match.sideB !== null &&
        (previous === null || MATCH_DONE.includes(previous.status));
      const status = ready ? 'READY' : 'SCHEDULED';
      if (match.status !== status || changed) {
        match.status = status;
        touch(match);
      }
    }
    previous = match;
  }
}

const teamRef = (teamId: string): TeamRef | null => {
  const team = db.teams.find((t) => t.id === teamId);
  if (!team) return null;
  const clubName = db.clubs.find((c) => c.id === team.clubId)?.name ?? null;
  return { id: team.id, name: team.name, clubName };
};

function placeTeam(target: Tie, side: 'A' | 'B', teamId: string | null) {
  const ref = teamId ? teamRef(teamId) : null;
  const current = side === 'A' ? target.teamA : target.teamB;
  if ((current?.id ?? null) === (ref?.id ?? null)) return;
  if (tieMatches(target).some((m) => !OPEN.includes(m.status))) return;
  if (side === 'A') target.teamA = ref;
  else target.teamB = ref;
  for (const match of tieMatches(target)) {
    if (side === 'A') match.sideA = ref?.id ?? null;
    else match.sideB = ref?.id ?? null;
    touch(match);
  }
  refreshTie(target, false);
}

function advanceTie(tie: Tie) {
  const winnerOf = (from: Tie, kind: 'WINNER' | 'LOSER') => {
    if (from.status !== 'FINISHED' || !from.winner) return null;
    const side = kind === 'WINNER' ? from.winner : from.winner === 'A' ? 'B' : 'A';
    return (side === 'A' ? from.teamA : from.teamB)?.id ?? null;
  };
  const eventTies = db.ties.filter((t) => t.eventId === tie.eventId);
  const draw = db.draws.find((d) => d.eventId === tie.eventId);
  const rules = rulesOf(tie);
  const standings =
    draw && tie.pool
      ? teamStandings(
          draw,
          eventTies,
          rules?.tiePoints ?? DEFAULT_POINTS,
          rules?.tieBreaks ?? [],
        ).find((p) => p.pool === tie.pool)
      : undefined;
  for (const target of eventTies) {
    for (const side of ['A', 'B'] as const) {
      const source = side === 'A' ? target.sourceA : target.sourceB;
      if (!source) continue;
      if (source.kind === 'POOL_RANK') {
        if (source.pool !== tie.pool || !standings) continue;
        const team = standings.complete
          ? (standings.rows.find((r) => r.rank === source.rank)?.registrationId ?? null)
          : null;
        placeTeam(target, side, team);
      } else if (source.tieId === tie.id) {
        placeTeam(target, side, winnerOf(tie, source.kind));
      }
    }
  }
}

export function refreshTie(tie: Tie, advance = true) {
  const tournament = tournamentOf(tie);
  syncRelay(tie);
  const result = tieResult({
    tie,
    matches: tieMatches(tie),
    scoring: tournament?.scoring ?? DEFAULT_SCORING,
    relay: isRelay(tie),
  });
  Object.assign(tie, result);
  if (advance) advanceTie(tie);
}

export const refreshTieOf = (match: Match) => {
  const tie = match.tieId ? db.ties.find((t) => t.id === match.tieId) : undefined;
  if (tie) refreshTie(tie);
};

export function tiePlayers(match: Match) {
  return [...(match.playersA ?? []), ...(match.playersB ?? [])];
}
