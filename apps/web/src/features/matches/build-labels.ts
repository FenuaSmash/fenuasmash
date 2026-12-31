import type { TFunction } from 'i18next';
import type { Court, Event, Match, MatchSide, Tie, TieSlot } from '@/api/models';
import { knockoutStage, type MatchLabels } from './labels';

export function buildMatchLabels(
  t: TFunction,
  {
    entryNames,
    entryClubs = new Map(),
    events,
    courts,
    matches,
    ties = [],
    slots = [],
  }: {
    entryNames: Map<string, string>;
    entryClubs?: Map<string, string>;
    events: Event[];
    courts: Court[];
    matches: Match[];
    ties?: Tie[];
    slots?: TieSlot[];
  },
): MatchLabels {
  const tiesById = new Map(ties.map((tie) => [tie.id, tie]));
  const teamNames = new Map(
    ties
      .flatMap((tie) => [tie.teamA, tie.teamB])
      .flatMap((team) => (team ? [[team.id, team.name]] : [])) as [string, string][],
  );
  const eventNames = new Map(events.map((e) => [e.id, e.name]));
  const courtNumbers = new Map(courts.map((c) => [c.id, c.number]));
  const numbers = new Map(matches.map((m) => [m.id, m.number ?? null]));
  const lastRound = new Map<string, number>();
  for (const m of matches) {
    if (m.phase === 'KNOCKOUT' && m.round !== null) {
      lastRound.set(m.eventId, Math.max(lastRound.get(m.eventId) ?? 0, m.round));
    }
  }

  const entry = (id: string | null) =>
    id === null ? null : (entryNames.get(id) ?? teamNames.get(id) ?? '?');

  const side = (match: Match, which: MatchSide) => {
    const id = which === 'A' ? match.sideA : match.sideB;
    if (id !== null) return { name: entry(id) ?? '?', known: true };
    const source = which === 'A' ? match.sourceA : match.sourceB;
    if (!source) return null;
    if (source.kind === 'POOL_RANK') {
      return {
        name: t('draws.qualifier', { count: source.rank, ordinal: true, pool: source.pool }),
        known: false,
      };
    }
    const number = numbers.get(source.matchId) ?? '?';
    return {
      name:
        source.kind === 'WINNER'
          ? t('schedule.labels.winnerOf', { number })
          : t('schedule.labels.loserOf', { number }),
      known: false,
    };
  };

  const round = (match: Match) => {
    if (match.tieId) {
      const tie = tiesById.get(match.tieId);
      const slot = slots.find((s) => s.slot === match.tieSlot);
      return `${t('teams.ties.number', { number: tie?.number ?? '?' })} · ${slot?.label ?? match.tieSlot ?? '?'}`;
    }
    if (match.phase === 'THIRD_PLACE') return t('schedule.labels.thirdPlace');
    if (match.phase === 'POOL' && match.pool) {
      return t('schedule.labels.pool', { pool: match.pool, round: match.round ?? 1 });
    }
    if (match.phase === 'KNOCKOUT' && match.round !== null) {
      const last = lastRound.get(match.eventId) ?? match.round;
      const stage = knockoutStage(match.round, last);
      return stage === 'roundOf'
        ? t('schedule.labels.roundOf', { count: 2 ** (last - match.round + 1) })
        : t(`schedule.labels.${stage}`);
    }
    return match.round === null ? null : t('matches.round', { round: match.round });
  };

  return {
    entry,
    club: (id) => (id === null ? null : entryClubs.get(id) || null),
    side,
    event: (id) => eventNames.get(id) ?? '?',
    court: (id) => (id === null ? null : (courtNumbers.get(id) ?? null)),
    round,
  };
}
