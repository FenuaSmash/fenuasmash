import { useTranslation } from 'react-i18next';
import type { Tie } from '@/api/models';

const STATUS_CLASSES: Record<Tie['status'], string> = {
  SCHEDULED: 'bg-sable-100 text-sable-700',
  READY: 'bg-sable-100 text-sable-700',
  IN_PROGRESS: 'bg-sunset-100 text-sunset-800',
  FINISHED: 'bg-lagon-100 text-lagon-800',
  LEVEL: 'bg-hibiscus-100 text-hibiscus-800',
};

export function TieScoreText({ tie, status = true }: { tie: Tie; status?: boolean }) {
  const { t } = useTranslation();
  const started = tie.status !== 'SCHEDULED' && tie.status !== 'READY';
  const strong = (side: 'A' | 'B') => (tie.winner === side ? 'font-bold' : '');
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="text-sable-600">
        {t('teams.ties.number', { number: tie.number ?? '?' })}
      </span>
      <span className={strong('A')}>{tie.teamA?.name ?? '—'}</span>
      <span
        className="font-display bg-ocean-900 rounded px-2 py-0.5 text-white tabular-nums"
        aria-label={t('teams.results.scoreLabel', { a: tie.pointsA, b: tie.pointsB })}
      >
        {started ? `${tie.pointsA} – ${tie.pointsB}` : t('teams.ties.versus')}
      </span>
      <span className={strong('B')}>{tie.teamB?.name ?? '—'}</span>
      {status && (
        <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_CLASSES[tie.status]}`}>
          {tie.outcome === 'WALKOVER'
            ? t('teams.results.forfeit')
            : tie.outcome === 'DRAW'
              ? t('teams.results.draw')
              : t(`teams.ties.statuses.${tie.status}`)}
        </span>
      )}
    </span>
  );
}
