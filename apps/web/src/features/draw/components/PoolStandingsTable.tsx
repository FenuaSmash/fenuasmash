import { useTranslation } from 'react-i18next';
import type { PoolStanding } from '@/api/models';
import { signed } from '../bracket';

export function PoolStandingsTable({
  standing,
  entryName,
  entryClub,
}: {
  standing: PoolStanding;
  entryName: (registrationId: string) => string;
  entryClub: (registrationId: string) => string | undefined;
}) {
  const { t } = useTranslation();
  const headers = [
    ['played', 'playedShort'],
    ['won', 'wonShort'],
    ['lost', 'lostShort'],
    ['games', 'gamesShort'],
    ['points', 'pointsShort'],
  ] as const;

  return (
    <section className="min-w-0 rounded-lg bg-white shadow-sm">
      <header className="border-sable-200 flex flex-wrap items-baseline justify-between gap-2 border-b px-4 py-2">
        <h3 className="font-display font-semibold">{t('draws.pool', { name: standing.pool })}</h3>
        <span className="flex items-center gap-2 text-xs">
          {standing.qualifiers > 0 && (
            <span className="text-sable-600">
              {t('draws.qualifiersCount', { count: standing.qualifiers })}
            </span>
          )}
          <span
            className={`rounded-full px-2 py-0.5 font-medium ${
              standing.complete ? 'bg-lagon-100 text-lagon-800' : 'bg-sable-100 text-sable-700'
            }`}
          >
            {standing.complete ? t('draws.standings.complete') : t('draws.standings.provisional')}
          </span>
        </span>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-sable-600 text-xs">
              <th scope="col" className="w-8 px-2 py-1.5 text-right font-medium">
                <abbr title={t('draws.standings.rank')}>#</abbr>
              </th>
              <th scope="col" className="px-2 py-1.5 text-left font-medium">
                {t('draws.standings.entry')}
              </th>
              {headers.map(([full, short]) => (
                <th
                  key={full}
                  scope="col"
                  className="px-1.5 py-1.5 text-right font-medium whitespace-nowrap"
                >
                  <abbr title={t(`draws.standings.${full}`)} className="no-underline">
                    {t(`draws.standings.${short}`)}
                  </abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-sable-100 divide-y">
            {standing.rows.map((row) => {
              const qualified = row.rank <= standing.qualifiers;
              const club = entryClub(row.registrationId);
              return (
                <tr key={row.registrationId} className={qualified ? 'bg-lagon-50' : ''}>
                  <td
                    className={`px-2 py-1.5 text-right tabular-nums ${
                      qualified ? 'text-lagon-800 font-semibold' : 'text-sable-600'
                    }`}
                  >
                    {row.rank}
                  </td>
                  <td className="px-2 py-1.5">
                    <span className="block font-medium break-words">
                      {entryName(row.registrationId)}
                    </span>
                    <span className="text-sable-600 flex flex-wrap items-center gap-x-1.5 text-xs">
                      {club && <span>{club}</span>}
                      {standing.complete && row.decidedByLot && (
                        <span
                          title={t('draws.standings.lotHint')}
                          className="bg-sunset-100 text-sunset-800 rounded px-1.5 text-[10px] font-medium"
                        >
                          {t('draws.standings.lot')}
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-1.5 py-1.5 text-right tabular-nums">{row.played}</td>
                  <td className="px-1.5 py-1.5 text-right font-medium tabular-nums">{row.won}</td>
                  <td className="px-1.5 py-1.5 text-right tabular-nums">{row.lost}</td>
                  {(
                    [
                      [row.gamesWon, row.gamesLost],
                      [row.pointsWon, row.pointsLost],
                    ] as const
                  ).map(([won, lost], index) => (
                    <td
                      key={index}
                      className="px-1.5 py-1.5 text-right whitespace-nowrap tabular-nums"
                    >
                      <span className="block">
                        {won}–{lost}
                      </span>
                      <span className="text-sable-500 block text-xs">{signed(won - lost)}</span>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
