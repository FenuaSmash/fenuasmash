import type {
  Court,
  Event,
  Match,
  ScheduleEventSetting,
  TeamRules,
  Tie,
  TieOrderWarning,
  Tournament,
} from '@/api/models';
import { inStage, ONGOING, PLANNABLE } from './planner';

const MINUTE = 60_000;
const MAX_DAYS = 7;
const MAX_PERMUTED_SLOTS = 8;

export type SlotPlayers = Map<number, string[]>;
export type TimelineEntry = { slot: number; start: number; court: number };
export type TieRules = Pick<TeamRules, 'simultaneousMatches' | 'maxCourtsPerTie'>;

export function tieCourtCount(
  tie: Pick<Tie, 'maxCourts' | 'matchCount'>,
  rules: TieRules | null,
  relay: boolean,
  activeCourts: number,
) {
  if (relay || rules?.simultaneousMatches === false) return 1;
  const limit = tie.maxCourts ?? rules?.maxCourtsPerTie ?? Number.POSITIVE_INFINITY;
  return Math.max(1, Math.min(limit, tie.matchCount, activeCourts));
}

export function tieTimeline(
  order: number[],
  players: SlotPlayers,
  courts: number,
  duration: number,
): TimelineEntry[] {
  const courtFree = Array.from({ length: Math.max(1, courts) }, () => 0);
  const playerFree = new Map<string, number>();
  let previous = 0;
  return order.map((slot) => {
    const ids = players.get(slot) ?? [];
    const court = courtFree.indexOf(Math.min(...courtFree));
    const start = Math.max(previous, courtFree[court], ...ids.map((id) => playerFree.get(id) ?? 0));
    courtFree[court] = start + duration;
    for (const id of ids) playerFree.set(id, start + duration);
    previous = start;
    return { slot, start, court };
  });
}

export const timelineSpan = (timeline: TimelineEntry[], duration: number) =>
  Math.max(0, ...timeline.map((e) => e.start + duration));

export function restWarnings(
  timeline: TimelineEntry[],
  players: SlotPlayers,
  duration: number,
  rest: number,
): TieOrderWarning[] {
  const byPlayer = new Map<string, TimelineEntry[]>();
  for (const entry of timeline) {
    for (const id of players.get(entry.slot) ?? []) {
      byPlayer.set(id, [...(byPlayer.get(id) ?? []), entry]);
    }
  }
  const warnings: TieOrderWarning[] = [];
  for (const [playerId, entries] of byPlayer) {
    entries.sort((a, b) => a.start - b.start);
    for (let i = 1; i < entries.length; i++) {
      const gap = entries[i].start - (entries[i - 1].start + duration);
      if (gap < rest) {
        warnings.push({ slot: entries[i].slot, playerId, restMinutes: Math.round(gap / MINUTE) });
      }
    }
  }
  return warnings.sort((a, b) => a.slot - b.slot || a.playerId.localeCompare(b.playerId));
}

function leastRest(timeline: TimelineEntry[], players: SlotPlayers, duration: number) {
  const last = new Map<string, number>();
  let least = Number.POSITIVE_INFINITY;
  for (const entry of [...timeline].sort((a, b) => a.start - b.start)) {
    for (const id of players.get(entry.slot) ?? []) {
      const end = last.get(id);
      if (end !== undefined) least = Math.min(least, entry.start - end);
      last.set(id, entry.start + duration);
    }
  }
  return least;
}

function* permutations(items: number[]): Generator<number[]> {
  if (items.length <= 1) {
    yield items;
    return;
  }
  for (let i = 0; i < items.length; i++) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const tail of permutations(rest)) yield [items[i], ...tail];
  }
}

export function proposeOrder({
  order,
  players,
  courts,
  duration,
  rest,
  keep = 0,
}: {
  order: number[];
  players: SlotPlayers;
  courts: number;
  duration: number;
  rest: number;
  keep?: number;
}): number[] {
  const fixed = order.slice(0, keep);
  const free = order.slice(keep);
  if (free.length > MAX_PERMUTED_SLOTS) return order;
  let best = order;
  let bestScore: [number, number, number] | null = null;
  for (const tail of permutations(free)) {
    const candidate = [...fixed, ...tail];
    const timeline = tieTimeline(candidate, players, courts, duration);
    const score: [number, number, number] = [
      leastRest(timeline, players, duration),
      -restWarnings(timeline, players, duration, rest).length,
      -timelineSpan(timeline, duration),
    ];
    const better =
      bestScore === null ||
      score[0] > bestScore[0] ||
      (score[0] === bestScore[0] &&
        (score[1] > bestScore[1] || (score[1] === bestScore[1] && score[2] > bestScore[2])));
    if (better) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

export function keptSlots(order: number[], matches: Pick<Match, 'tieSlot' | 'status'>[]) {
  const started = new Set(
    matches.filter((m) => !PLANNABLE.includes(m.status)).map((m) => m.tieSlot),
  );
  let keep = 0;
  while (keep < order.length && started.has(order[keep])) keep += 1;
  return { keep, valid: started.size === keep };
}

export function validOrder(next: number[], current: number[], keep: number) {
  return (
    next.length === current.length &&
    new Set(next).size === next.length &&
    next.every((slot) => current.includes(slot)) &&
    current.slice(0, keep).every((slot, i) => next[i] === slot)
  );
}

export type TieMatchPlacement = { matchId: string; plannedStartAt: string; plannedCourtId: string };

export function layTie(
  tie: Pick<Tie, 'order'>,
  start: number,
  courtIds: string[],
  matches: Pick<Match, 'id' | 'tieSlot'>[],
  players: SlotPlayers,
  duration: number,
): TieMatchPlacement[] {
  const timeline = tieTimeline(tie.order, players, courtIds.length, duration);
  return timeline.flatMap((entry) =>
    matches
      .filter((m) => m.tieSlot === entry.slot)
      .map((m) => ({
        matchId: m.id,
        plannedStartAt: new Date(start + entry.start).toISOString(),
        plannedCourtId: courtIds[entry.court],
      })),
  );
}

export const slotPlayers = (matches: Pick<Match, 'tieSlot' | 'playersA' | 'playersB'>[]) =>
  new Map(
    matches
      .filter((m) => m.tieSlot != null)
      .map((m) => [m.tieSlot as number, [...(m.playersA ?? []), ...(m.playersB ?? [])]]),
  );

export type TiePlacement = { tieId: string; startsAt: string; courtIds: string[] };

export type TiePlannerInput = {
  tournament: Pick<
    Tournament,
    'startsAt' | 'minimumRestMinutes' | 'averageMatchMinutes' | 'playMode'
  >;
  events: Event[];
  courts: Court[];
  ties: Tie[];
  matches: Match[];
  rules: TieRules | null;
  eventSettings?: ScheduleEventSetting[];
};

const PHASE_ORDER = { POOL: 0, KNOCKOUT: 1, THIRD_PLACE: 1 } as const;

export const tiePlannable = (tie: Tie, matches: Match[]) =>
  tie.status !== 'FINISHED' &&
  tie.status !== 'LEVEL' &&
  matches.every((m) => m.tieId !== tie.id || PLANNABLE.includes(m.status));

export function planTies({
  tournament,
  events,
  courts,
  ties,
  matches,
  rules,
  eventSettings = [],
}: TiePlannerInput): { ties: TiePlacement[]; matches: TieMatchPlacement[] } {
  const duration = (tournament.averageMatchMinutes ?? 25) * MINUTE;
  const rest = tournament.minimumRestMinutes * MINUTE;
  const relay = tournament.playMode === 'RELAY';
  const activeCourts = courts.filter((c) => c.active).sort((a, b) => a.number - b.number);
  if (activeCourts.length === 0) return { ties: [], matches: [] };
  const eventsById = new Map(events.map((e) => [e.id, e]));
  const settings = new Map(eventSettings.map((s) => [s.eventId, s]));
  const priority = new Map(eventSettings.map((s, index) => [s.eventId, index]));
  const matchesOf = (tieId: string) => matches.filter((m) => m.tieId === tieId);
  const lastRound = new Map<string, number>();
  for (const tie of ties) {
    if (tie.phase === 'KNOCKOUT' && tie.round !== null) {
      lastRound.set(tie.eventId, Math.max(lastRound.get(tie.eventId) ?? 0, tie.round));
    }
  }
  const tournamentStart = Date.parse(tournament.startsAt);
  const slotStart = (tie: Tie) => {
    const event = eventsById.get(tie.eventId);
    const setting = settings.get(tie.eventId);
    const base = setting?.startAt
      ? Date.parse(setting.startAt)
      : event?.plannedDate
        ? Date.parse(event.plannedDate)
        : tournamentStart;
    return base + (setting?.offsetSlots ?? 0) * duration;
  };
  const earliest = (tie: Tie) => {
    let time = slotStart(tie);
    const asMatch = { phase: tie.phase, round: tie.round } as Match;
    for (const rule of settings.get(tie.eventId)?.stageStarts ?? []) {
      if (inStage(asMatch, rule.stage, lastRound.get(tie.eventId) ?? 0)) {
        time = Math.max(time, Date.parse(rule.at));
      }
    }
    return time;
  };
  const rank = (tie: Tie) => priority.get(tie.eventId) ?? Number.MAX_SAFE_INTEGER;
  const remaining = ties
    .filter((t) => tiePlannable(t, matches))
    .sort(
      (a, b) =>
        slotStart(a) - slotStart(b) ||
        rank(a) - rank(b) ||
        PHASE_ORDER[a.phase ?? 'POOL'] - PHASE_ORDER[b.phase ?? 'POOL'] ||
        (a.round ?? 0) - (b.round ?? 0) ||
        (a.number ?? 0) - (b.number ?? 0),
    );
  if (remaining.length === 0) return { ties: [], matches: [] };

  const first = Math.min(...remaining.map(slotStart));
  const courtFree = new Map(activeCourts.map((c) => [c.id, first]));
  const teamFree = new Map<string, number>();
  const tieEnd = new Map<string, number>();
  for (const tie of ties.filter((t) => !tiePlannable(t, matches))) {
    const own = matchesOf(tie.id);
    const ends = own
      .filter((m) => m.plannedStartAt)
      .map((m) => Date.parse(m.plannedStartAt as string) + duration);
    const end = Math.max(first, ...ends);
    tieEnd.set(tie.id, end);
    for (const team of [tie.teamA, tie.teamB]) if (team) teamFree.set(team.id, end);
    for (const m of own) {
      if (ONGOING.includes(m.status) && m.courtId && courtFree.has(m.courtId)) {
        courtFree.set(m.courtId, Math.max(courtFree.get(m.courtId) ?? first, first));
      }
    }
  }

  const sourceTies = (tie: Tie) =>
    [tie.sourceA, tie.sourceB].flatMap((source) => {
      if (!source) return [];
      if (source.kind === 'POOL_RANK') {
        return ties
          .filter((t) => t.eventId === tie.eventId && t.phase === 'POOL' && t.pool === source.pool)
          .map((t) => t.id);
      }
      return [source.tieId];
    });

  const tiePlacements: TiePlacement[] = [];
  const matchPlacements: TieMatchPlacement[] = [];
  const limit = first + MAX_DAYS * 24 * 60 * MINUTE;
  while (remaining.length > 0) {
    let chosen: { index: number; start: number; courts: Court[] } | null = null;
    for (const [index, tie] of remaining.entries()) {
      let ready = earliest(tie);
      let blocked = false;
      for (const id of sourceTies(tie)) {
        const end = tieEnd.get(id);
        if (end === undefined) {
          blocked = true;
          break;
        }
        ready = Math.max(ready, end + rest);
      }
      if (blocked) continue;
      for (const team of [tie.teamA, tie.teamB]) {
        const free = team ? teamFree.get(team.id) : undefined;
        if (free !== undefined) ready = Math.max(ready, free + rest);
      }
      const count = tieCourtCount(tie, rules, relay, activeCourts.length);
      const byFree = [...activeCourts].sort(
        (a, b) => (courtFree.get(a.id) ?? first) - (courtFree.get(b.id) ?? first),
      );
      const start = Math.max(ready, courtFree.get(byFree[count - 1].id) ?? first);
      if (chosen === null || start < chosen.start) {
        const courtsAt = activeCourts.filter((c) => (courtFree.get(c.id) ?? first) <= start);
        chosen = { index, start, courts: courtsAt.slice(0, count) };
      }
    }
    if (chosen === null || chosen.start > limit) break;
    const [tie] = remaining.splice(chosen.index, 1);
    const own = matchesOf(tie.id);
    const players = slotPlayers(own);
    const courtIds = chosen.courts.map((c) => c.id);
    const placed = layTie(tie, chosen.start, courtIds, own, players, duration);
    const timeline = tieTimeline(tie.order, players, courtIds.length, duration);
    timeline.forEach((entry) => {
      const id = courtIds[entry.court];
      courtFree.set(
        id,
        Math.max(courtFree.get(id) ?? first, chosen.start + entry.start + duration),
      );
    });
    const end = chosen.start + timelineSpan(timeline, duration);
    tieEnd.set(tie.id, end);
    for (const team of [tie.teamA, tie.teamB]) if (team) teamFree.set(team.id, end);
    tiePlacements.push({
      tieId: tie.id,
      startsAt: new Date(chosen.start).toISOString(),
      courtIds,
    });
    matchPlacements.push(...placed);
  }
  return { ties: tiePlacements, matches: matchPlacements };
}

export function tieNumbers(
  ties: Tie[],
  matches: Match[],
  courtNumber: (courtId: string | null) => number | null,
) {
  const kept = ties.filter((t) => !tiePlannable(t, matches));
  let next = Math.max(0, ...kept.map((t) => t.number ?? 0)) + 1;
  const first = (tie: Tie) =>
    courtNumber(tie.plannedCourtIds[0] ?? null) ?? Number.MAX_SAFE_INTEGER;
  const numbers = new Map<string, number>();
  for (const tie of ties
    .filter((t) => tiePlannable(t, matches))
    .sort(
      (a, b) =>
        (a.startsAt ?? '\uffff').localeCompare(b.startsAt ?? '\uffff') ||
        first(a) - first(b) ||
        (a.number ?? 0) - (b.number ?? 0),
    )) {
    numbers.set(tie.id, next);
    next += 1;
  }
  return numbers;
}
