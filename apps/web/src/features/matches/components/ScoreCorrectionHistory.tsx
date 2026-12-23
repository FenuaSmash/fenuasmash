import { useTranslation } from 'react-i18next';
import type { Match, MatchResult, ScoreCorrection } from '@/api/models';
import { formatDateTime } from '@/lib/dates';
import type { MatchLabels } from '../labels';
import { gamesText } from '../scoring';

export function ScoreCorrectionHistory({
  match,
  corrections,
  labels,
}: {
  match: Match;
  corrections: ScoreCorrection[];
  labels: MatchLabels;
}) {
  const { t } = useTranslation();

  const result = (value: MatchResult) => {
    const winner = labels.entry(value.winner === 'A' ? match.sideA : match.sideB) ?? '?';
    return [
      value.games.length > 0 ? gamesText(value.games) : t('matches.correction.noGames'),
      value.outcome === 'RETIRED'
        ? t('matches.wonBy', { winner, outcome: t('matches.outcomes.RETIRED') })
        : t('matches.won', { winner }),
    ].join(' · ');
  };

  return (
    <section className="space-y-2">
      <h4 className="text-sable-800 text-sm font-medium">{t('matches.correction.history')}</h4>
      {corrections.length === 0 ? (
        <p className="text-sable-600 text-sm">{t('matches.correction.noHistory')}</p>
      ) : (
        <ol className="space-y-2">
          {[...corrections].reverse().map((c) => (
            <li
              key={c.id}
              className="border-sable-200 rounded-md border bg-white px-3 py-2 text-sm"
            >
              <p className="text-sable-600 text-xs">
                {t('matches.correction.by', {
                  date: formatDateTime(c.correctedAt),
                  email: c.author.email,
                })}
              </p>
              <p className="tabular-nums">
                <span className="text-sable-500 line-through">{result(c.before)}</span>
                <span className="text-sable-500 px-1.5" aria-hidden>
                  →
                </span>
                <span className="sr-only">{t('matches.correction.changedTo')}</span>
                <span className="font-medium">{result(c.after)}</span>
              </p>
              {c.reason && <p className="text-sable-700 text-xs italic">{c.reason}</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
