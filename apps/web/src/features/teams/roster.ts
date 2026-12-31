import type { Gender, PlayerRankings, TeamIssueCode, TeamRules } from '@/api/models';

export type RosterPlayer = {
  id: string;
  gender: Gender;
  birthDate: string;
  clubId: string | null;
  rankings: PlayerRankings;
};

type SizeRules = Pick<
  TeamRules,
  'minPlayers' | 'maxPlayers' | 'minWomen' | 'minMen' | 'maxWomen' | 'maxMen' | 'rosterRule'
>;

const average = (values: number[]) =>
  values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;

export function playerStrength(rankings: PlayerRankings): number | null {
  const points = [rankings.singles, rankings.doubles, rankings.mixed]
    .map((r) => r.points)
    .filter((p): p is number => p !== null);
  return average(points);
}

export function teamStrength(players: Pick<RosterPlayer, 'rankings'>[]): number | null {
  const strength = average(
    players.map((p) => playerStrength(p.rankings)).filter((s): s is number => s !== null),
  );
  return strength === null ? null : Math.round(strength);
}

export const effectiveStrength = (team: {
  strength: number | null;
  strengthOverride: number | null;
}) => team.strengthOverride ?? team.strength;

export const byStrength = <
  T extends { name: string; strength: number | null; strengthOverride: number | null },
>(
  a: T,
  b: T,
) => {
  const sa = effectiveStrength(a);
  const sb = effectiveStrength(b);
  if (sa !== sb) return sa === null ? 1 : sb === null ? -1 : sb - sa;
  return a.name.localeCompare(b.name);
};

export const byPlayerStrength = <
  T extends { firstName: string; lastName: string; rankings: PlayerRankings },
>(
  a: T,
  b: T,
) => {
  const sa = playerStrength(a.rankings);
  const sb = playerStrength(b.rankings);
  if (sa !== sb) return sa === null ? 1 : sb === null ? -1 : sb - sa;
  return `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`);
};

export const countGenders = (players: Pick<RosterPlayer, 'gender'>[]) => ({
  women: players.filter((p) => p.gender === 'FEMALE').length,
  men: players.filter((p) => p.gender === 'MALE').length,
});

export function teamIssues(
  rules: SizeRules,
  players: Pick<RosterPlayer, 'gender' | 'clubId'>[],
  teamClubId: string | null,
): TeamIssueCode[] {
  const { women, men } = countGenders(players);
  const issues: TeamIssueCode[] = [];
  if (players.length < rules.minPlayers || players.length > rules.maxPlayers) {
    issues.push('TEAM_SIZE');
  }
  if (women < rules.minWomen) issues.push('NOT_ENOUGH_WOMEN');
  if (men < rules.minMen) issues.push('NOT_ENOUGH_MEN');
  if (rules.maxWomen !== null && women > rules.maxWomen) issues.push('TOO_MANY_WOMEN');
  if (rules.maxMen !== null && men > rules.maxMen) issues.push('TOO_MANY_MEN');
  if (
    rules.rosterRule === 'TEAM_CLUB' &&
    teamClubId !== null &&
    players.some((p) => p.clubId !== teamClubId)
  ) {
    issues.push('PLAYER_NOT_IN_TEAM_CLUB');
  }
  return issues;
}

export type AddPlayerProblem =
  | 'PLAYER_IN_TEAM'
  | 'PLAYER_IN_ANOTHER_TEAM'
  | 'PLAYER_NOT_ELIGIBLE'
  | 'PLAYER_NOT_IN_TEAM_CLUB'
  | 'TEAM_FULL'
  | 'TOO_MANY_WOMEN'
  | 'TOO_MANY_MEN';

export function addPlayerProblem({
  rules,
  roster,
  teamClubId,
  player,
  otherTeamOf,
  birthYears,
}: {
  rules: SizeRules;
  roster: Pick<RosterPlayer, 'id' | 'gender'>[];
  teamClubId: string | null;
  player: Pick<RosterPlayer, 'id' | 'gender' | 'clubId' | 'birthDate'>;
  otherTeamOf: (playerId: string) => string | null;
  birthYears: { min: number | null; max: number | null };
}): AddPlayerProblem | null {
  if (roster.some((p) => p.id === player.id)) return 'PLAYER_IN_TEAM';
  if (otherTeamOf(player.id) !== null) return 'PLAYER_IN_ANOTHER_TEAM';
  const year = Number(player.birthDate.slice(0, 4));
  if (
    (birthYears.min !== null && year < birthYears.min) ||
    (birthYears.max !== null && year > birthYears.max)
  ) {
    return 'PLAYER_NOT_ELIGIBLE';
  }
  if (rules.rosterRule === 'TEAM_CLUB' && teamClubId !== null && player.clubId !== teamClubId) {
    return 'PLAYER_NOT_IN_TEAM_CLUB';
  }
  if (roster.length >= rules.maxPlayers) return 'TEAM_FULL';
  const { women, men } = countGenders(roster);
  if (player.gender === 'FEMALE' && rules.maxWomen !== null && women >= rules.maxWomen) {
    return 'TOO_MANY_WOMEN';
  }
  if (player.gender === 'MALE' && rules.maxMen !== null && men >= rules.maxMen) {
    return 'TOO_MANY_MEN';
  }
  return null;
}
