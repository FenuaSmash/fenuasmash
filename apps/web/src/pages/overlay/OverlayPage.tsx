import { useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCourtAssignments } from '@/features/matches/api';
import { usePublicLabels } from '@/features/public/api';
import { ScoreLine } from '@/features/public/components/ScoreLine';
import { isPubliclyVisible } from '@/features/public/entries';
import {
  OVERLAY_POSITION_CLASSES,
  OVERLAY_STATUSES,
  OVERLAY_THEME_CLASSES,
  parseOverlayOptions,
} from '@/features/public/overlay';
import { useTournament } from '@/features/tournaments/api';

export function OverlayPage() {
  const { t } = useTranslation();
  const { tournamentId = '', courtNumber = '' } = useParams();
  const [searchParams] = useSearchParams();
  const options = parseOverlayOptions(searchParams);
  const tournament = useTournament(tournamentId);
  const assignments = useCourtAssignments(tournamentId);
  const { labels, clubs } = usePublicLabels(tournamentId);

  const assignment = (assignments.data ?? []).find((a) => String(a.court.number) === courtNumber);
  const match = assignment?.match;
  const shown =
    tournament.data !== undefined &&
    isPubliclyVisible(tournament.data) &&
    match != null &&
    OVERLAY_STATUSES.includes(match.status);
  if (!shown || !match || !assignment) return null;

  const round = labels.round(match);

  return (
    <section
      aria-live="polite"
      style={{ transform: `scale(${options.scale})` }}
      className={`absolute w-[44rem] rounded-2xl px-7 py-5 shadow-2xl ring-1 backdrop-blur ${
        OVERLAY_POSITION_CLASSES[options.position]
      } ${OVERLAY_THEME_CLASSES[options.theme]}`}
    >
      <header className="mb-3 flex items-baseline justify-between gap-4 text-lg">
        <p className="truncate font-medium opacity-80">
          {labels.event(match.eventId)}
          {round && ` · ${round}`}
        </p>
        <p className="shrink-0 font-semibold opacity-80">
          {t('courts.label', { number: assignment.court.number })}
        </p>
      </header>
      <div className="space-y-2">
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
      </div>
      {match.status === 'WARMUP' && (
        <p className="mt-2 text-base font-medium opacity-80">{t('public.overlay.warmup')}</p>
      )}
    </section>
  );
}
