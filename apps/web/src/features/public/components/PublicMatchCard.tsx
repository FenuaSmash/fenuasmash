import { useTranslation } from 'react-i18next';
import type { Match } from '@/api/models';
import type { MatchLabels } from '@/features/matches/labels';
import { durationMinutes } from '@/features/matches/times';
import { formatDayTime, formatTime } from '@/lib/dates';
import { useTiePlayerNames } from '../api';
import { ScoreLine } from './ScoreLine';

const STATUS_CLASSES: Partial<Record<Match['status'], string>> = {
  IN_PROGRESS: 'bg-lagon-600 text-white',
  CALLED: 'bg-sunset-500 text-white',
  WARMUP: 'bg-sunset-500 text-white',
  FINISHED: 'bg-sable-200 text-sable-700',
  WALKOVER: 'bg-sable-200 text-sable-700',
};

export function PublicMatchCard({
  match,
  labels,
  clubs,
  highlight,
}: {
  match: Match;
  labels: MatchLabels;
  clubs: Map<string, string>;
  highlight?: string | null;
}) {
  const { t } = useTranslation();
  const court = labels.court(match.courtId ?? match.plannedCourtId ?? null);
  const round = labels.round(match);
  const statusClass = STATUS_CLASSES[match.status];
  const tiePlayers = useTiePlayerNames(match.tieId ? match : null);

  const side = (which: 'A' | 'B') => {
    const id = which === 'A' ? match.sideA : match.sideB;
    const label = labels.side(match, which);
    return (
      <div className={id !== null && id === highlight ? 'bg-sunset-50 -mx-2 rounded px-2' : ''}>
        <ScoreLine
          match={match}
          side={which}
          name={label?.name ?? t('matches.unknownSide')}
          club={match.tieId ? tiePlayers(which) : id ? clubs.get(id) : undefined}
          known={label?.known ?? false}
        />
      </div>
    );
  };

  return (
    <article className="space-y-2 rounded-lg bg-white p-3 shadow-sm">
      <header className="flex items-start justify-between gap-2 text-xs">
        <p className="text-sable-600 min-w-0">
          {match.number != null && (
            <span className="text-sable-800 font-medium">
              {t('schedule.labels.number', { number: match.number })} ·{' '}
            </span>
          )}
          {labels.event(match.eventId)}
          {round && ` · ${round}`}
        </p>
        <span className="flex shrink-0 items-center gap-1.5">
          {court !== null && (
            <span className="text-sable-700 font-medium">
              {t('courts.label', { number: court })}
            </span>
          )}
          {statusClass ? (
            <span className={`rounded px-1.5 py-0.5 ${statusClass}`}>
              {t(`public.statuses.${match.status}`)}
            </span>
          ) : (
            match.plannedStartAt && (
              <span className="text-sable-700 tabular-nums">
                {t('public.plannedAt', { time: formatTime(match.plannedStartAt) })}
              </span>
            )
          )}
        </span>
      </header>
      {side('A')}
      {side('B')}
      {match.status === 'FINISHED' && match.endedAt && (
        <p className="text-sable-500 text-xs">
          {formatDayTime(match.endedAt)}
          {durationMinutes(match) !== null &&
            ` · ${t('matches.duration', { count: durationMinutes(match) ?? 0 })}`}
        </p>
      )}
    </article>
  );
}
