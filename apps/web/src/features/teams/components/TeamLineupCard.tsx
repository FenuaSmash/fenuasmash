import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Team, TeamRules, Tie } from '@/api/models';
import { Button } from '@/components/ui/Button';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { inputClass, secondaryButtonClass } from '@/components/ui/styles';
import { ApiError } from '@/lib/api-client';
import { formatDayTime, isoToTahitiInput, tahitiInputToIso } from '@/lib/dates';
import { useErrorMessage } from '@/lib/use-error-message';
import { lineupMissing, reopenDefault } from '../lineup';
import { useLineup, useRejectLineup, useReopenLineup, useValidateLineup } from '../lineups-api';
import { IssueText, LineupForm } from './LineupForm';
import { LineupStatusBadge } from './LineupStatusBadge';
import { LineupView } from './LineupView';

export function TeamLineupCard({
  tie,
  team,
  rules,
  now,
}: {
  tie: Tie;
  team: Team;
  rules: TeamRules;
  now: number;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const lineup = useLineup(tie.id, team.id);
  const validate = useValidateLineup(tie.id, team.id);
  const reject = useRejectLineup(tie.id, team.id);
  const reopen = useReopenLineup(tie.id, team.id);
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [until, setUntil] = useState(() => isoToTahitiInput(reopenDefault(tie, now)));
  const published = Boolean(tie.lineupsPublishedAt);
  const current = lineup.data ?? null;
  const status = current?.status ?? null;
  const error = validate.error ?? reject.error ?? reopen.error;
  const issues = error instanceof ApiError ? error.issues : [];
  const roster = team.players ?? [];

  return (
    <section className="space-y-3 rounded-lg bg-white p-4 shadow-sm" aria-label={team.name}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-base font-semibold">{team.name}</h3>
        <LineupStatusBadge status={status} missing={lineupMissing(tie, status, now)} />
      </header>
      <p className="text-sable-600 text-xs">
        {current?.updatedBy && t(`teams.lineup.updatedBy.${current.updatedBy}`)}
        {current?.submittedAt &&
          ` · ${t('teams.lineup.submittedAt', { time: formatDayTime(current.submittedAt) })}`}
        {current?.reopenedUntil &&
          ` · ${t('teams.lineup.reopenedUntil', { time: formatDayTime(current.reopenedUntil) })}`}
      </p>
      {status === 'REJECTED' && current?.rejectionReason && (
        <p className="text-hibiscus-800 text-sm">
          {t('teams.lineup.rejectedFor', { reason: current.rejectionReason })}
        </p>
      )}

      {lineup.isPending && <p className="text-sable-600 text-sm">{t('common.loading')}</p>}
      {lineup.isError && <ErrorMessage>{errorMessage(lineup.error)}</ErrorMessage>}

      {!lineup.isPending &&
        (editing ? (
          <LineupForm
            tieId={tie.id}
            teamId={team.id}
            rules={rules}
            roster={roster}
            lineup={current}
            teamIssues={team.issues}
            organizer
            onDone={() => setEditing(false)}
          />
        ) : (
          <LineupView slots={rules.slots} lineup={current} />
        ))}

      {error && (
        <ErrorMessage>
          {errorMessage(error)}
          {issues.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {issues.map((issue, i) => (
                <li key={i}>
                  <IssueText issue={issue} roster={roster} />
                </li>
              ))}
            </ul>
          )}
        </ErrorMessage>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className={secondaryButtonClass}
        >
          {editing
            ? t('common.cancel')
            : current
              ? t('teams.lineup.edit')
              : t('teams.lineup.enter')}
        </button>
        {status === 'SUBMITTED' && !editing && (
          <Button type="button" disabled={validate.isPending} onClick={() => validate.mutate()}>
            {t('teams.lineup.validate')}
          </Button>
        )}
        {!published && !editing && (status === 'SUBMITTED' || status === 'VALIDATED') && (
          <button
            type="button"
            onClick={() => setRejecting((v) => !v)}
            className={`${secondaryButtonClass} text-hibiscus-800`}
          >
            {t('teams.lineup.reject')}
          </button>
        )}
      </div>

      {rejecting && !editing && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            reject.mutate(reason, {
              onSuccess: () => {
                setRejecting(false);
                setReason('');
              },
            });
          }}
        >
          <label className="block min-w-60 flex-1">
            <span className="text-sable-800 text-sm font-medium">{t('teams.lineup.reason')}</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              className={inputClass}
            />
          </label>
          <Button type="submit" disabled={reject.isPending || reason.trim() === ''}>
            {t('teams.lineup.sendRejection')}
          </Button>
        </form>
      )}

      {!published && !editing && (
        <form
          className="border-sable-100 flex flex-wrap items-end gap-2 border-t pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            reopen.mutate(tahitiInputToIso(until));
          }}
        >
          <label className="block">
            <span className="text-sable-800 text-sm font-medium">
              {t('teams.lineup.reopenUntil')}
            </span>
            <input
              type="datetime-local"
              value={until}
              onChange={(e) => setUntil(e.target.value)}
              max={tie.startsAt ? isoToTahitiInput(tie.startsAt) : undefined}
              className={inputClass}
            />
          </label>
          <button type="submit" disabled={reopen.isPending} className={secondaryButtonClass}>
            {t('teams.lineup.reopen')}
          </button>
          {current?.reopenedUntil && (
            <button
              type="button"
              disabled={reopen.isPending}
              onClick={() => reopen.mutate(null)}
              className="text-sm text-red-700 hover:underline"
            >
              {t('teams.lineup.closeAgain')}
            </button>
          )}
        </form>
      )}
    </section>
  );
}
