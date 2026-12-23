import type { Court, Event, Player, Registration, Tournament } from '@/api/models';
import { toPlayerSummary } from './registrations';

const baseEvent = {
  plannedEndDate: null,
  thirdPlaceMatch: false,
  maxEntries: null,
  maxBirthYear: null,
  poolCount: null,
  poolSize: null,
  qualifiersPerPool: null,
  parentEventId: null,
} as const;

export function seedPreparation(tournament: Tournament, players: Player[]) {
  const courts: Court[] = [1, 2, 3, 4, 5].map((n) => ({
    id: `21000000-0000-4000-8000-00000000000${n}`,
    tournamentId: tournament.id,
    number: n,
    active: true,
  }));

  const event = (
    n: number,
    fields: Pick<Event, 'name' | 'discipline' | 'categoryType' | 'categoryLabel' | 'minBirthYear'>,
  ): Event => ({
    ...baseEvent,
    ...fields,
    id: `31000000-0000-4000-8000-00000000000${n}`,
    tournamentId: tournament.id,
    plannedDate: tournament.startsAt,
  });

  const events: Event[] = [
    event(1, {
      name: 'Simple Homme',
      discipline: 'MS',
      categoryType: 'OPEN',
      categoryLabel: null,
      minBirthYear: null,
    }),
    event(2, {
      name: 'Simple Homme Cadet',
      discipline: 'MS',
      categoryType: 'AGE',
      categoryLabel: 'Cadet U17',
      minBirthYear: 2010,
    }),
    event(3, {
      name: 'Simple Homme Minime',
      discipline: 'MS',
      categoryType: 'AGE',
      categoryLabel: 'Minime U15',
      minBirthYear: 2012,
    }),
    event(4, {
      name: 'Simple Dame',
      discipline: 'WS',
      categoryType: 'OPEN',
      categoryLabel: null,
      minBirthYear: null,
    }),
  ];

  let n = 0;
  const register = (target: Event, player: number): Registration => {
    n += 1;
    const at = new Date(Date.UTC(2026, 10, 1 + n)).toISOString();
    return {
      id: `61000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
      tournamentId: tournament.id,
      eventId: target.id,
      status: 'CONFIRMED',
      player: toPlayerSummary(players[player]),
      partner: null,
      registeredAt: at,
      createdAt: at,
    };
  };

  const [open, cadet, minime, women] = events;
  const registrations: Registration[] = [
    ...[0, 2, 4, 6, 8, 10, 12, 16, 18, 20, 22, 24].map((i) => register(open, i)),
    register(cadet, 28),
    register(minime, 14),
    ...[1, 3, 5, 9, 11, 13, 17, 19].map((i) => register(women, i)),
  ];

  return { courts, events, registrations };
}
