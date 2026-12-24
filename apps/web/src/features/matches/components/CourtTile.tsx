import { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { useTranslation } from 'react-i18next';
import type { CourtAssignment, Match, MatchStatus } from '@/api/models';
import { useNow } from '@/lib/use-now';
import { courtTileState, warmupMinutesLeft, type TileState } from '../board';
import type { MatchLabels } from '../labels';
import { gamesText } from '../scoring';
import { canMove } from '../status';
import { MatchActions } from './MatchActions';
import { MatchHeading, MatchSides } from './MatchSides';
import { OfficialsForm, OfficialsText } from './OfficialsForm';
import type { ResultInput } from './ResultForm';

const TILE_CLASSES: Record<TileState['kind'], { tile: string; band: string }> = {
  free: { tile: 'border-lagon-300 bg-lagon-50', band: 'bg-lagon-600 text-white' },
  warmup: { tile: 'border-sunset-300 bg-sunset-50', band: 'bg-sunset-500 text-white' },
  playing: { tile: 'border-hibiscus-300 bg-hibiscus-50', band: 'bg-hibiscus-600 text-white' },
  disabled: { tile: 'border-sable-200 bg-sable-100', band: 'bg-sable-400 text-white' },
};

const menuItemClass = 'hover:bg-sable-100 block w-full px-3 py-1.5 text-left text-sm';

export function CourtTile({
  assignment,
  labels,
  warmupMinutes,
  selected,
  pending,
  editing,
  onTarget,
  onStatus,
  onMove,
  onEdit,
  onOfficials,
}: {
  assignment: CourtAssignment;
  labels: MatchLabels;
  warmupMinutes: number;
  selected: Match | null;
  pending: boolean;
  editing: boolean;
  onTarget: () => void;
  onStatus: (match: Match, status: MatchStatus, result?: ResultInput) => void;
  onMove: (match: Match) => void;
  onEdit: (match: Match | null) => void;
  onOfficials: (
    match: Match,
    officials: { umpire: string | null; serviceJudge: string | null },
  ) => void;
}) {
  const { t } = useTranslation();
  const now = useNow(5000);
  const [menu, setMenu] = useState(false);
  const { court, match } = assignment;
  const state = courtTileState(court, match, warmupMinutes, now);
  const { isOver, setNodeRef } = useDroppable({
    id: court.id,
    data: { assignment },
    disabled: !court.active,
  });
  const classes = TILE_CLASSES[state.kind];
  const target =
    selected !== null &&
    court.active &&
    selected.courtId !== court.id &&
    (match === null || selected.status === 'READY');

  const stateText = () => {
    if (state.kind === 'free') return t('matches.courtFree');
    if (state.kind === 'disabled') return t('courts.inactive');
    if (state.kind === 'playing') return t('matches.statuses.IN_PROGRESS');
    const left = warmupMinutesLeft(state.remainingMs);
    return left > 0
      ? t('matches.board.warmupLeft', { count: left })
      : t('matches.board.warmupOver', { count: -left });
  };

  return (
    <li
      ref={setNodeRef}
      onContextMenu={(e) => {
        if (!match) return;
        e.preventDefault();
        onEdit(match);
      }}
      className={`flex flex-col overflow-hidden rounded-lg border-2 shadow-sm transition ${classes.tile} ${
        isOver ? 'ring-lagon-500 ring-4' : target ? 'ring-lagon-400 ring-2' : ''
      }`}
    >
      <div className={`flex items-center justify-between gap-2 px-3 py-1.5 ${classes.band}`}>
        <h3
          className="font-display text-lg font-bold"
          aria-label={t('courts.label', { number: court.number })}
        >
          {t('matches.board.tile', { number: court.number })}
        </h3>
        <span className="text-sm font-medium tabular-nums">{stateText()}</span>
        {match && (
          <div
            className="relative"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false);
            }}
            onKeyDown={(e) => e.key === 'Escape' && setMenu(false)}
          >
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menu}
              aria-label={t('matches.board.moreActions')}
              title={t('matches.board.moreActions')}
              onClick={() => setMenu((open) => !open)}
              className="rounded px-2 hover:bg-white/20"
            >
              …
            </button>
            {menu && (
              <div
                role="menu"
                className="text-sable-900 absolute right-0 z-10 mt-1 w-56 rounded-md bg-white py-1 shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  className={menuItemClass}
                  onClick={() => {
                    setMenu(false);
                    onEdit(match);
                  }}
                >
                  {t('matches.board.editOfficials')}
                </button>
                {canMove(match.status, 'AWAITING_SCORE') && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={pending}
                    className={menuItemClass}
                    onClick={() => {
                      setMenu(false);
                      onStatus(match, 'AWAITING_SCORE');
                    }}
                  >
                    {t('matches.board.playedLater')}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3">
        {match && (
          <>
            <div>
              <MatchHeading match={match} labels={labels} />
              <MatchSides match={match} labels={labels} />
              {match.status === 'IN_PROGRESS' && match.score && match.score.games.length > 0 && (
                <p className="font-display mt-1 text-xl font-semibold tabular-nums">
                  {gamesText(match.score.games)}
                </p>
              )}
              <OfficialsText match={match} />
            </div>
            {editing ? (
              <OfficialsForm
                match={match}
                pending={pending}
                onCancel={() => onEdit(null)}
                onSubmit={(officials) => onOfficials(match, officials)}
              />
            ) : (
              <MatchActions
                match={match}
                labels={labels}
                pending={pending}
                onStatus={(status, result) => onStatus(match, status, result)}
                onMove={() => onMove(match)}
              />
            )}
          </>
        )}
        {!match && court.active && !target && (
          <p className="text-sable-500 m-auto py-3 text-center text-xs">
            {t('matches.board.dropHere')}
          </p>
        )}
        {target && (
          <button
            type="button"
            disabled={pending}
            onClick={onTarget}
            className="bg-lagon-600 hover:bg-lagon-700 mt-auto rounded-md px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {selected.status === 'CALLED' ? t('matches.moveHere') : t('matches.callHere')}
          </button>
        )}
      </div>
    </li>
  );
}
