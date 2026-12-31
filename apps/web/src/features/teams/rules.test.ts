import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TEAM_RULES,
  neededPlayers,
  relayFits,
  relayTargets,
  slotLabels,
  teamRulesFromRequest,
  teamRulesSchema,
  toTeamRulesRequest,
  toTeamRulesValues,
  type TeamRulesContext,
  type TeamRulesValues,
} from './rules';

const context: TeamRulesContext = {
  disciplines: ['MS', 'WS', 'MD', 'WD', 'XD'],
  playMode: 'SETS',
  relayStep: null,
  pointsToWin: 21,
};

const messages = (values: TeamRulesValues, ctx = context) => {
  const result = teamRulesSchema(ctx).safeParse(values);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}:${i.message}`);
};

const withSlots = (...disciplines: TeamRulesValues['slots'][number]['discipline'][]) =>
  disciplines.map((discipline) => ({ discipline }));

describe('slotLabels', () => {
  it('numbers a discipline only when it appears several times', () => {
    expect(slotLabels(['MS', 'MS', 'WS', 'XD', 'XD'])).toEqual(['MS1', 'MS2', 'WS', 'XD1', 'XD2']);
  });
});

describe('relay targets', () => {
  it('goes up by the step, the last match to the final target', () => {
    expect(relayTargets(5, 7, 35)).toEqual([7, 14, 21, 28, 35]);
    expect(relayTargets(3, 7, 30)).toEqual([7, 14, 30]);
  });

  it('needs every step below the final target', () => {
    expect(relayFits(5, 7, 35)).toBe(true);
    expect(relayFits(6, 7, 35)).toBe(false);
    expect(relayFits(0, 7, 35)).toBe(false);
  });
});

describe('neededPlayers', () => {
  it('counts the players a tie needs with the matches per player limit', () => {
    expect(neededPlayers(['MS', 'WS', 'MD', 'WD', 'XD'], 2, [])).toEqual({
      men: 2,
      women: 2,
      players: 4,
    });
  });

  it('adds the players of a discipline that cannot be played twice', () => {
    expect(neededPlayers(['MS', 'MS', 'XD', 'XD'], 2, [['MS', 'MS']]).men).toBe(2);
    expect(neededPlayers(['MD', 'MD'], 2, [['MD', 'MD']]).men).toBe(4);
  });

  it('needs at least the players of one match without a limit', () => {
    expect(neededPlayers(['MD', 'MS'], null, []).men).toBe(2);
  });
});

describe('teamRulesSchema', () => {
  it('accepts the defaults', () => {
    expect(messages(DEFAULT_TEAM_RULES)).toEqual([]);
  });

  it('rejects a minimum above the maximum', () => {
    expect(messages({ ...DEFAULT_TEAM_RULES, minMen: 7 })).toContain(
      'maxMen:teams.rules.errors.minAboveMax',
    );
  });

  it('rejects a team too small to play a tie', () => {
    const values = {
      ...DEFAULT_TEAM_RULES,
      slots: withSlots('MD', 'MD'),
      forbiddenCombinations: [{ first: 'MD' as const, second: 'MD' as const }],
      maxMen: 3,
    };
    expect(messages(values)).toContain('maxMen:teams.rules.errors.cannotFill');
  });

  it('keeps a single-gender tournament to one gender', () => {
    const values = {
      ...DEFAULT_TEAM_RULES,
      genderMode: 'SINGLE' as const,
      slots: withSlots('MS', 'WS'),
    };
    expect(messages(values)).toContain('slots:teams.rules.errors.singleGenderSlots');
  });

  it('only forbids the same discipline twice when it is played twice', () => {
    const values = {
      ...DEFAULT_TEAM_RULES,
      forbiddenCombinations: [{ first: 'MS' as const, second: 'MS' as const }],
    };
    expect(messages(values)).toContain(
      'forbiddenCombinations.0.second:teams.rules.errors.combinationOnce',
    );
    expect(messages({ ...values, slots: withSlots('MS', 'MS', 'WS', 'XD') })).toEqual([]);
  });

  it('rejects a discipline the tournament does not offer', () => {
    expect(messages({ ...DEFAULT_TEAM_RULES, slots: withSlots('OD') })).toContain(
      'slots.0.discipline:teams.rules.errors.slotNotOffered',
    );
  });

  it('rejects a relay with more steps than the final target allows', () => {
    const relay = { ...context, playMode: 'RELAY' as const, relayStep: 7, pointsToWin: 21 };
    expect(messages(DEFAULT_TEAM_RULES, relay)).toContain(
      'slots:teams.rules.errors.relayTooManySlots',
    );
    expect(messages(DEFAULT_TEAM_RULES, { ...relay, pointsToWin: 35 })).toEqual([]);
  });
});

describe('request and values', () => {
  it('adds up the sizes of a mixed team and keeps the tie-breaks in order', () => {
    const request = toTeamRulesRequest(
      {
        ...DEFAULT_TEAM_RULES,
        tieBreaks: [
          { criterion: 'POINTS_DIFFERENCE', enabled: true },
          { criterion: 'HEAD_TO_HEAD', enabled: true },
          { criterion: 'MATCHES_DIFFERENCE', enabled: false },
          { criterion: 'GAMES_DIFFERENCE', enabled: false },
        ],
      },
      'SETS',
    );
    expect(request).toMatchObject({
      minPlayers: 6,
      maxPlayers: 12,
      maxWomen: 6,
      maxMen: 6,
      maxCourtsPerTie: null,
      tieBreaks: ['POINTS_DIFFERENCE', 'HEAD_TO_HEAD'],
    });
  });

  it('plays a relay one match at a time, in the order of the composition', () => {
    const request = toTeamRulesRequest(
      { ...DEFAULT_TEAM_RULES, matchOrder: 'REST', maxCourtsPerTie: 2 },
      'RELAY',
    );
    expect(request).toMatchObject({
      matchOrder: 'FIXED',
      simultaneousMatches: false,
      maxCourtsPerTie: null,
    });
  });

  it('reads back what it saved', () => {
    const values: TeamRulesValues = {
      ...DEFAULT_TEAM_RULES,
      genderMode: 'SINGLE',
      minPlayers: 4,
      maxPlayers: 8,
      slots: withSlots('MS', 'MS', 'MD'),
      maxCourtsPerTie: 2,
      tieBreaks: [
        { criterion: 'GAMES_DIFFERENCE', enabled: true },
        { criterion: 'HEAD_TO_HEAD', enabled: false },
        { criterion: 'MATCHES_DIFFERENCE', enabled: false },
        { criterion: 'POINTS_DIFFERENCE', enabled: false },
      ],
    };
    const rules = teamRulesFromRequest('t', toTeamRulesRequest(values, 'SETS'), false);
    expect(rules.slots.map((s) => s.label)).toEqual(['MS1', 'MS2', 'MD']);
    expect(toTeamRulesValues(rules)).toEqual(values);
  });
});
