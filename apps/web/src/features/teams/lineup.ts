import type {
  Discipline,
  Gender,
  Lineup,
  LineupIssue,
  LineupRequest,
  PlayerRankings,
  TeamIssueCode,
  TeamRules,
  Tie,
  TieSlot,
} from '@/api/models';
import { isDoubles } from '@/features/registrations/constants';

export type LineupCode =
  | 'MISSING_SLOT'
  | 'UNKNOWN_SLOT'
  | 'WRONG_PLAYER_COUNT'
  | 'PLAYER_TWICE_IN_MATCH'
  | 'PLAYER_NOT_IN_TEAM'
  | 'WRONG_GENDER'
  | 'TOO_MANY_MATCHES'
  | 'FORBIDDEN_COMBINATION'
  | 'STRENGTH_ORDER';

export const LINEUP_MESSAGES: Record<LineupCode, string> = {
  MISSING_SLOT: 'The match has no player yet',
  UNKNOWN_SLOT: 'No such match in the tie',
  WRONG_PLAYER_COUNT: 'One player in singles, two in doubles',
  PLAYER_TWICE_IN_MATCH: 'The same player twice in the match',
  PLAYER_NOT_IN_TEAM: 'Not a player of the team',
  WRONG_GENDER: 'The gender does not fit the discipline',
  TOO_MANY_MATCHES: 'The player plays too many matches',
  FORBIDDEN_COMBINATION: 'The player plays a forbidden combination',
  STRENGTH_ORDER: 'A stronger player or pair should play the first match',
};

export type RosterEntry = { id: string; gender: Gender; rankings: PlayerRankings };
export type SlotChoice = { slot: number; playerIds: string[] };

type LineupRules = Pick<
  TeamRules,
  'slots' | 'maxMatchesPerPlayer' | 'disciplineGenders' | 'forbiddenCombinations' | 'strengthOrder'
>;

export const playersPerSlot = (discipline: Discipline) => (isDoubles(discipline) ? 2 : 1);

export const emptyChoices = (slots: TieSlot[]): SlotChoice[] =>
  slots.map((s) => ({ slot: s.slot, playerIds: [] }));

export const choicesOf = (lineup: Lineup | null, slots: TieSlot[]): SlotChoice[] =>
  slots.map((s) => ({
    slot: s.slot,
    playerIds: lineup?.slots.find((l) => l.slot === s.slot)?.players.map((p) => p.id) ?? [],
  }));

export const toLineupRequest = (choices: SlotChoice[], submit: boolean): LineupRequest => ({
  slots: choices.map((c) => ({ slot: c.slot, playerIds: c.playerIds.filter(Boolean) })),
  submit,
});

function genderFits(discipline: Discipline, genders: Gender[]) {
  switch (discipline) {
    case 'MS':
    case 'MD':
      return genders.every((g) => g === 'MALE');
    case 'WS':
    case 'WD':
      return genders.every((g) => g === 'FEMALE');
    case 'XD':
      return genders.length < 2 || new Set(genders).size === 2;
    default:
      return true;
  }
}

export const isLineupCode = (code: string): code is LineupCode => code in LINEUP_MESSAGES;

const TEAM_CODES: string[] = [
  'TEAM_SIZE',
  'NOT_ENOUGH_WOMEN',
  'NOT_ENOUGH_MEN',
  'TOO_MANY_WOMEN',
  'TOO_MANY_MEN',
  'PLAYER_NOT_IN_TEAM_CLUB',
];
export const isTeamCode = (code: string): code is TeamIssueCode => TEAM_CODES.includes(code);

export const disciplinePoints = (discipline: Discipline, rankings: PlayerRankings) =>
  (discipline === 'XD'
    ? rankings.mixed.points
    : isDoubles(discipline)
      ? rankings.doubles.points
      : rankings.singles.points) ?? null;

export function allowedGenders(discipline: Discipline, index: number): Gender[] {
  switch (discipline) {
    case 'MS':
    case 'MD':
      return ['MALE'];
    case 'WS':
    case 'WD':
      return ['FEMALE'];
    case 'XD':
      return [index === 0 ? 'MALE' : 'FEMALE'];
    default:
      return ['MALE', 'FEMALE'];
  }
}

function slotStrength(discipline: Discipline, players: RosterEntry[]) {
  return players.reduce((sum, p) => sum + (disciplinePoints(discipline, p.rankings) ?? 0), 0);
}

export function lineupIssues(
  rules: LineupRules,
  roster: RosterEntry[],
  choices: SlotChoice[],
  { complete }: { complete: boolean },
): LineupIssue[] {
  const issues: LineupIssue[] = [];
  const add = (code: LineupCode, slot: number | null, playerId: string | null = null) =>
    issues.push({ code, slot, playerId, message: LINEUP_MESSAGES[code] });
  const byId = new Map(roster.map((p) => [p.id, p]));
  const chosen = new Map(choices.map((c) => [c.slot, c.playerIds.filter(Boolean)]));

  for (const c of choices) {
    if (!rules.slots.some((s) => s.slot === c.slot)) add('UNKNOWN_SLOT', c.slot);
  }

  const played = new Map<string, Discipline[]>();
  for (const slot of rules.slots) {
    const ids = chosen.get(slot.slot) ?? [];
    const needed = playersPerSlot(slot.discipline);
    if (ids.length === 0) {
      if (complete) add('MISSING_SLOT', slot.slot);
      continue;
    }
    if (complete ? ids.length !== needed : ids.length > needed) {
      add('WRONG_PLAYER_COUNT', slot.slot);
    }
    if (new Set(ids).size !== ids.length) add('PLAYER_TWICE_IN_MATCH', slot.slot, ids[0]);
    const known = ids.flatMap((id) => {
      const player = byId.get(id);
      if (!player) add('PLAYER_NOT_IN_TEAM', slot.slot, id);
      return player ? [player] : [];
    });
    if (
      rules.disciplineGenders &&
      !genderFits(
        slot.discipline,
        known.map((p) => p.gender),
      )
    ) {
      add(
        'WRONG_GENDER',
        slot.slot,
        known.find((p) => !genderFits(slot.discipline, [p.gender]))?.id ?? null,
      );
    }
    for (const id of new Set(ids)) played.set(id, [...(played.get(id) ?? []), slot.discipline]);
  }

  for (const [playerId, disciplines] of played) {
    if (rules.maxMatchesPerPlayer !== null && disciplines.length > rules.maxMatchesPerPlayer) {
      add('TOO_MANY_MATCHES', null, playerId);
    }
    const count = (d: Discipline) => disciplines.filter((x) => x === d).length;
    const forbidden = rules.forbiddenCombinations.some(([a, b]) =>
      a === b ? count(a) >= 2 : count(a) > 0 && count(b) > 0,
    );
    if (forbidden) add('FORBIDDEN_COMBINATION', null, playerId);
  }

  if (rules.strengthOrder) {
    const groups = new Map<Discipline, TieSlot[]>();
    for (const slot of rules.slots)
      groups.set(slot.discipline, [...(groups.get(slot.discipline) ?? []), slot]);
    for (const [discipline, slots] of groups) {
      const ordered = [...slots].sort((a, b) => a.slot - b.slot);
      for (let i = 1; i < ordered.length; i++) {
        const strength = (slot: TieSlot) => {
          const ids = chosen.get(slot.slot) ?? [];
          if (ids.length !== playersPerSlot(discipline)) return null;
          const players = ids.flatMap((id) => byId.get(id) ?? []);
          return players.length === ids.length ? slotStrength(discipline, players) : null;
        };
        const before = strength(ordered[i - 1]);
        const after = strength(ordered[i]);
        if (before !== null && after !== null && after > before) {
          add('STRENGTH_ORDER', ordered[i].slot);
        }
      }
    }
  }

  return issues;
}

export function captainLock(
  tie: Pick<Tie, 'lineupDeadline' | 'lineupsPublishedAt'>,
  lineup: Pick<Lineup, 'status' | 'reopenedUntil'> | null,
  now: number,
): 'PUBLISHED' | 'VALIDATED' | 'DEADLINE_PASSED' | null {
  if (tie.lineupsPublishedAt) return 'PUBLISHED';
  if (lineup?.status === 'VALIDATED') return 'VALIDATED';
  const reopened = lineup?.reopenedUntil ? Date.parse(lineup.reopenedUntil) > now : false;
  if (tie.lineupDeadline && Date.parse(tie.lineupDeadline) <= now && !reopened) {
    return 'DEADLINE_PASSED';
  }
  return null;
}

export function lineupMissing(
  tie: Pick<Tie, 'lineupDeadline'>,
  status: Lineup['status'] | null,
  now: number,
) {
  const open = status === null || status === 'DRAFT' || status === 'REJECTED';
  return open && tie.lineupDeadline !== null && Date.parse(tie.lineupDeadline) <= now;
}

export const sideOf = (tie: Pick<Tie, 'teamA'>, teamId: string): 'A' | 'B' =>
  tie.teamA?.id === teamId ? 'A' : 'B';

export function reopenDefault(tie: Pick<Tie, 'startsAt'>, now: number): string {
  const soon = now + 30 * 60_000;
  const start = tie.startsAt ? Date.parse(tie.startsAt) : Infinity;
  return new Date(Math.min(soon, start)).toISOString();
}
