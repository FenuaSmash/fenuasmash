import { useTranslation } from 'react-i18next';
import type { Match, MatchSide } from '@/api/models';
import { playerName } from '@/features/registrations/format';
import { formatTime } from '@/lib/dates';
import type { PlayerIndex, PlayerState } from '../board';
import type { MatchLabels } from '../labels';

const STATE_CLASSES: Record<PlayerState['kind'], string> = {
  ready: 'text-lagon-700',
  resting: 'text-hibiscus-700',
  busy: 'text-hibiscus-700',
};

export function PlayerNames({
  match,
  side,
  labels,
  players,
  courtOf,
}: {
  match: Match;
  side: MatchSide;
  labels: MatchLabels;
  players: PlayerIndex;
  courtOf: (matchId: string) => number | null;
}) {
  const { t } = useTranslation();
  const label = labels.side(match, side);
  if (label === null) {
    return <span className="text-sable-500 italic">{t('matches.unknownSide')}</span>;
  }
  if (!label.known) return <span className="text-sable-900 italic">{label.name}</span>;

  const title = (state: PlayerState) => {
    if (state.kind === 'resting') {
      return t('matches.board.restsUntil', { time: formatTime(state.until) });
    }
    if (state.kind === 'busy') {
      const court = courtOf(state.matchId);
      return court === null
        ? t('matches.board.onAnotherCourt')
        : t('matches.board.onCourt', { number: court });
    }
    return t('matches.board.ready');
  };

  const entry = players.playersOf(side === 'A' ? match.sideA : match.sideB);
  if (entry.length === 0) return <span>{label.name}</span>;
  return (
    <span>
      {entry.map((player, index) => {
        const state = players.state(player.id, match.id);
        return (
          <span key={player.id}>
            {index > 0 && <span className="text-sable-500"> / </span>}
            <span className={`font-medium ${STATE_CLASSES[state.kind]}`} title={title(state)}>
              {playerName(player)}
              <span className="sr-only"> ({title(state)})</span>
            </span>
          </span>
        );
      })}
    </span>
  );
}
