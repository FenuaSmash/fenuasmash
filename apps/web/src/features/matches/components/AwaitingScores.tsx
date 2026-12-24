import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CorrectScoreRequest, Match, ScoringRules } from '@/api/models';
import { formatTime } from '@/lib/dates';
import type { MatchLabels } from '../labels';
import { MatchHeading, MatchSides } from './MatchSides';
import { ScoreCorrectionForm } from './ScoreCorrectionForm';

export function AwaitingScores({
  matches,
  labels,
  rules,
  pending,
  error,
  onSubmit,
}: {
  matches: Match[];
  labels: MatchLabels;
  rules: ScoringRules;
  pending: boolean;
  error: string | null;
  onSubmit: (
    match: Match,
    result: Omit<CorrectScoreRequest, 'stateVersion' | 'reason'>,
    done: () => void,
  ) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);

  return (
    <ul className="divide-sable-200 divide-y rounded-lg bg-white shadow-sm">
      {matches.map((match) => (
        <li key={match.id} className="space-y-2 px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <MatchHeading match={match} labels={labels} />
              <MatchSides match={match} labels={labels} />
              {match.endedAt && (
                <p className="text-sable-600 text-xs">
                  {t('matches.board.playedAt', { time: formatTime(match.endedAt) })}
                </p>
              )}
            </div>
            {open !== match.id && (
              <button
                type="button"
                onClick={() => setOpen(match.id)}
                className="bg-lagon-600 hover:bg-lagon-700 rounded-md px-3 py-1 text-sm font-medium text-white"
              >
                {t('matches.board.enterScore')}
              </button>
            )}
          </div>
          {open === match.id && (
            <ScoreCorrectionForm
              match={match}
              labels={labels}
              rules={rules}
              entry
              pending={pending}
              error={error}
              onCancel={() => setOpen(null)}
              onSubmit={({ games, outcome, winner }) =>
                onSubmit(match, { games, outcome, winner }, () => setOpen(null))
              }
            />
          )}
        </li>
      ))}
    </ul>
  );
}
