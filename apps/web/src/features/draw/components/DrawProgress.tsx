import { useTranslation } from 'react-i18next';
import type { Match } from '@/api/models';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import type { MatchLabels } from '@/features/matches/labels';
import { useErrorMessage } from '@/lib/use-error-message';
import { usePoolStandings } from '../api';
import { KnockoutBracket } from './KnockoutBracket';
import { PoolStandingsTable } from './PoolStandingsTable';

export function DrawProgress({
  eventId,
  matches,
  labels,
  clubs,
}: {
  eventId: string;
  matches: Match[];
  labels: MatchLabels;
  clubs: Map<string, string>;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const eventMatches = matches.filter((m) => m.eventId === eventId);
  const hasPools = eventMatches.some((m) => m.phase === 'POOL');
  const standings = usePoolStandings(eventId, hasPools);
  const knockout = eventMatches.filter((m) => m.phase === 'KNOCKOUT' || m.phase === 'THIRD_PLACE');

  return (
    <div className="space-y-4">
      {standings.isError && <ErrorMessage>{errorMessage(standings.error)}</ErrorMessage>}
      {hasPools && standings.isPending && (
        <p className="text-sable-600 text-sm">{t('common.loading')}</p>
      )}
      {(standings.data ?? []).length > 0 && (
        <div className="space-y-2">
          <h3 className="font-display text-base font-semibold">{t('draws.standings.pools')}</h3>
          <div className="grid gap-4 md:grid-cols-2">
            {(standings.data ?? []).map((standing) => (
              <PoolStandingsTable
                key={standing.pool}
                standing={standing}
                entryName={(id) => labels.entry(id) ?? '?'}
                entryClub={(id) => clubs.get(id)}
              />
            ))}
          </div>
          <p className="text-sable-600 flex items-center gap-2 text-xs">
            <span className="bg-lagon-50 border-lagon-200 inline-block size-3 rounded-sm border" />
            {t('draws.standings.qualifiedLegend')}
          </p>
        </div>
      )}
      {knockout.length > 0 && (
        <div className="space-y-2">
          {hasPools && (
            <h3 className="font-display text-base font-semibold">{t('draws.finalPhase')}</h3>
          )}
          <KnockoutBracket matches={knockout} labels={labels} clubs={clubs} />
        </div>
      )}
    </div>
  );
}
