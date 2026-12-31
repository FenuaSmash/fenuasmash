import { Link, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { LineupForm } from '@/features/teams/components/LineupForm';
import { LineupStatusBadge } from '@/features/teams/components/LineupStatusBadge';
import { LineupView } from '@/features/teams/components/LineupView';
import { useTeamRules } from '@/features/teams/api';
import { captainLock, lineupMissing, sideOf } from '@/features/teams/lineup';
import { useLineup, useMyTeams, useTie } from '@/features/teams/lineups-api';
import { formatDayTime } from '@/lib/dates';
import { useErrorMessage } from '@/lib/use-error-message';
import { useNow } from '@/lib/use-now';

export function CaptainLineupPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { tieId = '', teamId = '' } = useParams();
  const now = useNow(15_000);
  const tie = useTie(tieId);
  const teams = useMyTeams();
  const team = teams.data?.find((x) => x.id === teamId);
  const rules = useTeamRules(tie.data?.tournamentId ?? '', tie.data !== undefined);
  const lineup = useLineup(tieId, teamId);
  const published = Boolean(tie.data?.lineupsPublishedAt);
  const opponentId = tie.data
    ? sideOf(tie.data, teamId) === 'A'
      ? tie.data.teamB?.id
      : tie.data.teamA?.id
    : undefined;
  const opponentLineup = useLineup(tieId, opponentId ?? '', published);

  const back = (
    <Link to="/captain" className="text-lagon-700 text-sm hover:underline">
      {t('captain.back')}
    </Link>
  );

  if (tie.isPending || teams.isPending || lineup.isPending || rules.isPending) {
    return <p className="text-sable-600">{t('common.loading')}</p>;
  }
  const error = tie.error ?? teams.error ?? lineup.error ?? rules.error;
  if (error) {
    return (
      <div className="space-y-3">
        {back}
        <ErrorMessage>{errorMessage(error)}</ErrorMessage>
      </div>
    );
  }
  if (!tie.data || !team || !rules.data) {
    return (
      <div className="space-y-3">
        {back}
        <ErrorMessage>{t('captain.notYourTie')}</ErrorMessage>
      </div>
    );
  }

  const mine = sideOf(tie.data, teamId) === 'A';
  const opponent = mine ? tie.data.teamB : tie.data.teamA;
  const current = lineup.data ?? null;
  const lock = captainLock(tie.data, current, now);
  const status = current?.status ?? null;

  return (
    <div className="max-w-3xl space-y-5">
      {back}
      <header className="space-y-1">
        <h1 className="font-display text-xl font-semibold">
          {t('teams.ties.number', { number: tie.data.number ?? '?' })} · {team.name}{' '}
          {t('teams.ties.versus')} {opponent?.name ?? '—'}
        </h1>
        <p className="text-sable-600 text-sm">
          {tie.data.startsAt ? formatDayTime(tie.data.startsAt) : t('captain.noTime')}
          {tie.data.lineupDeadline &&
            ` · ${t('captain.deadline', { time: formatDayTime(tie.data.lineupDeadline) })}`}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <LineupStatusBadge status={status} missing={lineupMissing(tie.data, status, now)} />
          {current?.reopenedUntil && Date.parse(current.reopenedUntil) > now && (
            <span className="text-sunset-800 text-sm">
              {t('captain.reopenedUntil', { time: formatDayTime(current.reopenedUntil) })}
            </span>
          )}
        </div>
      </header>

      {status === 'REJECTED' && current?.rejectionReason && (
        <p className="bg-hibiscus-50 text-hibiscus-800 rounded-md p-3 text-sm">
          {t('captain.rejected', { reason: current.rejectionReason })}
        </p>
      )}

      <section className="space-y-3 rounded-lg bg-white p-5 shadow-sm">
        <h2 className="font-display text-base font-semibold">{t('captain.myLineup')}</h2>
        {lock ? (
          <>
            <p className="bg-sable-50 text-sable-800 rounded-md p-3 text-sm">
              {t(`captain.locks.${lock}`)}
            </p>
            <LineupView slots={rules.data.slots} lineup={current} />
          </>
        ) : (
          <>
            <p className="text-sable-600 text-sm">{t('captain.formHint')}</p>
            <LineupForm
              tieId={tieId}
              teamId={teamId}
              rules={rules.data}
              roster={team.players ?? []}
              lineup={current}
              teamIssues={team.issues}
              organizer={false}
            />
          </>
        )}
      </section>

      <section className="space-y-3 rounded-lg bg-white p-5 shadow-sm">
        <h2 className="font-display text-base font-semibold">
          {t('captain.opponentLineup', { team: opponent?.name ?? '—' })}
        </h2>
        {published ? (
          opponentLineup.isPending ? (
            <p className="text-sable-600 text-sm">{t('common.loading')}</p>
          ) : (
            <LineupView slots={rules.data.slots} lineup={opponentLineup.data ?? null} />
          )
        ) : (
          <p className="text-sable-600 text-sm">{t('captain.opponentHidden')}</p>
        )}
      </section>
    </div>
  );
}
