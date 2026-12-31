import type { Tie } from '@/api/models';
import { bySchedule } from '@/features/matches/order';
import { PLANNABLE } from '@/features/schedule/planner';
import {
  keptSlots,
  layTie,
  proposeOrder,
  restWarnings,
  slotPlayers,
  tieCourtCount,
  tieTimeline,
} from '@/features/schedule/tie-planner';
import { db } from './data';

const MINUTE = 60_000;

export function tieContext(tie: Tie) {
  const tournament = db.tournaments.find((t) => t.id === tie.tournamentId);
  const rules = db.teamRules.find((r) => r.tournamentId === tie.tournamentId) ?? null;
  const courts = db.courts.filter((c) => c.tournamentId === tie.tournamentId);
  const relay = tournament?.playMode === 'RELAY';
  return {
    relay,
    rules,
    courts,
    duration: (tournament?.averageMatchMinutes ?? 25) * MINUTE,
    rest: (tournament?.minimumRestMinutes ?? 0) * MINUTE,
    courtCount: tieCourtCount(tie, rules, relay, courts.filter((c) => c.active).length),
    matches: db.matches.filter((m) => m.tieId === tie.id),
  };
}

export function refreshOrderWarnings(tie: Tie) {
  const { matches, duration, rest } = tieContext(tie);
  const courts = Math.max(1, tie.plannedCourtIds.length || tieContext(tie).courtCount);
  const players = slotPlayers(matches);
  tie.orderWarnings = tie.lineupsPublishedAt
    ? restWarnings(tieTimeline(tie.order, players, courts, duration), players, duration, rest)
    : [];
}

export function layOutTie(tie: Tie) {
  const { matches, duration } = tieContext(tie);
  if (tie.startsAt && tie.plannedCourtIds.length > 0) {
    const open = matches.filter((m) => PLANNABLE.includes(m.status));
    for (const placement of layTie(
      tie,
      Date.parse(tie.startsAt),
      tie.plannedCourtIds,
      matches,
      slotPlayers(matches),
      duration,
    )) {
      const match = open.find((m) => m.id === placement.matchId);
      if (match) Object.assign(match, placement);
    }
    const courtNumber = (id: string | null) => db.courts.find((c) => c.id === id)?.number ?? null;
    const numbers = open
      .map((m) => m.number)
      .filter((n): n is number => n != null)
      .sort((a, b) => a - b);
    [...open].sort(bySchedule(courtNumber)).forEach((match, i) => {
      if (numbers[i] !== undefined) match.number = numbers[i];
    });
  }
  refreshOrderWarnings(tie);
}

export function proposeTieOrder(tie: Tie) {
  const { matches, duration, rest, relay, rules, courtCount } = tieContext(tie);
  if (relay || rules?.matchOrder !== 'REST') return;
  const { keep, valid } = keptSlots(tie.order, matches);
  if (!valid) return;
  tie.order = proposeOrder({
    order: tie.order,
    players: slotPlayers(matches),
    courts: Math.max(1, tie.plannedCourtIds.length || courtCount),
    duration,
    rest,
    keep,
  });
}
