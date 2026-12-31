import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Match, PublicEntry } from '@/api/models';
import { inputClass } from '@/components/ui/styles';
import type { MatchLabels } from '@/features/matches/labels';
import { formatDayTime, formatTime } from '@/lib/dates';
import { callTime, entryName, matchesOfEntry, searchEntries } from '../entries';
import { PublicMatchCard } from './PublicMatchCard';

const MAX_RESULTS = 5;

export function PlayerSearch({
  entries,
  matches,
  labels,
  clubs,
  leadMinutes,
  showMatches,
}: {
  entries: PublicEntry[];
  matches: Match[];
  labels: MatchLabels;
  clubs: Map<string, string>;
  leadMinutes: number;
  showMatches: boolean;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const results = searchEntries(entries, query);

  return (
    <section className="space-y-3">
      <label className="block">
        <span className="text-sm font-medium">{t('public.search.label')}</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('public.search.placeholder')}
          className={inputClass}
        />
      </label>

      {query.trim().length >= 2 && results.length === 0 && (
        <p className="text-sable-600 text-sm">{t('public.search.none')}</p>
      )}

      {results.slice(0, MAX_RESULTS).map((entry) => {
        const own = matchesOfEntry(matches, entry.registrationId, labels.court);
        const call = callTime(own, leadMinutes);
        return (
          <article
            key={entry.registrationId}
            className="space-y-2 rounded-lg bg-white p-3 shadow-sm"
          >
            <div>
              <p className="font-medium">{entryName(entry)}</p>
              <p className="text-sable-600 text-xs">
                {labels.event(entry.eventId)} · {clubs.get(entry.registrationId)}
              </p>
            </div>
            {call ? (
              <p className="bg-sunset-50 text-sunset-900 rounded-md px-3 py-2 text-sm">
                {t('public.search.callTime', {
                  time: formatDayTime(call.at),
                  first: formatTime(call.match.plannedStartAt ?? call.at),
                })}
              </p>
            ) : (
              <p className="text-sable-600 text-sm">{t('public.search.noCallTime')}</p>
            )}
            {showMatches && own.length > 0 && (
              <div className="space-y-2">
                {own.map((match) => (
                  <PublicMatchCard
                    key={match.id}
                    match={match}
                    labels={labels}
                    clubs={clubs}
                    highlight={entry.registrationId}
                  />
                ))}
              </div>
            )}
          </article>
        );
      })}
      {results.length > MAX_RESULTS && (
        <p className="text-sable-600 text-xs">
          {t('public.search.more', { count: results.length - MAX_RESULTS })}
        </p>
      )}
    </section>
  );
}
