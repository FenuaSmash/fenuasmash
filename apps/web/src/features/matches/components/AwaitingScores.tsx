import { useTranslation } from 'react-i18next';
import type { Match } from '@/api/models';
import { formatTime } from '@/lib/dates';
import type { MatchLabels } from '../labels';
import { MatchHeading, MatchSides } from './MatchSides';

export function AwaitingScores({
  matches,
  labels,
  large = false,
  onEnter,
}: {
  matches: Match[];
  labels: MatchLabels;
  large?: boolean;
  onEnter: (match: Match) => void;
}) {
  const { t } = useTranslation();

  return (
    <ul className="divide-sable-200 divide-y rounded-lg bg-white shadow-sm">
      {matches.map((match) => {
        const court = labels.court(match.courtId);
        return (
          <li
            key={match.id}
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
          >
            <div className="min-w-0">
              <MatchHeading match={match} labels={labels} />
              <MatchSides match={match} labels={labels} />
              <p className="text-sable-600 text-xs">
                {[
                  court !== null && t('courts.label', { number: court }),
                  match.endedAt && t('matches.board.playedAt', { time: formatTime(match.endedAt) }),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEnter(match)}
              className={`bg-lagon-600 hover:bg-lagon-700 rounded-md font-medium text-white ${
                large ? 'min-h-12 px-5 text-base' : 'px-3 py-1.5 text-sm'
              }`}
            >
              {t('matches.board.enterScore')}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
