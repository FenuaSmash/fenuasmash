import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MatchSide, Tie } from '@/api/models';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { secondaryButtonClass } from '@/components/ui/styles';
import { gamesText } from '@/features/matches/scoring';
import { playerName } from '@/features/registrations/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useDecideTie, useForfeitTie, useTieMatches } from '../lineups-api';
import { RelayLine } from './RelayLine';

const PLAYED = ['FINISHED', 'WALKOVER'];

export function TieDetails({ tie, organizer = false }: { tie: Tie; organizer?: boolean }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const matches = useTieMatches(tie.id);
  const forfeit = useForfeitTie(tie.id);
  const decide = useDecideTie(tie.id);
  const [forfeiting, setForfeiting] = useState<MatchSide | null>(null);
  const teamName = (side: MatchSide) => (side === 'A' ? tie.teamA : tie.teamB)?.name ?? '—';
  const ordered = [...(matches.data ?? [])].sort(
    (a, b) => tie.order.indexOf(a.slot) - tie.order.indexOf(b.slot),
  );
  const error = forfeit.error ?? decide.error;
  const pending = forfeit.isPending || decide.isPending;

  return (
    <div className="space-y-3 px-4 pb-4">
      {matches.isPending && <p className="text-sable-600 text-sm">{t('common.loading')}</p>}
      {matches.isError && <ErrorMessage>{errorMessage(matches.error)}</ErrorMessage>}
      {ordered.length > 0 && (
        <ul className="divide-sable-100 border-sable-200 divide-y rounded-md border">
          {ordered.map((entry) => {
            const { match } = entry;
            const names = (side: MatchSide) => {
              const list = side === 'A' ? entry.playersA : entry.playersB;
              return list.length ? list.map(playerName).join(' / ') : teamName(side);
            };
            const won = (side: MatchSide) => (match.winner === side ? 'font-semibold' : '');
            return (
              <li
                key={entry.slot}
                className="grid gap-1 px-3 py-2 text-sm sm:grid-cols-[4rem_minmax(0,1fr)_auto]"
              >
                <span className="font-semibold">{entry.label}</span>
                <span className="min-w-0">
                  <span className={won('A')}>{names('A')}</span>
                  <span className="text-sable-500"> {t('teams.ties.versus')} </span>
                  <span className={won('B')}>{names('B')}</span>
                  <RelayLine match={match} className="text-xs" />
                </span>
                <span className="text-sable-700 text-right tabular-nums">
                  {match.status === 'WALKOVER'
                    ? t('teams.results.walkoverFor', { team: teamName(match.winner ?? 'A') })
                    : match.score?.games.length
                      ? gamesText(match.score.games)
                      : PLAYED.includes(match.status)
                        ? '✓'
                        : t(`public.statuses.${match.status}`)}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {organizer && tie.status === 'LEVEL' && (
        <div className="bg-hibiscus-50 space-y-2 rounded-md p-3 text-sm">
          <p>{t('teams.results.levelHint')}</p>
          <div className="flex flex-wrap gap-2">
            {(['A', 'B'] as const).map((side) => (
              <button
                key={side}
                type="button"
                disabled={pending}
                onClick={() => decide.mutate(side)}
                className={secondaryButtonClass}
              >
                {t('teams.results.decideFor', { team: teamName(side) })}
              </button>
            ))}
          </div>
        </div>
      )}

      {organizer &&
        tie.teamA &&
        tie.teamB &&
        tie.status !== 'FINISHED' &&
        tie.status !== 'LEVEL' && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {forfeiting ? (
              <>
                <span>
                  {t('teams.results.forfeitConfirm', {
                    team: teamName(forfeiting === 'A' ? 'B' : 'A'),
                    winner: teamName(forfeiting),
                  })}
                </span>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    forfeit.mutate(forfeiting, { onSuccess: () => setForfeiting(null) })
                  }
                  className="rounded-md bg-red-700 px-3 py-1.5 font-medium text-white disabled:opacity-50"
                >
                  {t('teams.results.forfeitAction')}
                </button>
                <button
                  type="button"
                  onClick={() => setForfeiting(null)}
                  className={secondaryButtonClass}
                >
                  {t('common.cancel')}
                </button>
              </>
            ) : (
              (['B', 'A'] as const).map((winner) => (
                <button
                  key={winner}
                  type="button"
                  onClick={() => setForfeiting(winner)}
                  className="text-sm text-red-700 hover:underline"
                >
                  {t('teams.results.forfeitOf', { team: teamName(winner === 'A' ? 'B' : 'A') })}
                </button>
              ))
            )}
          </div>
        )}
      {error && <ErrorMessage>{errorMessage(error)}</ErrorMessage>}
    </div>
  );
}
