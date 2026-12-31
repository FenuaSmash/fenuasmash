import { useState } from 'react';
import { useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { Court, Match } from '@/api/models';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { useCourtAssignments, useEnterScore, useTournamentMatches } from '@/features/matches/api';
import { lastUnscored, waitingForScore } from '@/features/matches/board';
import { AwaitingScores } from '@/features/matches/components/AwaitingScores';
import { MatchHeading } from '@/features/matches/components/MatchSides';
import { ScoreEntry } from '@/features/matches/components/ScoreEntry';
import { DEFAULT_SCORING } from '@/features/matches/scoring';
import { useMatchLabels } from '@/features/matches/use-match-labels';
import { useTournament } from '@/features/tournaments/api';
import { useErrorMessage } from '@/lib/use-error-message';

type Circle = { court: Court; match: Match | null };

const circleClass = (court: Court, match: Match | null) => {
  if (!court.active) return 'border-sable-300 bg-sable-100 text-sable-500';
  if (match && waitingForScore(match)) {
    return 'border-hibiscus-500 bg-hibiscus-50 text-hibiscus-900 ring-4 ring-hibiscus-200';
  }
  if (match) return 'border-lagon-500 bg-lagon-50 text-lagon-900';
  return 'border-sable-200 bg-white text-sable-400';
};

export function ScoresPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { tournamentId = '' } = useParams();
  const labels = useMatchLabels(tournamentId);
  const tournament = useTournament(tournamentId);
  const assignments = useCourtAssignments(tournamentId);
  const matches = useTournamentMatches(tournamentId);
  const enterScore = useEnterScore(tournamentId);
  const [open, setOpen] = useState<Match | null>(null);
  const [saved, setSaved] = useState<Match | null>(null);

  if (assignments.isPending || matches.isPending) {
    return <p className="text-sable-600">{t('common.loading')}</p>;
  }
  if (assignments.isError) return <ErrorMessage>{errorMessage(assignments.error)}</ErrorMessage>;
  if (matches.isError) return <ErrorMessage>{errorMessage(matches.error)}</ErrorMessage>;

  const rules = tournament.data?.scoring ?? DEFAULT_SCORING;
  const circles: Circle[] = assignments.data.map(({ court }) => ({
    court,
    match: lastUnscored(court.id, matches.data),
  }));
  const shown = new Set(circles.map((c) => c.match?.id));
  const forgotten = matches.data.filter((m) => waitingForScore(m) && !shown.has(m.id));

  const number = (match: Match) =>
    match.number != null ? t('schedule.labels.number', { number: match.number }) : '';

  const start = (match: Match) => {
    enterScore.reset();
    setSaved(null);
    setOpen(match);
  };

  if (open) {
    return (
      <section className="mx-auto max-w-2xl space-y-4 rounded-lg bg-white p-6 shadow-sm">
        <div>
          <h2 className="font-display text-xl font-semibold">
            {t('scores.entryTitle', {
              court: labels.court(open.courtId) ?? '–',
              match: number(open),
            })}
          </h2>
          <MatchHeading match={open} labels={labels} />
        </div>
        <ScoreEntry
          key={open.id}
          match={open}
          labels={labels}
          rules={rules}
          large
          pending={enterScore.isPending}
          error={enterScore.error ? errorMessage(enterScore.error) : null}
          onCancel={() => setOpen(null)}
          onSubmit={(result) =>
            enterScore.submit(open, result, () => {
              setSaved(open);
              setOpen(null);
            })
          }
        />
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold">{t('scores.title')}</h2>
        <p className="text-sable-600 text-sm">{t('scores.hint')}</p>
      </div>

      <div aria-live="polite">
        {saved && (
          <p className="bg-lagon-50 border-lagon-200 text-lagon-800 rounded-md border px-4 py-3">
            {t('scores.saved', {
              match: number(saved) || `${labels.side(saved, 'A')?.name ?? ''}`,
            })}
          </p>
        )}
      </div>

      {circles.length === 0 ? (
        <p className="text-sable-600 rounded-lg bg-white p-6 text-center text-sm shadow-sm">
          {t('tablets.noCourts')}
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
          {circles.map(({ court, match }) => {
            const waiting = match !== null && waitingForScore(match);
            const status = !court.active
              ? t('courts.inactive')
              : !match
                ? t('scores.noMatch')
                : waiting
                  ? t('scores.waiting')
                  : t('scores.onCourt');
            return (
              <li key={court.id} className="flex justify-center">
                <button
                  type="button"
                  disabled={!match || !court.active}
                  onClick={() => match && start(match)}
                  aria-label={[
                    t('courts.label', { number: court.number }),
                    status,
                    match && number(match),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  className={`flex aspect-square w-full max-w-44 flex-col items-center justify-center rounded-full border-4 p-3 text-center transition enabled:hover:scale-105 enabled:active:scale-95 disabled:cursor-default ${circleClass(court, match)}`}
                >
                  <span className="font-display text-4xl font-bold">
                    {t('matches.board.tile', { number: court.number })}
                  </span>
                  <span className="mt-1 text-sm font-medium">{status}</span>
                  {match && (
                    <span className="mt-1 line-clamp-2 text-xs">
                      {number(match)} {labels.side(match, 'A')?.name} {t('matches.versus')}{' '}
                      {labels.side(match, 'B')?.name}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {forgotten.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-display text-base font-semibold">
            {t('scores.forgottenTitle', { count: forgotten.length })}
          </h3>
          <p className="text-sable-600 text-sm">{t('scores.forgottenHint')}</p>
          <AwaitingScores matches={forgotten} labels={labels} large onEnter={start} />
        </section>
      )}
    </div>
  );
}
