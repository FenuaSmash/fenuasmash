import { useTranslation } from 'react-i18next';
import type { CourtAssignment } from '@/api/models';
import type { MatchLabels } from '@/features/matches/labels';
import { ScoreLine } from './ScoreLine';

export function DisplayCourt({
  assignment,
  labels,
  clubs,
}: {
  assignment: CourtAssignment;
  labels: MatchLabels;
  clubs: Map<string, string>;
}) {
  const { t } = useTranslation();
  const { court, match } = assignment;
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
          {(['A', 'B'] as const).map((side) => {
            const id = side === 'A' ? match.sideA : match.sideB;
            const label = labels.side(match, side);
            return (
              <ScoreLine
                key={side}
                match={match}
                side={side}
                name={label?.name ?? t('matches.unknownSide')}
                club={id ? clubs.get(id) : undefined}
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
