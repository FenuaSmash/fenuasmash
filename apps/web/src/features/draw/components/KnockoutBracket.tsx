import { useTranslation } from 'react-i18next';
import type { Match, MatchSide } from '@/api/models';
import { ScoreLine } from '@/features/public/components/ScoreLine';
import type { MatchLabels } from '@/features/matches/labels';
import { formatTime } from '@/lib/dates';
import { knockoutGrid } from '../bracket';
import { BracketColumns } from './BracketColumns';

const MATCH_HEIGHT = 104;
const LIVE = ['CALLED', 'WARMUP', 'IN_PROGRESS'];

function KnockoutMatch({
  match,
  labels,
  clubs,
}: {
  match: Match;
  labels: MatchLabels;
  clubs: Map<string, string>;
}) {
  const { t } = useTranslation();
  const court = labels.court(match.courtId ?? match.plannedCourtId ?? null);
  const live = LIVE.includes(match.status);

  const side = (which: MatchSide) => {
    const id = which === 'A' ? match.sideA : match.sideB;
    const label = labels.side(match, which);
    return (
      <ScoreLine
        match={match}
        side={which}
        name={label?.name ?? t('matches.unknownSide')}
        club={id ? clubs.get(id) : undefined}
        known={label?.known ?? false}
      />
    );
  };

  return (
    <article
      className={`space-y-1 rounded-md border px-2 py-1.5 ${
        match.status === 'IN_PROGRESS' ? 'border-lagon-400' : 'border-sable-200'
      }`}
    >
      <p className="text-sable-500 flex justify-between gap-2 text-[11px]">
        <span>{match.number != null && t('schedule.labels.number', { number: match.number })}</span>
        <span className={live ? 'text-lagon-700 font-medium' : ''}>
          {live || match.status === 'WALKOVER'
            ? [
                t(`public.statuses.${match.status}`),
                court !== null ? t('courts.label', { number: court }) : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : match.status !== 'FINISHED' && match.plannedStartAt
              ? t('public.plannedAt', { time: formatTime(match.plannedStartAt) })
              : null}
        </span>
      </p>
      {side('A')}
      {side('B')}
    </article>
  );
}

export function KnockoutBracket({
  matches,
  labels,
  clubs,
}: {
  matches: Match[];
  labels: MatchLabels;
  clubs: Map<string, string>;
}) {
  const { t } = useTranslation();
  const { columns, thirdPlace } = knockoutGrid(matches);
  if (columns.length === 0) return null;
  const final = columns.at(-1)?.[0] ?? null;
  const champion = final?.winner && labels.entry(final.winner === 'A' ? final.sideA : final.sideB);

  return (
    <div className="space-y-3 overflow-x-auto rounded-lg bg-white p-4 shadow-sm">
      <BracketColumns
        firstRoundMatches={columns[0].length}
        matchHeight={MATCH_HEIGHT}
        renderMatch={(round, index) => {
          const match = columns[round][index];
          if (match) return <KnockoutMatch match={match} labels={labels} clubs={clubs} />;
          return (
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
          <KnockoutMatch match={thirdPlace} labels={labels} clubs={clubs} />
        </div>
      )}
    </div>
  );
}
