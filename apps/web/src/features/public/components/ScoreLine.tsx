import type { Match, MatchSide } from '@/api/models';

export function ScoreLine({
  match,
  side,
  name,
  club,
  known,
  large = false,
}: {
  match: Match;
  side: MatchSide;
  name: string;
  club: string | undefined;
  known: boolean;
  large?: boolean;
}) {
  const games = match.score?.games ?? [];
  const won = match.winner === side || match.score?.winner === side;
  const live = match.status === 'IN_PROGRESS';

  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p
          className={`truncate ${large ? 'text-3xl' : 'text-sm'} ${
            won ? 'font-semibold' : ''
          } ${known ? '' : 'italic opacity-70'}`}
        >
          {name}
        </p>
        {club && <p className={`truncate opacity-60 ${large ? 'text-lg' : 'text-xs'}`}>{club}</p>}
      </div>
      <div className={`flex shrink-0 gap-1 tabular-nums ${large ? 'text-4xl' : 'text-sm'}`}>
        {games.map((game, index) => {
          const current = live && index === games.length - 1;
          const value = side === 'A' ? game.a : game.b;
          const other = side === 'A' ? game.b : game.a;
          return (
            <span
              key={index}
              className={`text-center ${large ? 'w-16' : 'w-7'} ${
                current ? 'font-bold' : value > other ? 'font-semibold' : 'opacity-70'
              }`}
            >
              {value}
            </span>
          );
        })}
      </div>
    </div>
  );
}
