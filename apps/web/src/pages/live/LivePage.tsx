import { useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { inputClass } from '@/components/ui/styles';
import { hasPublishedDraw } from '@/features/draw/bracket';
import { DrawProgress } from '@/features/draw/components/DrawProgress';
import { useEvents } from '@/features/events/api';
import { useCourtAssignments } from '@/features/matches/api';
import { bySchedule } from '@/features/matches/order';
import { usePublicEntries, useLiveMatches, usePublicLabels } from '@/features/public/api';
import { PlayerSearch } from '@/features/public/components/PlayerSearch';
import { PublicMatchCard } from '@/features/public/components/PublicMatchCard';
import { isPubliclyVisible } from '@/features/public/entries';
import { TeamDrawProgress } from '@/features/teams/components/TeamDrawProgress';
import { TieList } from '@/features/teams/components/TieList';
import { useTournament } from '@/features/tournaments/api';
import { SCHEDULE_DEFAULTS } from '@/features/tournaments/schedule-settings';
import { formatDate } from '@/lib/dates';
import { useErrorMessage } from '@/lib/use-error-message';

const TABS = ['courts', 'upcoming', 'results', 'draws'] as const;
type Tab = (typeof TABS)[number];
const UPCOMING = ['SCHEDULED', 'READY', 'CALLED', 'WARMUP'];
const DONE = ['FINISHED', 'WALKOVER'];
const MAX_LIST = 40;

export function LivePage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { tournamentId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: Tab = TABS.find((x) => x === searchParams.get('tab')) ?? 'courts';
  const eventId = searchParams.get('event') ?? '';

  const tournament = useTournament(tournamentId);
  const events = useEvents(tournamentId);
  const entries = usePublicEntries(tournamentId);
  const matches = useLiveMatches(tournamentId);
  const assignments = useCourtAssignments(tournamentId);
  const { labels, clubs, ties } = usePublicLabels(tournamentId);

  if (tournament.isPending) return <p className="text-sable-600">{t('common.loading')}</p>;
  if (tournament.isError) return <ErrorMessage>{errorMessage(tournament.error)}</ErrorMessage>;

  const visible = isPubliclyVisible(tournament.data);
  const all = matches.data ?? [];
  const filtered = all.filter((m) => !eventId || m.eventId === eventId);
  const upcoming = filtered
    .filter((m) => UPCOMING.includes(m.status))
    .sort(bySchedule(labels.court));
  const results = filtered
    .filter((m) => DONE.includes(m.status))
    .sort((a, b) => (b.endedAt ?? '').localeCompare(a.endedAt ?? ''));

  const team = tournament.data.competitionType === 'TEAM';
  const drawEvents = (events.data ?? []).filter((e) =>
    team ? ties.some((tie) => tie.eventId === e.id) : hasPublishedDraw(all, e.id),
  );
  const drawEventId = drawEvents.find((e) => e.id === eventId)?.id ?? drawEvents[0]?.id ?? '';
  const eventTies = ties.filter((tie) => tie.eventId === drawEventId);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold">{tournament.data.name}</h1>
        <p className="text-sable-600 text-sm">
          {t('tournaments.dateRange', {
            start: formatDate(tournament.data.startsAt),
            end: formatDate(tournament.data.endsAt),
          })}
          {visible && ` · ${t('public.liveHint')}`}
        </p>
      </div>

      {!visible && (
        <p className="bg-sunset-50 text-sunset-900 rounded-lg p-4 text-sm">
          {t('public.hiddenUntil', { date: formatDate(tournament.data.startsAt) })}
        </p>
      )}

      <PlayerSearch
        entries={entries.data ?? []}
        matches={all}
        labels={labels}
        clubs={clubs}
        leadMinutes={
          tournament.data.convocationLeadMinutes ?? SCHEDULE_DEFAULTS.convocationLeadMinutes
        }
        showMatches={visible}
      />

      {visible && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <nav className="bg-sable-100 flex rounded-lg p-1" aria-label={t('public.tabsLabel')}>
              {TABS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setParam('tab', value === 'courts' ? '' : value)}
                  aria-pressed={tab === value}
                  className={`rounded-md px-3 py-1.5 text-sm ${
                    tab === value ? 'bg-white font-medium shadow-sm' : 'text-sable-600'
                  }`}
                >
                  {t(`public.tabs.${value}`)}
                </button>
              ))}
            </nav>
            {tab === 'draws' && drawEvents.length > 0 && (
              <select
                value={drawEventId}
                onChange={(e) => setParam('event', e.target.value)}
                className={`${inputClass} mt-0 w-auto`}
                aria-label={t('public.drawEvent')}
              >
                {drawEvents.map((event) => (
                  <option key={event.id} value={event.id}>
                    {event.name}
                  </option>
                ))}
              </select>
            )}
            {(tab === 'upcoming' || tab === 'results') && (
              <select
                value={eventId}
                onChange={(e) => setParam('event', e.target.value)}
                className={`${inputClass} mt-0 w-auto`}
                aria-label={t('matches.filterEvent')}
              >
                <option value="">{t('matches.allEvents')}</option>
                {(events.data ?? []).map((event) => (
                  <option key={event.id} value={event.id}>
                    {event.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {matches.isError && <ErrorMessage>{errorMessage(matches.error)}</ErrorMessage>}

          {tab === 'courts' && (
            <ul className="grid gap-3 sm:grid-cols-2">
              {(assignments.data ?? []).map(({ court, match }) => (
                <li key={court.id} className="space-y-1">
                  <p className="text-sable-700 text-xs font-medium">
                    {t('courts.label', { number: court.number })}
                  </p>
                  {match ? (
                    <PublicMatchCard match={match} labels={labels} clubs={clubs} />
                  ) : (
                    <p className="text-sable-500 rounded-lg bg-white p-3 text-sm shadow-sm">
                      {court.active ? t('public.courtFree') : t('courts.inactive')}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}

          {tab === 'draws' &&
            (drawEventId && team ? (
              <div key={drawEventId} className="space-y-4">
                <TeamDrawProgress eventId={drawEventId} ties={eventTies} />
                <TieList ties={eventTies} />
              </div>
            ) : drawEventId ? (
              <DrawProgress
                key={drawEventId}
                eventId={drawEventId}
                matches={all}
                labels={labels}
                clubs={clubs}
              />
            ) : (
              <p className="text-sable-600 rounded-lg bg-white p-6 text-center text-sm shadow-sm">
                {matches.isPending ? t('common.loading') : t('public.noDraws')}
              </p>
            ))}

          {(tab === 'upcoming' || tab === 'results') && (
            <div className="space-y-2">
              {(tab === 'upcoming' ? upcoming : results).slice(0, MAX_LIST).map((match) => (
                <PublicMatchCard key={match.id} match={match} labels={labels} clubs={clubs} />
              ))}
              {(tab === 'upcoming' ? upcoming : results).length === 0 && (
                <p className="text-sable-600 rounded-lg bg-white p-6 text-center text-sm shadow-sm">
                  {tab === 'upcoming' ? t('public.noUpcoming') : t('public.noResults')}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
