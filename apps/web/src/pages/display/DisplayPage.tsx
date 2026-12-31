import { useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCourtAssignments, useMatchQueue } from '@/features/matches/api';
import { usePublicLabels } from '@/features/public/api';
import { DisplayCourt } from '@/features/public/components/DisplayCourt';
import { isPubliclyVisible } from '@/features/public/entries';
import { useTournament } from '@/features/tournaments/api';
import { formatDate, formatTime } from '@/lib/dates';
import { useNow } from '@/lib/use-now';

const NEXT_CALLS = 6;

const columnsFor = (count: number) =>
  count <= 4 ? 'grid-cols-2' : count <= 6 ? 'grid-cols-3' : 'grid-cols-4';

export function DisplayPage() {
  const { t } = useTranslation();
  const { tournamentId = '' } = useParams();
  const now = useNow(1000);
  const tournament = useTournament(tournamentId);
  const assignments = useCourtAssignments(tournamentId);
  const queue = useMatchQueue(tournamentId);
  const { labels, clubs, ties } = usePublicLabels(tournamentId);

  if (!tournament.data) return <p className="text-3xl">{t('common.loading')}</p>;

  if (!isPubliclyVisible(tournament.data, now)) {
    return (
      <div className="flex min-h-[80vh] flex-col items-center justify-center gap-4 text-center">
        <h1 className="font-display text-6xl font-bold">{tournament.data.name}</h1>
        <p className="text-ocean-200 text-3xl">
          {t('public.hiddenUntil', { date: formatDate(tournament.data.startsAt) })}
        </p>
      </div>
    );
  }

  const courts = (assignments.data ?? []).filter((a) => a.court.active || a.match);
  const next = (queue.data ?? []).slice(0, NEXT_CALLS);

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col gap-6">
      <header className="flex items-baseline justify-between gap-6">
        <h1 className="font-display truncate text-4xl font-bold">{tournament.data.name}</h1>
        <p className="text-ocean-200 text-5xl font-semibold tabular-nums">
          {formatTime(new Date(now).toISOString())}
        </p>
      </header>

      <div className={`grid flex-1 gap-4 ${columnsFor(courts.length)}`}>
        {courts.map((assignment) => (
          <DisplayCourt
            key={assignment.court.id}
            assignment={assignment}
            labels={labels}
            clubs={clubs}
            tie={ties.find((tie) => tie.id === assignment.match?.tieId)}
          />
        ))}
      </div>

      {next.length > 0 && (
        <footer className="bg-ocean-900 rounded-2xl p-5">
          <h2 className="text-ocean-200 mb-3 text-xl font-semibold uppercase">
            {t('public.display.next')}
          </h2>
          <ol className="grid grid-cols-2 gap-x-8 gap-y-2 text-2xl xl:grid-cols-3">
            {next.map(({ match }) => (
              <li key={match.id} className="flex min-w-0 gap-3">
                <span className="text-ocean-300 shrink-0 tabular-nums">
                  {match.plannedStartAt
                    ? formatTime(match.plannedStartAt)
                    : t('schedule.labels.number', { number: match.number ?? '?' })}
                </span>
                <span className="truncate">
                  {labels.side(match, 'A')?.name} {t('matches.versus')}{' '}
                  {labels.side(match, 'B')?.name}
                </span>
              </li>
            ))}
          </ol>
        </footer>
      )}
    </div>
  );
}
