import { useTranslation } from 'react-i18next';
import type { Tie, TieSource } from '@/api/models';
import { roundName } from '@/features/draw/bracket';

function TieSide({
  team,
  source,
  numbers,
}: {
  team: Tie['teamA'];
  source: TieSource | null;
  numbers: Map<string, number | null>;
}) {
  const { t } = useTranslation();
  if (team) return <span className="font-medium">{team.name}</span>;
  if (!source) return <span className="text-sable-500">—</span>;
  const text =
    source.kind === 'POOL_RANK'
      ? t('draws.qualifier', { count: source.rank, ordinal: true, pool: source.pool })
      : t(source.kind === 'WINNER' ? 'teams.ties.winnerOf' : 'teams.ties.loserOf', {
          number: numbers.get(source.tieId) ?? '?',
        });
  return <span className="text-sable-600 italic">{text}</span>;
}

function TieRow({ tie, numbers }: { tie: Tie; numbers: Map<string, number | null> }) {
  const { t } = useTranslation();
  return (
    <li className="grid grid-cols-[5rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 text-sm">
      <span className="text-sable-600 tabular-nums">
        {t('teams.ties.number', { number: tie.number ?? '?' })}
      </span>
      <span className="min-w-0 truncate">
        <TieSide team={tie.teamA} source={tie.sourceA} numbers={numbers} />
        <span className="text-sable-500"> {t('teams.ties.versus')} </span>
        <TieSide team={tie.teamB} source={tie.sourceB} numbers={numbers} />
      </span>
      <span className="text-sable-600 text-right text-xs">
        {t('teams.ties.matches', { count: tie.matchCount })} ·{' '}
        {t(`teams.ties.statuses.${tie.status}`)}
      </span>
    </li>
  );
}

function TieGroup({
  title,
  ties,
  numbers,
}: {
  title: string;
  ties: Tie[];
  numbers: Map<string, number | null>;
}) {
  return (
    <section className="overflow-hidden rounded-lg bg-white shadow-sm">
      <h4 className="bg-sable-50 text-sable-800 px-4 py-2 text-sm font-semibold">{title}</h4>
      <ul className="divide-sable-100 divide-y">
        {ties.map((tie) => (
          <TieRow key={tie.id} tie={tie} numbers={numbers} />
        ))}
      </ul>
    </section>
  );
}

export function TieList({ ties }: { ties: Tie[] }) {
  const { t } = useTranslation();
  const numbers = new Map(ties.map((tie) => [tie.id, tie.number]));
  const byNumber = [...ties].sort((a, b) => (a.number ?? 0) - (b.number ?? 0));

  const groups: { key: string; title: string; ties: Tie[] }[] = [];
  const add = (key: string, title: string, tie: Tie) => {
    const group = groups.find((g) => g.key === key);
    if (group) group.ties.push(tie);
    else groups.push({ key, title, ties: [tie] });
  };
  const lastRound = Math.max(
    0,
    ...byNumber.filter((tie) => tie.phase === 'KNOCKOUT').map((tie) => tie.round ?? 0),
  );
  for (const tie of byNumber) {
    if (tie.phase === 'POOL' && tie.pool) {
      add(
        `pool-${tie.pool}-${tie.round}`,
        t('schedule.labels.pool', { pool: tie.pool, round: tie.round ?? 1 }),
        tie,
      );
    } else if (tie.phase === 'KNOCKOUT') {
      add(`ko-${tie.round}`, roundName(t, 2 ** (lastRound - (tie.round ?? lastRound))), tie);
    } else if (tie.phase === 'THIRD_PLACE') {
      add('third', t('schedule.labels.thirdPlace'), tie);
    } else {
      add('other', t('teams.ties.other'), tie);
    }
  }

  return (
    <div className="space-y-3">
      {groups.map((group) => (
        <TieGroup key={group.key} title={group.title} ties={group.ties} numbers={numbers} />
      ))}
    </div>
  );
}
