import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { Club, Team, TeamRequest } from '@/api/models';
import { Button } from '@/components/ui/Button';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Field } from '@/components/ui/Field';
import { inputClass } from '@/components/ui/styles';
import { useErrorMessage } from '@/lib/use-error-message';
import {
  suggestTeamName,
  teamSchema,
  toTeamRequest,
  toTeamValues,
  type TeamValues,
} from '../team-form';

export function TeamDetailsForm({
  team,
  teams,
  clubs,
  strengthLocked,
  submitLabel,
  pending,
  error,
  onSubmit,
}: {
  team?: Team;
  teams: Team[];
  clubs: Club[];
  strengthLocked: boolean;
  submitLabel: string;
  pending: boolean;
  error: Error | null;
  onSubmit: (input: TeamRequest) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    reset,
    formState: { errors, isDirty },
  } = useForm<TeamValues>({
    resolver: zodResolver(teamSchema),
    defaultValues: toTeamValues(team),
  });

  const clubField = register('clubId', {
    onChange: (e: { target: { value: string } }) => {
      const club = clubs.find((c) => c.id === e.target.value);
      if (club && !getValues('name').trim()) {
        setValue('name', suggestTeamName(club.name, teams), { shouldDirty: true });
      }
    },
  });

  const submit = handleSubmit(async (values) => {
    const saved = await onSubmit(toTeamRequest(values));
    reset(team ? toTeamValues(saved as Team) : toTeamValues());
  });

  return (
    <form onSubmit={(e) => void submit(e).catch(() => undefined)} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('teams.fields.club')} error={errors.clubId?.message}>
          <select {...clubField} className={inputClass}>
            <option value="">{t('teams.noClub')}</option>
            {clubs.map((club) => (
              <option key={club.id} value={club.id}>
                {club.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('teams.fields.name')} error={errors.name?.message}>
          <input {...register('name')} className={inputClass} autoComplete="off" />
        </Field>
        {team && (
          <Field
            label={t('teams.fields.strengthOverride')}
            error={errors.strengthOverride?.message}
            hint={
              strengthLocked
                ? t('teams.strengthLocked')
                : t('teams.strengthOverrideHint', {
                    strength: team.strength === null ? '—' : team.strength,
                  })
            }
          >
            <input
              {...register('strengthOverride')}
              inputMode="decimal"
              readOnly={strengthLocked}
              className={`${inputClass} read-only:bg-sable-100`}
            />
          </Field>
        )}
      </div>
      {error instanceof Error && <ErrorMessage>{errorMessage(error)}</ErrorMessage>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending || (team !== undefined && !isDirty)}>
          {submitLabel}
        </Button>
        {team && !strengthLocked && team.strengthOverride !== null && (
          <button
            type="button"
            onClick={() => setValue('strengthOverride', '', { shouldDirty: true })}
            className="text-lagon-700 text-sm font-medium hover:underline"
          >
            {t('teams.useComputedStrength')}
          </button>
        )}
      </div>
    </form>
  );
}
