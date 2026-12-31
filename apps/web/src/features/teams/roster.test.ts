import { describe, expect, it } from 'vitest';
import type { PlayerRankings } from '@/api/models';
import {
  addPlayerProblem,
  byStrength,
  playerStrength,
  teamIssues,
  teamStrength,
  type RosterPlayer,
} from './roster';

const ranked = (
  singles: number | null,
  doubles: number | null,
  mixed: number | null,
): PlayerRankings => ({
  singles: { points: singles, position: null },
  doubles: { points: doubles, position: null },
  mixed: { points: mixed, position: null },
});

const rules = {
  minPlayers: 6,
  maxPlayers: 12,
  minWomen: 3,
  minMen: 3,
  maxWomen: 6,
  maxMen: 6,
  rosterRule: 'TEAM_CLUB' as const,
};

let next = 0;
const player = (gender: 'MALE' | 'FEMALE', fields: Partial<RosterPlayer> = {}): RosterPlayer => ({
  id: `p${++next}`,
  gender,
  birthDate: '1995-03-01',
  clubId: 'club',
  rankings: ranked(null, null, null),
  ...fields,
});

describe('strength', () => {
  it('averages the rankings a player has', () => {
    expect(playerStrength(ranked(900, 600, null))).toBe(750);
    expect(playerStrength(ranked(null, null, null))).toBeNull();
  });

  it('averages the ranked players of a team, unranked players left out', () => {
    const team = [
      player('MALE', { rankings: ranked(900, 600, 600) }),
      player('FEMALE', { rankings: ranked(null, 500, null) }),
      player('MALE'),
    ];
    expect(teamStrength(team)).toBe(600);
    expect(teamStrength([player('MALE')])).toBeNull();
  });

  it('sorts by the override first, then the computed strength, unknown last', () => {
    const teams = [
      { name: 'B', strength: 500, strengthOverride: null },
      { name: 'A', strength: null, strengthOverride: null },
      { name: 'C', strength: 200, strengthOverride: 900 },
    ];
    expect([...teams].sort(byStrength).map((t) => t.name)).toEqual(['C', 'B', 'A']);
  });
});

describe('teamIssues', () => {
  it('lists the conditions a team does not meet yet', () => {
    const team = [player('FEMALE'), player('MALE'), player('MALE'), player('MALE')];
    expect(teamIssues(rules, team, 'club')).toEqual(['TEAM_SIZE', 'NOT_ENOUGH_WOMEN']);
  });

  it('flags a player of another club under the club rule only', () => {
    const team = [player('FEMALE', { clubId: 'other' })];
    expect(teamIssues(rules, team, 'club')).toContain('PLAYER_NOT_IN_TEAM_CLUB');
    expect(teamIssues({ ...rules, rosterRule: 'ANY_CLUB' }, team, 'club')).not.toContain(
      'PLAYER_NOT_IN_TEAM_CLUB',
    );
  });
});

describe('addPlayerProblem', () => {
  const base = {
    rules,
    roster: [] as RosterPlayer[],
    teamClubId: 'club',
    otherTeamOf: () => null,
    birthYears: { min: null, max: null },
  };

  it('accepts a player of the club', () => {
    expect(addPlayerProblem({ ...base, player: player('FEMALE') })).toBeNull();
  });

  it('refuses a player already on a team', () => {
    const p = player('FEMALE');
    expect(addPlayerProblem({ ...base, roster: [p], player: p })).toBe('PLAYER_IN_TEAM');
    expect(addPlayerProblem({ ...base, player: p, otherTeamOf: () => 'Faa’a 1' })).toBe(
      'PLAYER_IN_ANOTHER_TEAM',
    );
  });

  it('checks the birth years of the event and the club rule', () => {
    expect(
      addPlayerProblem({ ...base, player: player('MALE'), birthYears: { min: 2000, max: null } }),
    ).toBe('PLAYER_NOT_ELIGIBLE');
    expect(addPlayerProblem({ ...base, player: player('MALE', { clubId: 'other' }) })).toBe(
      'PLAYER_NOT_IN_TEAM_CLUB',
    );
  });

  it('keeps each gender under its maximum', () => {
    const women = Array.from({ length: 6 }, () => player('FEMALE'));
    expect(addPlayerProblem({ ...base, roster: women, player: player('FEMALE') })).toBe(
      'TOO_MANY_WOMEN',
    );
    expect(addPlayerProblem({ ...base, roster: women, player: player('MALE') })).toBeNull();
  });

  it('keeps a single-gender team under its size', () => {
    const single = {
      ...rules,
      minWomen: 0,
      minMen: 0,
      maxWomen: null,
      maxMen: null,
      maxPlayers: 2,
    };
    const roster = [player('MALE'), player('MALE')];
    expect(addPlayerProblem({ ...base, rules: single, roster, player: player('MALE') })).toBe(
      'TEAM_FULL',
    );
  });
});
