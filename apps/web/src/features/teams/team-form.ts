import { z } from 'zod';
import type { CaptainRequest, Team, TeamRequest } from '@/api/models';
import { key } from '@/i18n/keys';

export const teamSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, key('teams.errors.nameRequired'))
    .max(100, key('teams.errors.nameTooLong')),
  clubId: z.string(),
  strengthOverride: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || (/^\d+(\.\d+)?$/.test(value) && Number(value) >= 0),
      key('teams.errors.strengthInvalid'),
    ),
});

export type TeamValues = z.infer<typeof teamSchema>;

export const toTeamValues = (team?: Team): TeamValues => ({
  name: team?.name ?? '',
  clubId: team?.clubId ?? '',
  strengthOverride: team?.strengthOverride == null ? '' : String(team.strengthOverride),
});

export const toTeamRequest = (values: TeamValues): TeamRequest => ({
  name: values.name.trim(),
  clubId: values.clubId || null,
  strengthOverride: values.strengthOverride === '' ? null : Number(values.strengthOverride),
});

export function suggestTeamName(clubName: string, teams: Pick<Team, 'name'>[]) {
  const used = new Set(teams.map((t) => t.name.toLowerCase()));
  let n = 1;
  while (used.has(`${clubName} ${n}`.toLowerCase())) n += 1;
  return `${clubName} ${n}`;
}

export const NOT_A_PLAYER = '';

export const captainSchema = z.object({
  playerId: z.string(),
  email: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || z.email().safeParse(value).success,
      key('teams.errors.emailInvalid'),
    ),
});

export type CaptainValues = z.infer<typeof captainSchema>;

export const toCaptainRequest = (values: CaptainValues): CaptainRequest => ({
  playerId: values.playerId || null,
  email: values.email.trim() || null,
});
