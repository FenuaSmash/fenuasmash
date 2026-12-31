import { useDraggable, useDroppable } from '@dnd-kit/core';
import type { MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { CourtAssignment, Match, MatchSide, Tie } from '@/api/models';
import { playerName } from '@/features/registrations/format';
import { RelayLine } from '@/features/teams/components/RelayLine';
import { TieScoreText } from '@/features/teams/components/TieScoreText';
import { useNow } from '@/lib/use-now';
import {
  courtTileState,
  minutesPlayed,
  warmupMinutesLeft,
  type PlayerIndex,
  type TileState,
} from '../board';
import type { MatchLabels } from '../labels';
import { gamesText } from '../scoring';
import { ON_COURT } from '../status';
import { MatchHeading, MatchSides } from './MatchSides';
import { OfficialsText } from './OfficialsForm';

const TILE_CLASSES: Record<TileState['kind'], { tile: string; band: string }> = {
  free: { tile: 'border-lagon-300 bg-lagon-50', band: 'bg-lagon-600 text-white' },
  warmup: { tile: 'border-sunset-300 bg-sunset-50', band: 'bg-sunset-500 text-white' },
  playing: { tile: 'border-hibiscus-300 bg-hibiscus-50', band: 'bg-hibiscus-600 text-white' },
  disabled: { tile: 'border-sable-200 bg-sable-100', band: 'bg-sable-400 text-white' },
};

export function CourtTile({
  assignment,
  labels,
  warmupMinutes,
  selected,
  pending,
  onTarget,
  onMenu,
  tie = null,
  players = null,
}: {
  tie?: Tie | null;
  players?: PlayerIndex | null;
  assignment: CourtAssignment;
  labels: MatchLabels;
  warmupMinutes: number;
  selected: Match | null;
  pending: boolean;
  onTarget: () => void;
  onMenu: (match: Match, event: MouseEvent<HTMLElement>) => void;
}) {
  const { t } = useTranslation();
  const now = useNow(5000);
  const { court, match } = assignment;
  const state = courtTileState(court, match, warmupMinutes, now);
  const { isOver, setNodeRef } = useDroppable({
    id: court.id,
    data: { assignment },
    disabled: !court.active,
  });
  const movable = match !== null && ON_COURT.includes(match.status);
  const {
    setNodeRef: setDragRef,
    listeners,
    isDragging,
  } = useDraggable({
    id: `court-${court.id}`,
    data: { match },
    disabled: !movable || pending,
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
    if (state.kind === 'warmup') {
      return t('matches.board.warmupLeft', { count: warmupMinutesLeft(state.remainingMs) });
    }
    return t('matches.board.playedFor', { count: minutesPlayed(state.playedMs) });
  };

  const lineupNames = (side: MatchSide) =>
    match?.tieId && players
      ? players.sidePlayers(match, side).map(playerName).join(' / ') || null
      : null;
  const sideName = (side: MatchSide) =>
    match ? (lineupNames(side) ?? labels.side(match, side)?.name) : null;

  const label = [
    t('courts.label', { number: court.number }),
    stateText(),
    sideName('A'),
    sideName('B'),
  ]
    .filter(Boolean)
    .join(', ');

  const interactive = target || match !== null;

  const content = (
    <>
      <div className={`flex items-center justify-between gap-2 px-3 py-1.5 ${classes.band}`}>
        <span className="font-display text-lg font-bold">
          {t('matches.board.tile', { number: court.number })}
        </span>
        <span className="text-sm font-medium tabular-nums">{stateText()}</span>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3 text-left">
        {match && (
          <>
            <MatchHeading match={match} labels={labels} />
            {tie && (
              <span className="text-xs">
                <TieScoreText tie={tie} status={false} />
              </span>
            )}
            {lineupNames('A') && lineupNames('B') ? (
              <p className="text-sm">
                {(['A', 'B'] as const).map((side, index) => (
                  <span key={side}>
                    {index === 1 && (
                      <span className="text-sable-500 mx-1.5">{t('matches.versus')}</span>
                    )}
                    <span className={match.winner === side ? 'font-semibold' : ''}>
                      {lineupNames(side)}
                    </span>
                  </span>
                ))}
              </p>
            ) : (
              <MatchSides match={match} labels={labels} />
            )}
            <RelayLine match={match} />
            {match.score && match.score.games.length > 0 && (
              <p className="font-display text-xl font-semibold tabular-nums">
                {gamesText(match.score.games)}
              </p>
            )}
            <OfficialsText match={match} />
          </>
        )}
        {!match && court.active && !target && (
          <p className="text-sable-500 m-auto py-3 text-center text-xs">
            {t('matches.board.dropHere')}
          </p>
        )}
        {target && (
          <p className="bg-lagon-600 mt-auto rounded-md px-3 py-2 text-center text-sm font-medium text-white">
            {ON_COURT.includes(selected.status) ? t('matches.moveHere') : t('matches.callHere')}
          </p>
        )}
      </div>
    </>
  );

  return (
    <li
      ref={setNodeRef}
      className={`flex overflow-hidden rounded-lg border-2 shadow-sm transition ${classes.tile} ${
        isOver ? 'ring-lagon-500 ring-4' : target ? 'ring-lagon-400 ring-2' : ''
      }`}
    >
      {interactive ? (
        <button
          ref={setDragRef}
          {...(movable ? listeners : {})}
          type="button"
          disabled={pending && target}
          aria-label={label}
          aria-haspopup={target ? undefined : 'menu'}
          onClick={(e) => (target ? onTarget() : match && onMenu(match, e))}
          onContextMenu={(e) => {
            if (!match) return;
            e.preventDefault();
            onMenu(match, e);
          }}
          className={`flex w-full cursor-pointer flex-col focus-visible:outline-2 focus-visible:outline-offset-2 ${
            isDragging ? 'opacity-40' : ''
          }`}
        >
          {content}
        </button>
      ) : (
        <div className="flex w-full flex-col">{content}</div>
      )}
    </li>
  );
}
