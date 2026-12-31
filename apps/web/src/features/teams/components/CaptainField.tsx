import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { Team } from '@/api/models';
import { Button } from '@/components/ui/Button';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Field } from '@/components/ui/Field';
import { inputClass, secondaryButtonClass } from '@/components/ui/styles';
import { formatDateTime } from '@/lib/dates';
import { useErrorMessage } from '@/lib/use-error-message';
import { useInviteCaptain, useRemoveCaptain } from '../api';
import { captainSchema, NOT_A_PLAYER, toCaptainRequest, type CaptainValues } from '../team-form';

export function CaptainField({ team }: { team: Team }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const invite = useInviteCaptain(team.eventId, team.id);
  const remove = useRemoveCaptain(team.eventId, team.id);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const captain = team.captain;
  const players = team.players ?? [];
  const captainPlayer = players.find((p) => p.id === captain?.playerId);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CaptainValues>({
    resolver: zodResolver(captainSchema),
    defaultValues: { playerId: captain?.playerId ?? NOT_A_PLAYER, email: captain?.email ?? '' },
  });

  const submit = handleSubmit(async (values) => {
    const saved = await invite.mutateAsync(toCaptainRequest(values));
    setSentTo(saved && 'captain' in saved ? (saved.captain?.email ?? null) : null);
  });

  return (
    <section className="space-y-3">
      <div>
        <h3 className="font-display text-base font-semibold">{t('teams.captain.title')}</h3>
        <p className="text-sable-600 text-xs">{t('teams.captain.hint')}</p>
      </div>

      {captain && (
        <div className="bg-sable-50 flex flex-wrap items-center justify-between gap-3 rounded-md p-3 text-sm">
          <div>
            <p className="font-medium">
              {captainPlayer
                ? `${captainPlayer.firstName} ${captainPlayer.lastName}`
                : t('teams.captain.notAPlayer')}{' '}
              · {captain.email}
            </p>
            <p className="text-sable-600 text-xs">
              {t(`teams.captain.statuses.${captain.status}`)} ·{' '}
              {t('teams.captain.invitedAt', { date: formatDateTime(captain.invitedAt) })}
            </p>
          </div>
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() => {
              setSentTo(null);
              remove.mutate();
            }}
            className={`${secondaryButtonClass} text-red-700`}
          >
            {t('teams.captain.remove')}
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => void submit(e).catch(() => undefined)}
        className="space-y-3"
        noValidate
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('teams.captain.player')}>
            <select {...register('playerId')} className={inputClass}>
              <option value={NOT_A_PLAYER}>{t('teams.captain.notAPlayer')}</option>
              {players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.firstName} {p.lastName}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={t('teams.captain.email')}
            hint={t('teams.captain.emailHint')}
            error={errors.email?.message}
          >
            <input {...register('email')} type="email" autoComplete="off" className={inputClass} />
          </Field>
        </div>
        {invite.isError && <ErrorMessage>{errorMessage(invite.error)}</ErrorMessage>}
        {remove.isError && <ErrorMessage>{errorMessage(remove.error)}</ErrorMessage>}
        {sentTo && (
          <p className="bg-lagon-50 text-lagon-800 rounded-md p-3 text-sm" role="status">
            {t('teams.captain.sent', { email: sentTo })}
          </p>
        )}
        <Button type="submit" disabled={invite.isPending}>
          {captain ? t('teams.captain.resend') : t('teams.captain.send')}
        </Button>
      </form>
    </section>
  );
}
