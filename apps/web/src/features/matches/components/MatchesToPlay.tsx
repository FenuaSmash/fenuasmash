import { useDraggable } from '@dnd-kit/core';
import type { MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Match, Tie } from '@/api/models';
import { TieScoreText } from '@/features/teams/components/TieScoreText';
import { groupByTie } from '@/features/teams/results';
import { playerName } from '@/features/registrations/format';
import { formatTime } from '@/lib/dates';
import { canCall, playerAlerts, type PlayerIndex } from '../board';
import type { MatchLabels } from '../labels';
import { OfficialsText } from './OfficialsForm';
import { PlayerNames } from './PlayerNames';

type RowProps = {
  match: Match;
  tie?: Tie | null;
  labels: MatchLabels;
  players: PlayerIndex;
  courtOf: (matchId: string) => number | null;
  selected: boolean;
  pending: boolean;
  onSelect: (match: Match | null) => void;
  onMenu: (match: Match, event: MouseEvent<HTMLElement>) => void;
};

function MatchRow({
  match,
  tie = null,
  labels,
  players,
  courtOf,
  selected,
  pending,
  onSelect,
  onMenu,
}: RowProps) {
  const { t } = useTranslation();
  const callable = canCall(match, players);
  const { busy } = playerAlerts(match, players);
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: match.id,
    data: { match },
    disabled: !callable || pending,
  });
  const round = labels.round(match);

  const busyText = busy
    .map(({ player, state }) => {
      const court = state.kind === 'busy' ? courtOf(state.matchId) : null;
      return court === null
        ? t('matches.board.busyElsewhere', { name: playerName(player) })
        : t('matches.board.busyOn', { name: playerName(player), number: court });
    })
    .join(' · ');

  return (
    <tr
      ref={setNodeRef}
      {...(callable ? listeners : {})}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(match, e);
      }}
      className={`border-sable-200 border-t align-top ${
        selected ? 'bg-lagon-50' : 'hover:bg-sable-50'
      } ${callable ? 'cursor-grab touch-manipulation' : ''} ${isDragging ? 'opacity-40' : ''}`}
    >
      <td className="text-sable-800 px-3 py-3 font-medium tabular-nums">{match.number ?? '–'}</td>
      <td className="px-3 py-3">
        <PlayerNames match={match} side="A" labels={labels} players={players} courtOf={courtOf} />
        <span className="text-sable-500 mx-1.5">{t('matches.versus')}</span>
        <PlayerNames match={match} side="B" labels={labels} players={players} courtOf={courtOf} />
        {match.status === 'SCHEDULED' && (
          <span className="text-sable-500 block text-xs">
            {tie && !tie.lineupsPublishedAt
              ? t('matches.board.lineupsNotPublished')
              : tie
                ? t('matches.board.relayWaiting')
                : t('matches.board.notReady')}
          </span>
        )}
        {busyText && <span className="text-hibiscus-700 block text-xs">{busyText}</span>}
      </td>
      <td className="text-sable-700 px-3 py-3">
        {labels.event(match.eventId)}
        {round && <span className="text-sable-500 block text-xs">{round}</span>}
      </td>
      <td className="text-sable-700 px-3 py-3 tabular-nums">
        {match.plannedStartAt ? formatTime(match.plannedStartAt) : '–'}
      </td>
      <td className="px-3 py-3">
        <OfficialsText match={match} />
      </td>
      <td className="px-3 py-2">
        <div className="flex items-center justify-end gap-2">
          {callable && (
            <button
              type="button"
              disabled={pending}
              aria-pressed={selected}
              onClick={() => onSelect(selected ? null : match)}
              className={`min-h-10 rounded-md px-3 py-1 text-sm font-medium disabled:opacity-50 ${
                selected
                  ? 'bg-lagon-700 text-white'
                  : 'border-lagon-300 text-lagon-800 hover:bg-lagon-50 border'
              }`}
            >
              {selected ? t('matches.board.selected') : t('matches.board.select')}
            </button>
          )}
          <button
            type="button"
            aria-haspopup="menu"
            onClick={(e) => onMenu(match, e)}
            aria-label={t('matches.board.moreActions')}
            title={t('matches.board.moreActions')}
            className="text-sable-600 hover:bg-sable-100 min-h-10 min-w-10 rounded-md px-2"
          >
            …
          </button>
        </div>
      </td>
    </tr>
  );
}

export function MatchesToPlay({
  matches,
  selectedId,
  ties = [],
  ...rest
}: Omit<RowProps, 'match' | 'selected' | 'tie'> & {
  matches: Match[];
  selectedId: string | null;
  ties?: Tie[];
}) {
  const { t } = useTranslation();

  if (matches.length === 0) {
    return (
      <p className="text-sable-600 rounded-lg bg-white p-4 text-center text-sm shadow-sm">
        {t('matches.board.nothingToPlay')}
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-sable-600 text-left text-xs">
            <th scope="col" className="px-3 py-2 font-medium">
              {t('matches.board.columns.number')}
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              {t('matches.board.columns.match')}
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              {t('matches.board.columns.event')}
            </th>
            <th scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
              {t('matches.board.columns.planned')}
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              {t('matches.board.columns.officials')}
            </th>
            <th scope="col">
              <span className="sr-only">{t('matches.board.columns.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {groupByTie(matches).map(({ tieId, matches: group }) => {
            const tie = ties.find((candidate) => candidate.id === tieId) ?? null;
            return [
              tie && (
                <tr key={`tie-${tie.id}`} className="bg-ocean-50 border-sable-200 border-t">
                  <th
                    scope="rowgroup"
                    colSpan={6}
                    className="px-3 py-2 text-left text-sm font-semibold"
                  >
                    <TieScoreText tie={tie} />
                  </th>
                </tr>
              ),
              ...group.map((match) => (
                <MatchRow
                  key={match.id}
                  match={match}
                  tie={tie}
                  selected={selectedId === match.id}
                  {...rest}
                />
              )),
            ];
          })}
        </tbody>
      </table>
    </div>
  );
}
