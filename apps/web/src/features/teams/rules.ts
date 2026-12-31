import { z } from 'zod';
import type {
  Discipline,
  PlayMode,
  TeamRosterRule,
  TeamRules,
  TeamRulesRequest,
  TieBreak,
  TieMatchOrder,
} from '@/api/models';
import { DISCIPLINES } from '@/features/events/constants';
import { key, type TranslationKey } from '@/i18n/keys';

export const TIE_BREAKS = [
  'HEAD_TO_HEAD',
  'MATCHES_DIFFERENCE',
  'GAMES_DIFFERENCE',
  'POINTS_DIFFERENCE',
] as const satisfies readonly TieBreak[];

export const ROSTER_RULES = ['TEAM_CLUB', 'ANY_CLUB'] as const satisfies readonly TeamRosterRule[];
export const MATCH_ORDERS = ['FIXED', 'REST'] as const satisfies readonly TieMatchOrder[];
export const GENDER_MODES = ['MIXED', 'SINGLE'] as const;
export type GenderMode = (typeof GENDER_MODES)[number];

export const MAX_TEAM_SIZE = 30;
export const MAX_TIE_SLOTS = 20;

type Places = { men: number; women: number; any: number };

const PLACES: Record<Discipline, Places> = {
  MS: { men: 1, women: 0, any: 0 },
  WS: { men: 0, women: 1, any: 0 },
  MD: { men: 2, women: 0, any: 0 },
  WD: { men: 0, women: 2, any: 0 },
  XD: { men: 1, women: 1, any: 0 },
  OD: { men: 0, women: 0, any: 2 },
};

const MEN_DISCIPLINES: Discipline[] = ['MS', 'MD'];
const WOMEN_DISCIPLINES: Discipline[] = ['WS', 'WD'];

export const playersInSlot = (discipline: Discipline) => {
  const places = PLACES[discipline];
  return places.men + places.women + places.any;
};

export function slotLabels(disciplines: Discipline[]): string[] {
  const total = new Map<Discipline, number>();
  for (const d of disciplines) total.set(d, (total.get(d) ?? 0) + 1);
  const seen = new Map<Discipline, number>();
  return disciplines.map((d) => {
    const n = (seen.get(d) ?? 0) + 1;
    seen.set(d, n);
    return (total.get(d) ?? 0) > 1 ? `${d}${n}` : d;
  });
}

export function relayTargets(slotCount: number, step: number, target: number): number[] {
  return Array.from({ length: slotCount }, (_, i) =>
    i === slotCount - 1 ? target : (i + 1) * step,
  );
}

export const relayFits = (slotCount: number, step: number, target: number) =>
  slotCount > 0 && (slotCount - 1) * step < target;

function neededFor(
  places: number[],
  disciplines: Discipline[],
  maxMatchesPerPlayer: number | null,
  forbidden: [Discipline, Discipline][],
) {
  const perSlot = Math.max(0, ...places);
  const total = places.reduce((sum, n) => sum + n, 0);
  const byLimit = maxMatchesPerPlayer ? Math.ceil(total / maxMatchesPerPlayer) : perSlot;
  const sameDiscipline = forbidden
    .filter(([a, b]) => a === b)
    .map(([d]) => places.filter((_, i) => disciplines[i] === d).reduce((sum, n) => sum + n, 0));
  return Math.max(perSlot, byLimit, ...sameDiscipline);
}

export type NeededPlayers = { men: number; women: number; players: number };

export function neededPlayers(
  disciplines: Discipline[],
  maxMatchesPerPlayer: number | null,
  forbidden: [Discipline, Discipline][],
): NeededPlayers {
  const of = (pick: (p: Places) => number) =>
    neededFor(
      disciplines.map((d) => pick(PLACES[d])),
      disciplines,
      maxMatchesPerPlayer,
      forbidden,
    );
  return {
    men: of((p) => p.men),
    women: of((p) => p.women),
    players: of((p) => p.men + p.women + p.any),
  };
}

export type TeamRulesContext = {
  disciplines: Discipline[];
  playMode: PlayMode;
  relayStep: number | null;
  pointsToWin: number;
};

const count = (min: number) =>
  z
    .number(key('rules.errors.numberExpected'))
    .int(key('rules.errors.integerExpected'))
    .min(min, key('teams.rules.errors.sizeRange'))
    .max(MAX_TEAM_SIZE, key('teams.rules.errors.sizeRange'));

const optionalCount = z.union([z.number(), z.nan()]);
const discipline = z.enum(DISCIPLINES);
const tiePoint = z
  .number(key('rules.errors.numberExpected'))
  .int(key('rules.errors.integerExpected'))
  .min(0, key('teams.rules.errors.tiePointRange'))
  .max(10, key('teams.rules.errors.tiePointRange'));

const baseSchema = z.object({
  genderMode: z.enum(GENDER_MODES),
  minWomen: count(0),
  maxWomen: count(0),
  minMen: count(0),
  maxMen: count(0),
  minPlayers: count(1),
  maxPlayers: count(1),
  rosterRule: z.enum(ROSTER_RULES),
  slots: z.array(z.object({ discipline })),
  matchOrder: z.enum(MATCH_ORDERS),
  simultaneousMatches: z.boolean(),
  maxCourtsPerTie: optionalCount,
  lineupDeadlineMinutes: z
    .number(key('rules.errors.numberExpected'))
    .int(key('rules.errors.integerExpected'))
    .min(0, key('teams.rules.errors.deadlineRange'))
    .max(10080, key('teams.rules.errors.deadlineRange')),
  maxMatchesPerPlayer: optionalCount,
  strengthOrder: z.boolean(),
  forbiddenCombinations: z.array(z.object({ first: discipline, second: discipline })),
  tiePoints: z.object({ win: tiePoint, draw: tiePoint, loss: tiePoint, forfeit: tiePoint }),
  tieBreaks: z.array(z.object({ criterion: z.enum(TIE_BREAKS), enabled: z.boolean() })),
});

export type TeamRulesValues = z.infer<typeof baseSchema>;

const orNull = (value: number) => (Number.isInteger(value) ? value : null);

export function teamRulesSchema(context: TeamRulesContext) {
  return baseSchema.superRefine((data, ctx) => {
    const issue = (path: (string | number)[], message: TranslationKey) =>
      ctx.addIssue({ code: 'custom', path, message });
    const disciplines = data.slots.map((s) => s.discipline);

    if (data.genderMode === 'MIXED') {
      if (data.minWomen > data.maxWomen) issue(['maxWomen'], key('teams.rules.errors.minAboveMax'));
      if (data.minMen > data.maxMen) issue(['maxMen'], key('teams.rules.errors.minAboveMax'));
    } else if (data.minPlayers > data.maxPlayers) {
      issue(['maxPlayers'], key('teams.rules.errors.minAboveMax'));
    }

    if (disciplines.length === 0) issue(['slots'], key('teams.rules.errors.slotsRequired'));
    if (disciplines.length > MAX_TIE_SLOTS)
      issue(['slots'], key('teams.rules.errors.tooManySlots'));
    disciplines.forEach((d, index) => {
      if (!context.disciplines.includes(d)) {
        issue(['slots', index, 'discipline'], key('teams.rules.errors.slotNotOffered'));
      }
    });
    if (data.genderMode === 'SINGLE') {
      const men = disciplines.some((d) => MEN_DISCIPLINES.includes(d));
      const women = disciplines.some((d) => WOMEN_DISCIPLINES.includes(d));
      if (disciplines.includes('XD') || (men && women)) {
        issue(['slots'], key('teams.rules.errors.singleGenderSlots'));
      }
    }

    if (Number.isNaN(data.maxMatchesPerPlayer) === false) {
      const n = data.maxMatchesPerPlayer;
      if (!Number.isInteger(n) || n < 1 || n > MAX_TIE_SLOTS) {
        issue(['maxMatchesPerPlayer'], key('teams.rules.errors.matchesPerPlayerRange'));
      }
    }
    if (Number.isNaN(data.maxCourtsPerTie) === false) {
      const n = data.maxCourtsPerTie;
      if (!Number.isInteger(n) || n < 1 || n > MAX_TIE_SLOTS) {
        issue(['maxCourtsPerTie'], key('teams.rules.errors.courtsRange'));
      }
    }

    const seen = new Set<string>();
    data.forbiddenCombinations.forEach(({ first, second }, index) => {
      const path = ['forbiddenCombinations', index, 'second'];
      if (!disciplines.includes(first) || !disciplines.includes(second)) {
        issue(path, key('teams.rules.errors.combinationNotInTie'));
        return;
      }
      if (first === second && disciplines.filter((d) => d === first).length < 2) {
        issue(path, key('teams.rules.errors.combinationOnce'));
        return;
      }
      const id = [first, second].sort().join('+');
      if (seen.has(id)) issue(path, key('rules.errors.combinationDuplicate'));
      seen.add(id);
    });

    if (context.playMode === 'RELAY' && context.relayStep) {
      if (!relayFits(disciplines.length, context.relayStep, context.pointsToWin)) {
        issue(['slots'], key('teams.rules.errors.relayTooManySlots'));
      }
    }

    if (disciplines.length > 0) {
      const needed = neededPlayers(
        disciplines,
        orNull(data.maxMatchesPerPlayer),
        data.forbiddenCombinations.map(({ first, second }) => [first, second]),
      );
      if (data.genderMode === 'MIXED') {
        if (data.maxWomen < needed.women) issue(['maxWomen'], key('teams.rules.errors.cannotFill'));
        if (data.maxMen < needed.men) issue(['maxMen'], key('teams.rules.errors.cannotFill'));
      } else if (data.maxPlayers < needed.players) {
        issue(['maxPlayers'], key('teams.rules.errors.cannotFill'));
      }
    }
  });
}

export const DEFAULT_TEAM_RULES: TeamRulesValues = {
  genderMode: 'MIXED',
  minWomen: 3,
  maxWomen: 6,
  minMen: 3,
  maxMen: 6,
  minPlayers: 3,
  maxPlayers: 6,
  rosterRule: 'TEAM_CLUB',
  slots: (['MS', 'WS', 'MD', 'WD', 'XD'] as const).map((discipline) => ({ discipline })),
  matchOrder: 'FIXED',
  simultaneousMatches: true,
  maxCourtsPerTie: Number.NaN,
  lineupDeadlineMinutes: 30,
  maxMatchesPerPlayer: 2,
  strengthOrder: true,
  forbiddenCombinations: [],
  tiePoints: { win: 3, draw: 2, loss: 1, forfeit: 0 },
  tieBreaks: TIE_BREAKS.map((criterion) => ({ criterion, enabled: true })),
};

export function toTeamRulesRequest(values: TeamRulesValues, playMode: PlayMode): TeamRulesRequest {
  const mixed = values.genderMode === 'MIXED';
  const relay = playMode === 'RELAY';
  return {
    minPlayers: mixed ? values.minWomen + values.minMen : values.minPlayers,
    maxPlayers: mixed ? values.maxWomen + values.maxMen : values.maxPlayers,
    minWomen: mixed ? values.minWomen : 0,
    minMen: mixed ? values.minMen : 0,
    maxWomen: mixed ? values.maxWomen : null,
    maxMen: mixed ? values.maxMen : null,
    slots: values.slots.map((s) => s.discipline),
    maxMatchesPerPlayer: orNull(values.maxMatchesPerPlayer),
    strengthOrder: values.strengthOrder,
    lineupDeadlineMinutes: values.lineupDeadlineMinutes,
    rosterRule: values.rosterRule,
    disciplineGenders: true,
    forbiddenCombinations: values.forbiddenCombinations.map(
      ({ first, second }): [Discipline, Discipline] => [first, second],
    ),
    matchOrder: relay ? 'FIXED' : values.matchOrder,
    simultaneousMatches: relay ? false : values.simultaneousMatches,
    maxCourtsPerTie: relay || !values.simultaneousMatches ? null : orNull(values.maxCourtsPerTie),
    tiePoints: values.tiePoints,
    tieBreaks: values.tieBreaks.filter((b) => b.enabled).map((b) => b.criterion),
  };
}

export const isMixed = (rules: Pick<TeamRules, 'minWomen' | 'minMen' | 'maxWomen' | 'maxMen'>) =>
  rules.minWomen > 0 || rules.minMen > 0 || rules.maxWomen !== null || rules.maxMen !== null;

export function toTeamRulesValues(rules: TeamRules | null): TeamRulesValues {
  if (!rules) return DEFAULT_TEAM_RULES;
  const mixed = isMixed(rules);
  return {
    genderMode: mixed ? 'MIXED' : 'SINGLE',
    minWomen: mixed ? rules.minWomen : DEFAULT_TEAM_RULES.minWomen,
    maxWomen: mixed ? (rules.maxWomen ?? rules.maxPlayers) : DEFAULT_TEAM_RULES.maxWomen,
    minMen: mixed ? rules.minMen : DEFAULT_TEAM_RULES.minMen,
    maxMen: mixed ? (rules.maxMen ?? rules.maxPlayers) : DEFAULT_TEAM_RULES.maxMen,
    minPlayers: mixed ? DEFAULT_TEAM_RULES.minPlayers : rules.minPlayers,
    maxPlayers: mixed ? DEFAULT_TEAM_RULES.maxPlayers : rules.maxPlayers,
    rosterRule: rules.rosterRule,
    slots: rules.slots.map((s) => ({ discipline: s.discipline })),
    matchOrder: rules.matchOrder,
    simultaneousMatches: rules.simultaneousMatches,
    maxCourtsPerTie: rules.maxCourtsPerTie ?? Number.NaN,
    lineupDeadlineMinutes: rules.lineupDeadlineMinutes,
    maxMatchesPerPlayer: rules.maxMatchesPerPlayer ?? Number.NaN,
    strengthOrder: rules.strengthOrder,
    forbiddenCombinations: rules.forbiddenCombinations.map(([first, second]) => ({
      first,
      second,
    })),
    tiePoints: rules.tiePoints,
    tieBreaks: [
      ...rules.tieBreaks.map((criterion) => ({ criterion, enabled: true })),
      ...TIE_BREAKS.filter((c) => !rules.tieBreaks.includes(c)).map((criterion) => ({
        criterion,
        enabled: false,
      })),
    ],
  };
}

export function teamRulesFromRequest(
  tournamentId: string,
  request: TeamRulesRequest,
  locked: boolean,
): TeamRules {
  const labels = slotLabels(request.slots);
  return {
    ...request,
    tournamentId,
    slots: request.slots.map((discipline, i) => ({ slot: i + 1, discipline, label: labels[i] })),
    locked,
  };
}
