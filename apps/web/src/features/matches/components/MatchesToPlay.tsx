import { useDraggable } from '@dnd-kit/core';
import { useTranslation } from 'react-i18next';
import type { Match } from '@/api/models';
import { formatTime } from '@/lib/dates';
import { canCall, type PlayerIndex } from '../board';
import type { MatchLabels } from '../labels';
import { OfficialsForm, OfficialsText } from './OfficialsForm';
import { PlayerNames } from './PlayerNames';

type RowProps = {
  match: Match;
  labels: MatchLabels;
  players: PlayerIndex;
  courtOf: (matchId: string) => number | null;
  selected: boolean;
  editing: boolean;
  pending: boolean;
  onSelect: (match: Match | null) => void;
  onEdit: (match: Match | null) => void;
  onOfficials: (
    match: Match,
    officials: { umpire: string | null; serviceJudge: string | null },
  ) => void;
};

function MatchRow({
  match,
  labels,
  players,
  courtOf,
  selected,
  editing,
  pending,
  onSelect,
  onEdit,
  onOfficials,
}: RowProps) {
  const { t } = useTranslation();
  const callable = canCall(match);
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: match.id,
    data: { match },
    disabled: !callable || pending,
  });
  const round = labels.round(match);

  return (
    <>
      <tr
        ref={setNodeRef}
        {...listeners}
        onContextMenu={(e) => {
          e.preventDefault();
          onEdit(match);
        }}
        className={`border-sable-200 border-t align-top ${
          selected ? 'bg-lagon-50' : 'hover:bg-sable-50'
        } ${callable ? 'cursor-grab' : ''} ${isDragging ? 'opacity-40' : ''}`}
      >
        <td className="text-sable-800 px-3 py-2 font-medium tabular-nums">{match.number ?? '–'}</td>
        <td className="px-3 py-2">
          <PlayerNames match={match} side="A" labels={labels} players={players} courtOf={courtOf} />
          <span className="text-sable-500 mx-1.5">{t('matches.versus')}</span>
          <PlayerNames match={match} side="B" labels={labels} players={players} courtOf={courtOf} />
          {match.status === 'SCHEDULED' && (
            <span className="text-sable-500 block text-xs">{t('matches.board.notReady')}</span>
          )}
        </td>
        <td className="text-sable-700 px-3 py-2">
          {labels.event(match.eventId)}
          {round && <span className="text-sable-500 block text-xs">{round}</span>}
        </td>
        <td className="text-sable-700 px-3 py-2 tabular-nums">
          {match.plannedStartAt ? formatTime(match.plannedStartAt) : '–'}
        </td>
        <td className="px-3 py-2">
          <OfficialsText match={match} />
        </td>
        <td className="px-3 py-2">
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => onEdit(editing ? null : match)}
              aria-label={t('matches.board.editOfficials')}
              title={t('matches.board.editOfficials')}
              className="text-sable-600 hover:bg-sable-100 rounded px-2 py-0.5"
            >
              …
            </button>
            {callable && (
              <button
                type="button"
                disabled={pending}
                aria-pressed={selected}
                onClick={() => onSelect(selected ? null : match)}
                className={`rounded-md px-3 py-1 text-sm font-medium disabled:opacity-50 ${
                  selected
                    ? 'bg-lagon-700 text-white'
                    : 'border-lagon-300 text-lagon-800 hover:bg-lagon-50 border'
                }`}
              >
                {selected ? t('matches.board.selected') : t('matches.board.select')}
              </button>
            )}
          </div>
        </td>
      </tr>
      {editing && (
        <tr>
          <td colSpan={6} className="px-3 pb-3">
            <OfficialsForm
              match={match}
              pending={pending}
              onCancel={() => onEdit(null)}
              onSubmit={(officials) => onOfficials(match, officials)}
            />
          </td>
        </tr>
      )}
    </>
  );
}

export function MatchesToPlay({
  matches,
  selectedId,
  editingId,
  ...rest
}: Omit<RowProps, 'match' | 'selected' | 'editing'> & {
  matches: Match[];
  selectedId: string | null;
  editingId: string | null;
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
          {matches.map((match) => (
            <MatchRow
              key={match.id}
              match={match}
              selected={selectedId === match.id}
              editing={editingId === match.id}
              {...rest}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
