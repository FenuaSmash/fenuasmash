import { useQueries } from '@tanstack/react-query';
import { Navigate, useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { Tie } from '@/api/models';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { useEvents } from '@/features/events/api';
import { teamsQuery, useTeamRules } from '@/features/teams/api';
import { LineupStatusBadge } from '@/features/teams/components/LineupStatusBadge';
import { TieLineupPanel } from '@/features/teams/components/TieLineupPanel';
import { lineupMissing } from '@/features/teams/lineup';
import { useTournamentTies } from '@/features/teams/lineups-api';
import { useTournament } from '@/features/tournaments/api';
import { formatDayTime } from '@/lib/dates';
import { useErrorMessage } from '@/lib/use-error-message';
import { useNow } from '@/lib/use-now';

const needsAction = (tie: Tie, now: number) =>
  !tie.lineupsPublishedAt &&
  [tie.lineupA, tie.lineupB].some(
    (status) => status === 'SUBMITTED' || lineupMissing(tie, status, now),
  );

export function LineupsPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { tournamentId = '' } = useParams();
  const tournament = useTournament(tournamentId);
  const events = useEvents(tournamentId);
  const rules = useTeamRules(tournamentId);
  const ties = useTournamentTies(tournamentId);
  const teamQueries = useQueries({
    queries: (events.data ?? []).map((e) => teamsQuery(e.id)),
  });
  const teams = teamQueries.flatMap((q) => q.data ?? []);
  const now = useNow(30_000);
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = searchParams.get('filter') === 'todo' ? 'todo' : 'all';
  const selected = ties.data?.find((tie) => tie.id === searchParams.get('tie'));

  if (tournament.data && tournament.data.competitionType !== 'TEAM') {
    return <Navigate to="../matches" replace />;
  }
  if (ties.isPending || rules.isPending)
    return <p className="text-sable-600">{t('common.loading')}</p>;
  if (ties.isError) return <ErrorMessage>{errorMessage(ties.error)}</ErrorMessage>;
  if (rules.isError) return <ErrorMessage>{errorMessage(rules.error)}</ErrorMessage>;
  if (ties.data.length === 0 || !rules.data) {
    return (
      <p className="text-sable-600 rounded-lg bg-white p-6 shadow-sm">{t('teams.lineup.noTies')}</p>
    );
  }

  const todo = ties.data.filter((tie) => needsAction(tie, now));
  const shown = filter === 'todo' ? todo : ties.data;
  const params = (next: { tie?: string; filter?: string }) => {
    const values: Record<string, string> = {};
    const f = next.filter ?? filter;
    if (f === 'todo') values.filter = 'todo';
    if (next.tie) values.tie = next.tie;
    setSearchParams(values);
  };

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">{t('teams.lineup.title')}</h2>
          <p className="text-sable-600 text-sm">{t('teams.lineup.pageHint')}</p>
        </div>
        <div className="flex gap-1 rounded-md bg-white p-1 shadow-sm" role="group">
          {(['all', 'todo'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => params({ filter: value, tie: selected?.id })}
              className={`rounded px-3 py-1 text-sm ${filter === value ? 'bg-lagon-600 text-white' : 'hover:bg-sable-100'}`}
            >
              {value === 'all'
                ? t('teams.lineup.filterAll', { count: ties.data.length })
                : t('teams.lineup.filterTodo', { count: todo.length })}
            </button>
          ))}
        </div>
      </div>

      <ul className="divide-sable-200 divide-y rounded-lg bg-white shadow-sm">
        {shown.map((tie) => {
          const missing = [tie.lineupA, tie.lineupB].some((s) => lineupMissing(tie, s, now));
          return (
            <li key={tie.id}>
              <button
                type="button"
                onClick={() => params({ tie: tie.id })}
                aria-current={tie.id === selected?.id ? 'true' : undefined}
                className={`grid w-full grid-cols-[5rem_8rem_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left text-sm ${
                  tie.id === selected?.id
                    ? 'bg-lagon-50'
                    : missing
                      ? 'bg-red-50/60 hover:bg-red-50'
                      : 'hover:bg-sable-50'
                }`}
              >
                <span className="font-medium tabular-nums">
                  {t('teams.ties.number', { number: tie.number ?? '?' })}
                </span>
                <span className="text-sable-600 text-xs">
                  {tie.startsAt ? formatDayTime(tie.startsAt) : t('captain.noTime')}
                </span>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate">{tie.teamA?.name ?? '—'}</span>
                  <LineupStatusBadge
                    status={tie.lineupA}
                    missing={lineupMissing(tie, tie.lineupA, now)}
                  />
                </span>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate">{tie.teamB?.name ?? '—'}</span>
                  <LineupStatusBadge
                    status={tie.lineupB}
                    missing={lineupMissing(tie, tie.lineupB, now)}
                  />
                </span>
                <span className="text-xs">
                  {tie.lineupsPublishedAt ? (
                    <span className="text-lagon-800 font-medium">
                      {t('teams.lineup.published')}
                    </span>
                  ) : (
                    <span className="text-sable-500">{t('teams.lineup.notPublished')}</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {selected && (
        <TieLineupPanel
          key={selected.id}
          tie={selected}
          teams={teams}
          rules={rules.data}
          now={now}
        />
      )}
    </div>
  );
}
