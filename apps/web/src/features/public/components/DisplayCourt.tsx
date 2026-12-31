import { useTranslation } from 'react-i18next';
import type { CourtAssignment, Tie } from '@/api/models';
import type { MatchLabels } from '@/features/matches/labels';
import { useTiePlayerNames } from '../api';
import { ScoreLine } from './ScoreLine';

export function DisplayCourt({
  assignment,
  labels,
  clubs,
  tie,
}: {
  assignment: CourtAssignment;
  labels: MatchLabels;
  clubs: Map<string, string>;
  tie?: Tie;
}) {
  const { t } = useTranslation();
  const { court, match } = assignment;
  const tiePlayers = useTiePlayerNames(match?.tieId ? match : null);
  const calling = match && (match.status === 'CALLED' || match.status === 'WARMUP');

  return (
    <section
      className={`flex min-h-56 flex-col rounded-2xl p-6 ${
        calling
          ? 'bg-sunset-600 animate-pulse'
          : match
            ? 'bg-ocean-900'
            : 'bg-ocean-900/40 text-ocean-300'
      }`}
    >
      <header className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="font-display text-4xl font-bold">
          {t('courts.label', { number: court.number })}
        </h2>
        {match && (
          <p className="truncate text-xl opacity-80">
            {labels.event(match.eventId)}
            {labels.round(match) && ` · ${labels.round(match)}`}
          </p>
        )}
      </header>

      {match ? (
        <div className="flex flex-1 flex-col justify-center gap-4">
          {tie && (
            <p className="flex items-center gap-3 text-2xl">
              <span className="truncate">{tie.teamA?.name}</span>
              <span
                className="font-display bg-ocean-950 rounded-lg px-3 py-1 font-bold tabular-nums"
                aria-label={t('teams.results.scoreLabel', { a: tie.pointsA, b: tie.pointsB })}
              >
                {tie.pointsA} – {tie.pointsB}
              </span>
              <span className="truncate">{tie.teamB?.name}</span>
            </p>
          )}
          {match.relayTarget != null && (
            <p className="text-sunset-200 text-xl font-semibold">
              {match.relayStart
                ? t('teams.results.relayFrom', {
                    a: match.relayStart.a,
                    b: match.relayStart.b,
                    target: match.relayTarget,
                  })
                : t('teams.results.relayTarget', { target: match.relayTarget })}
            </p>
          )}
          {(['A', 'B'] as const).map((side) => {
            const id = side === 'A' ? match.sideA : match.sideB;
            const label = labels.side(match, side);
            return (
              <ScoreLine
                key={side}
                match={match}
                side={side}
                name={label?.name ?? t('matches.unknownSide')}
                club={match.tieId ? tiePlayers(side) : id ? clubs.get(id) : undefined}
                known={label?.known ?? false}
                large
              />
            );
          })}
          {calling && (
            <p className="text-2xl font-semibold">
              {t('public.display.call', { number: court.number })}
            </p>
          )}
        </div>
      ) : (
        <p className="flex flex-1 items-center text-3xl">
          {court.active ? t('public.courtFree') : t('courts.inactive')}
        </p>
      )}
    </section>
  );
}
