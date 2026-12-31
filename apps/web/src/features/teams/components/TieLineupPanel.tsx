import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Team, TeamRules, Tie } from '@/api/models';
import { Button } from '@/components/ui/Button';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { inputClass, secondaryButtonClass } from '@/components/ui/styles';
import { useCourts } from '@/features/courts/api';
import { useTournament } from '@/features/tournaments/api';
import { formatDayTime, isoToTahitiInput, tahitiInputToIso } from '@/lib/dates';
import { useErrorMessage } from '@/lib/use-error-message';
import { usePublishLineups, useUpdateTie } from '../lineups-api';
import { TeamLineupCard } from './TeamLineupCard';
import { TieOrderPanel } from './TieOrderPanel';

export function TieLineupPanel({
  tie,
  teams,
  rules,
  now,
}: {
  tie: Tie;
  teams: Team[];
  rules: TeamRules;
  now: number;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const update = useUpdateTie(tie.id);
  const publish = usePublishLineups(tie.id);
  const tournament = useTournament(tie.tournamentId);
  const courts = useCourts(tie.tournamentId);
  const [start, setStart] = useState(tie.startsAt ? isoToTahitiInput(tie.startsAt) : '');
  const teamA = teams.find((team) => team.id === tie.teamA?.id);
  const teamB = teams.find((team) => team.id === tie.teamB?.id);
  const ready = tie.lineupA === 'VALIDATED' && tie.lineupB === 'VALIDATED';

  return (
    <article
      className="space-y-4"
      aria-label={t('teams.ties.number', { number: tie.number ?? '?' })}
    >
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-lg bg-white p-4 shadow-sm">
        <div>
          <h2 className="font-display text-lg font-semibold">
            {t('teams.ties.number', { number: tie.number ?? '?' })} · {tie.teamA?.name ?? '—'}{' '}
            {t('teams.ties.versus')} {tie.teamB?.name ?? '—'}
          </h2>
          <p className="text-sable-600 text-sm">
            {tie.lineupDeadline
              ? t('captain.deadline', { time: formatDayTime(tie.lineupDeadline) })
              : t('teams.lineup.noDeadline')}
          </p>
        </div>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (start) update.mutate({ startsAt: tahitiInputToIso(start) });
          }}
        >
          <label className="block">
            <span className="text-sable-800 text-sm font-medium">{t('teams.lineup.start')}</span>
            <input
              type="datetime-local"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className={inputClass}
            />
          </label>
          <button
            type="submit"
            disabled={update.isPending || !start}
            className={secondaryButtonClass}
          >
            {t('common.save')}
          </button>
        </form>
      </div>
      {update.isError && <ErrorMessage>{errorMessage(update.error)}</ErrorMessage>}

      <div className="flex flex-wrap items-center gap-3 rounded-lg bg-white p-4 shadow-sm">
        {tie.lineupsPublishedAt ? (
          <p className="text-lagon-800 text-sm font-medium">
            {t('teams.lineup.publishedAt', { time: formatDayTime(tie.lineupsPublishedAt) })}
          </p>
        ) : (
          <>
            <Button
              type="button"
              disabled={!ready || publish.isPending}
              onClick={() => publish.mutate()}
            >
              {t('teams.lineup.publish')}
            </Button>
            <p className="text-sable-600 text-sm">
              {ready ? t('teams.lineup.publishHint') : t('teams.lineup.publishWaiting')}
            </p>
          </>
        )}
      </div>
      {publish.isError && <ErrorMessage>{errorMessage(publish.error)}</ErrorMessage>}

      {tournament.data && courts.data && (
        <TieOrderPanel
          key={`${tie.id}-${tie.order.join()}-${tie.lineupsPublishedAt ?? ''}`}
          tie={tie}
          rules={rules}
          tournament={tournament.data}
          courts={courts.data}
        />
      )}

      <div className="grid items-start gap-4 xl:grid-cols-2">
        {teamA && <TeamLineupCard key={teamA.id} tie={tie} team={teamA} rules={rules} now={now} />}
        {teamB && <TeamLineupCard key={teamB.id} tie={tie} team={teamB} rules={rules} now={now} />}
      </div>
    </article>
  );
}
