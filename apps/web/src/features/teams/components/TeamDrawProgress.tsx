import { useTranslation } from 'react-i18next';
import type { Tie, TieSource } from '@/api/models';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { usePoolStandings } from '@/features/draw/api';
import { knockoutGrid } from '@/features/draw/bracket';
import { BracketColumns } from '@/features/draw/components/BracketColumns';
import { useErrorMessage } from '@/lib/use-error-message';
import { TeamStandingsTable } from './TeamStandingsTable';

const TIE_HEIGHT = 88;

function BracketTie({ tie, numbers }: { tie: Tie; numbers: Map<string, number | null> }) {
  const { t } = useTranslation();
  const started = tie.status !== 'SCHEDULED' && tie.status !== 'READY';
  const source = (value: TieSource | null) =>
    !value
      ? t('matches.unknownSide')
      : value.kind === 'POOL_RANK'
        ? t('draws.qualifier', { count: value.rank, ordinal: true, pool: value.pool })
        : t(value.kind === 'WINNER' ? 'teams.ties.winnerOf' : 'teams.ties.loserOf', {
            number: numbers.get(value.tieId) ?? '?',
          });
  const line = (side: 'A' | 'B') => {
    const team = side === 'A' ? tie.teamA : tie.teamB;
    const points = side === 'A' ? tie.pointsA : tie.pointsB;
    return (
      <p className="flex items-center justify-between gap-2 text-sm">
        <span
          className={`truncate ${team ? '' : 'text-sable-500 italic'} ${tie.winner === side ? 'font-semibold' : ''}`}
        >
          {team?.name ?? source(side === 'A' ? tie.sourceA : tie.sourceB)}
        </span>
        {started && <span className="font-semibold tabular-nums">{points}</span>}
      </p>
    );
  };
  return (
    <article
      className={`space-y-1 rounded-md border px-2 py-1.5 ${
        tie.status === 'IN_PROGRESS' ? 'border-lagon-400' : 'border-sable-200'
      }`}
    >
      <p className="text-sable-500 flex justify-between gap-2 text-[11px]">
        <span>{t('teams.ties.number', { number: tie.number ?? '?' })}</span>
        <span>{t(`teams.ties.statuses.${tie.status}`)}</span>
      </p>
      {line('A')}
      {line('B')}
    </article>
  );
}

export function TeamDrawProgress({ eventId, ties }: { eventId: string; ties: Tie[] }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const hasPools = ties.some((tie) => tie.phase === 'POOL');
  const standings = usePoolStandings(eventId, hasPools);
  const names = new Map(
    ties
      .flatMap((tie) => [tie.teamA, tie.teamB])
      .flatMap((team) => (team ? [[team.id, team.name] as const] : [])),
  );
  const numbers = new Map(ties.map((tie) => [tie.id, tie.number]));
  const { columns, thirdPlace } = knockoutGrid(ties);
  const final = columns.at(-1)?.[0] ?? null;
  const champion =
    final?.status === 'FINISHED' && final.winner
      ? (final.winner === 'A' ? final.teamA : final.teamB)?.name
      : null;

  return (
    <div className="space-y-4">
      {standings.isError && <ErrorMessage>{errorMessage(standings.error)}</ErrorMessage>}
      {(standings.data ?? []).length > 0 && (
        <div className="space-y-2">
          <h3 className="font-display text-base font-semibold">{t('teams.results.standings')}</h3>
          <div className="grid gap-4 xl:grid-cols-2">
            {(standings.data ?? []).map((standing) => (
              <TeamStandingsTable
                key={standing.pool}
                standing={standing}
                teamName={(id) => names.get(id) ?? '?'}
              />
            ))}
          </div>
          <p className="text-sable-600 text-xs">{t('teams.results.standingsHint')}</p>
        </div>
      )}
      {columns.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-display text-base font-semibold">{t('draws.finalPhase')}</h3>
          <div className="space-y-3 overflow-x-auto rounded-lg bg-white p-4 shadow-sm">
            <BracketColumns
              firstRoundMatches={columns[0].length}
              matchHeight={TIE_HEIGHT}
              renderMatch={(round, index) => {
                const tie = columns[round][index];
                return tie ? (
                  <BracketTie tie={tie} numbers={numbers} />
                ) : (
                  <p className="text-sable-400 px-2 text-xs italic">
                    {round === 0 ? t('draws.standings.byeMatch') : t('matches.unknownSide')}
                  </p>
                );
              }}
            />
            {champion && (
              <p className="bg-sunset-50 text-sunset-900 rounded-md px-3 py-2 text-sm">
                {t('draws.standings.champion', { name: champion })}
              </p>
            )}
            {thirdPlace && (
              <div className="w-64">
                <p className="text-sable-600 mb-2 text-xs font-medium tracking-wide uppercase">
                  {t('schedule.labels.thirdPlace')}
                </p>
                <BracketTie tie={thirdPlace} numbers={numbers} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
