import { z } from 'zod';
import type {
  CompetitionType,
  Discipline,
  DrawFormat,
  PlayMode,
  ScoringRules,
  Tournament,
} from '@/api/models';
import { DISCIPLINES } from '@/features/events/constants';
import { key, type TranslationKey } from '@/i18n';

export const DRAW_FORMATS = [
  'SINGLE_ELIMINATION',
  'POOLS_THEN_ELIMINATION',
  'SINGLE_POOL',
] as const satisfies readonly DrawFormat[];

export const COMPETITION_TYPES = [
  'INDIVIDUAL',
  'TEAM',
] as const satisfies readonly CompetitionType[];
export const PLAY_MODES = ['SETS', 'RELAY'] as const satisfies readonly PlayMode[];
export const DEFAULT_RELAY_STEP = 7;

const intBetween = (min: number, max: number, rangeKey: TranslationKey) =>
  z
    .number(key('rules.errors.numberExpected'))
    .int(key('rules.errors.integerExpected'))
    .min(min, rangeKey)
    .max(max, rangeKey);

const discipline = z.enum(DISCIPLINES);

export const rulesSchema = z
  .object({
    competitionType: z.enum(COMPETITION_TYPES),
    playMode: z.enum(PLAY_MODES),
    relayStep: z.union([z.number(), z.nan()]),
    drawFormat: z.enum(DRAW_FORMATS),
    scoring: z.object({
      gamesToWin: intBetween(1, 3, key('rules.errors.gamesToWinRange')),
      pointsToWin: intBetween(1, 50, key('rules.errors.pointsRange')),
      twoPointLead: z.boolean(),
      pointCap: z.union([z.number(), z.nan()]),
    }),
    disciplines: z.array(discipline).min(1, key('rules.errors.disciplinesRequired')),
    forbiddenCombinations: z.array(z.object({ first: discipline, second: discipline })),
  })
  .superRefine((data, ctx) => {
    const { twoPointLead, pointCap, pointsToWin } = data.scoring;
    if (twoPointLead && (!Number.isInteger(pointCap) || pointCap < pointsToWin || pointCap > 50)) {
      ctx.addIssue({
        code: 'custom',
        path: ['scoring', 'pointCap'],
        message:
          data.competitionType === 'TEAM' && data.playMode === 'RELAY'
            ? key('rules.errors.relayPointCapRange')
            : key('rules.errors.pointCapRange'),
      });
    }

    if (data.competitionType === 'TEAM' && data.playMode === 'RELAY') {
      const step = data.relayStep;
      if (!Number.isInteger(step) || step < 1 || step >= pointsToWin) {
        ctx.addIssue({
          code: 'custom',
          path: ['relayStep'],
          message: key('rules.errors.relayStepRange'),
        });
      }
    }

    const seen = new Set<string>();
    data.forbiddenCombinations.forEach(({ first, second }, index) => {
      const path = ['forbiddenCombinations', index, 'second'];
      if (first === second) {
        ctx.addIssue({ code: 'custom', path, message: key('rules.errors.combinationSame') });
        return;
      }
      if (!data.disciplines.includes(first) || !data.disciplines.includes(second)) {
        ctx.addIssue({ code: 'custom', path, message: key('rules.errors.combinationNotOffered') });
        return;
      }
      const id = [first, second].sort().join('+');
      if (seen.has(id)) {
        ctx.addIssue({ code: 'custom', path, message: key('rules.errors.combinationDuplicate') });
      }
      seen.add(id);
    });
  });

export type RulesValues = z.infer<typeof rulesSchema>;

export const rulesFormSchema = z.object({ rules: rulesSchema });

export const DEFAULT_RULES: RulesValues = {
  competitionType: 'INDIVIDUAL',
  playMode: 'SETS',
  relayStep: DEFAULT_RELAY_STEP,
  drawFormat: 'POOLS_THEN_ELIMINATION',
  scoring: { gamesToWin: 2, pointsToWin: 21, twoPointLead: true, pointCap: 30 },
  disciplines: ['MS', 'WS', 'MD', 'WD', 'XD'],
  forbiddenCombinations: [],
};

export type RulesInput = {
  competitionType: CompetitionType;
  playMode: PlayMode;
  relayStep: number | null;
  drawFormat: DrawFormat;
  scoring: ScoringRules;
  disciplines: Discipline[];
  forbiddenCombinations: [Discipline, Discipline][];
};

export function toRulesInput(values: RulesValues): RulesInput {
  const { twoPointLead, pointCap } = values.scoring;
  const team = values.competitionType === 'TEAM';
  const relay = team && values.playMode === 'RELAY';
  return {
    competitionType: values.competitionType,
    playMode: relay ? 'RELAY' : 'SETS',
    relayStep: relay ? values.relayStep : null,
    drawFormat: values.drawFormat,
    scoring: {
      ...values.scoring,
      gamesToWin: relay ? 1 : values.scoring.gamesToWin,
      pointCap: twoPointLead ? pointCap : null,
    },
    disciplines: DISCIPLINES.filter((d) => values.disciplines.includes(d)),
    forbiddenCombinations: (team ? [] : values.forbiddenCombinations).map(
      ({ first, second }): [Discipline, Discipline] => [first, second],
    ),
  };
}

export function toRulesValues(tournament: Tournament): RulesValues {
  return {
    competitionType: tournament.competitionType ?? DEFAULT_RULES.competitionType,
    playMode: tournament.playMode ?? DEFAULT_RULES.playMode,
    relayStep: tournament.relayStep ?? DEFAULT_RELAY_STEP,
    drawFormat: tournament.drawFormat ?? DEFAULT_RULES.drawFormat,
    scoring: tournament.scoring
      ? { ...tournament.scoring, pointCap: tournament.scoring.pointCap ?? Number.NaN }
      : DEFAULT_RULES.scoring,
    disciplines: tournament.disciplines?.length
      ? tournament.disciplines
      : DEFAULT_RULES.disciplines,
    forbiddenCombinations: (tournament.forbiddenCombinations ?? []).map(([first, second]) => ({
      first,
      second,
    })),
  };
}
