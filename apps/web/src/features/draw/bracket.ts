import type { TFunction } from 'i18next';
import type { Match, Registration } from '@/api/models';

export const roundName = (t: TFunction, matches: number) =>
  matches === 1
    ? t('draws.rounds.final')
    : matches === 2
      ? t('draws.rounds.semi')
      : matches === 4
        ? t('draws.rounds.quarter')
        : t('draws.rounds.roundOf', { count: matches * 2 });

type BracketItem = Pick<Match, 'phase' | 'round' | 'bracketPosition' | 'number'>;

export type KnockoutGrid<T extends BracketItem = Match> = {
  columns: (T | null)[][];
  thirdPlace: T | null;
};

export function knockoutGrid<T extends BracketItem>(matches: T[]): KnockoutGrid<T> {
  const knockout = matches.filter((m) => m.phase === 'KNOCKOUT' && m.round !== null);
  const rounds = Math.max(0, ...knockout.map((m) => m.round ?? 0));
  const columns = Array.from({ length: rounds }, (_, index) => {
    const round = index + 1;
    const column: (T | null)[] = Array.from({ length: 2 ** (rounds - round) }, () => null);
    const inRound = knockout
      .filter((m) => m.round === round)
      .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
    inRound.forEach((match, order) => {
      const position = (match.bracketPosition ?? order + 1) - 1;
      if (position >= 0 && position < column.length && column[position] === null) {
        column[position] = match;
      }
    });
    return column;
  });
  return {
    columns,
    thirdPlace: matches.find((m) => m.phase === 'THIRD_PLACE') ?? null,
  };
}

export const hasPublishedDraw = (matches: Match[], eventId: string) =>
  matches.some((m) => m.eventId === eventId && m.phase);

export const registrationClubs = (registration: Registration) =>
  [...new Set([registration.player.clubName, registration.partner?.clubName])]
    .filter(Boolean)
    .join(' / ');

export const signed = (value: number) => (value > 0 ? `+${value}` : String(value));
