import type { Court, Draw, Event, Match, MatchSide, Registration } from '@/api/models';
import { makeDraw, toDrawEntries } from '@/features/draw/algorithm';
import { generateEventMatches } from '@/features/schedule/generate';
import { advance } from './advance';

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

export function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

export function stampMatches(
  generated: ReturnType<typeof generateEventMatches>,
  now = new Date().toISOString(),
): Match[] {
  return generated.map((match) => ({ ...match, stateVersion: 0, createdAt: now, updatedAt: now }));
}

export function nextNumber(matches: Match[], tournamentId: string) {
  return (
    Math.max(
      0,
      ...matches.filter((m) => m.tournamentId === tournamentId).map((m) => m.number ?? 0),
    ) + 1
  );
}

export function seedPlay(events: Event[], registrations: Registration[], courts: Court[]) {
  const [singles] = events;
  const confirmed = registrations.filter(
    (r) => r.eventId === singles.id && r.status === 'CONFIRMED',
  );
  const plan = makeDraw({
    format: 'POOLS_THEN_ELIMINATION',
    ranked: toDrawEntries(confirmed, singles.discipline),
    poolCount: 2,
    qualifiersPerPool: 2,
    seedCount: null,
    random: seededRandom(7),
  });
  const draw: Draw = {
    eventId: singles.id,
    status: 'PUBLISHED',
    seedCount: plan.seedCount,
    pools: plan.pools,
    bracket: plan.bracket,
    excludedRegistrationIds: [],
    createdAt: minutesAgo(600),
    publishedAt: minutesAgo(590),
  };

  let n = 0;
  const matches = stampMatches(
    generateEventMatches(
      singles,
      draw,
      1,
      () => `80000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    ),
    minutesAgo(590),
  );

  const results: { winner: MatchSide; games: [number, number][]; court: number }[] = [
    {
      winner: 'A',
      games: [
        [21, 12],
        [21, 14],
      ],
      court: 2,
    },
    {
      winner: 'A',
      games: [
        [21, 15],
        [21, 19],
      ],
      court: 3,
    },
    { winner: 'A', games: [], court: 2 },
    {
      winner: 'B',
      games: [
        [17, 21],
        [17, 21],
      ],
      court: 3,
    },
    {
      winner: 'A',
      games: [
        [21, 18],
        [19, 21],
        [21, 16],
      ],
      court: 2,
    },
    {
      winner: 'A',
      games: [
        [21, 16],
        [21, 18],
      ],
      court: 3,
    },
    {
      winner: 'A',
      games: [
        [21, 17],
        [18, 21],
        [21, 13],
      ],
      court: 2,
    },
  ];
  results.forEach(({ winner, games, court }, index) => {
    const match = matches[index];
    const walkover = games.length === 0;
    const ended = minutesAgo(200 - index * 28);
    Object.assign(match, {
      status: walkover ? 'WALKOVER' : 'FINISHED',
      courtId: walkover ? null : courts[court].id,
      winner,
      outcome: walkover ? 'WALKOVER' : 'NORMAL',
      score: walkover ? null : { games: games.map(([a, b]) => ({ a, b })), winner },
      startedAt: walkover ? null : minutesAgo(225 - index * 28),
      endedAt: ended,
      updatedAt: ended,
      stateVersion: 4,
    } satisfies Partial<Match>);
    advance(match, matches, [draw]);
  });

  const live = matches[results.length];
  Object.assign(live, {
    status: 'IN_PROGRESS',
    courtId: courts[0].id,
    score: {
      games: [
        { a: 21, b: 19 },
        { a: 8, b: 11 },
      ],
      winner: null,
    },
    startedAt: minutesAgo(18),
    updatedAt: minutesAgo(18),
    stateVersion: 3,
  } satisfies Partial<Match>);

  const women = seedTiedPool(events[3], registrations, courts, matches, () => ++n);
  return { draws: [draw, women.draw], matches: [...matches, ...women.matches] };
}

type Result = { winner: MatchSide; games: [number, number][] };

const TIED_POOL_A: Record<number, Result> = {
  0: {
    winner: 'B',
    games: [
      [21, 17],
      [15, 21],
      [18, 21],
    ],
  },
  1: {
    winner: 'A',
    games: [
      [21, 12],
      [21, 16],
    ],
  },
  4: {
    winner: 'A',
    games: [
      [21, 14],
      [19, 21],
      [21, 15],
    ],
  },
  5: {
    winner: 'B',
    games: [
      [13, 21],
      [16, 21],
    ],
  },
  8: {
    winner: 'B',
    games: [
      [21, 18],
      [17, 21],
      [16, 21],
    ],
  },
  9: {
    winner: 'A',
    games: [
      [21, 9],
      [21, 11],
    ],
  },
};

const STARTED_POOL_B: Record<number, Result> = {
  2: {
    winner: 'A',
    games: [
      [21, 16],
      [21, 19],
    ],
  },
  3: {
    winner: 'B',
    games: [
      [18, 21],
      [21, 15],
      [17, 21],
    ],
  },
};

function seedTiedPool(
  event: Event,
  registrations: Registration[],
  courts: Court[],
  existing: Match[],
  nextId: () => number,
) {
  const confirmed = registrations.filter((r) => r.eventId === event.id && r.status === 'CONFIRMED');
  const plan = makeDraw({
    format: 'POOLS_THEN_ELIMINATION',
    ranked: toDrawEntries(confirmed, event.discipline),
    poolCount: 2,
    qualifiersPerPool: 2,
    seedCount: null,
    random: seededRandom(11),
  });
  const draw: Draw = {
    eventId: event.id,
    status: 'PUBLISHED',
    seedCount: plan.seedCount,
    pools: plan.pools,
    bracket: plan.bracket,
    excludedRegistrationIds: [],
    createdAt: minutesAgo(400),
    publishedAt: minutesAgo(390),
  };
  const matches = stampMatches(
    generateEventMatches(
      event,
      draw,
      nextNumber(existing, event.tournamentId),
      () => `80000000-0000-4000-8000-${String(nextId()).padStart(12, '0')}`,
    ),
    minutesAgo(390),
  );
  const results = { ...TIED_POOL_A, ...STARTED_POOL_B };
  Object.entries(results)
    .sort(([a], [b]) => Number(a) - Number(b))
    .forEach(([index, { winner, games }], order) => {
      const match = matches[Number(index)];
      const ended = minutesAgo(330 - order * 22);
      Object.assign(match, {
        status: 'FINISHED',
        courtId: courts[2 + (order % 2)].id,
        winner,
        outcome: 'NORMAL',
        score: { games: games.map(([a, b]) => ({ a, b })), winner },
        startedAt: minutesAgo(350 - order * 22),
        endedAt: ended,
        updatedAt: ended,
        stateVersion: 4,
      } satisfies Partial<Match>);
      advance(match, matches, [draw]);
    });
  return { draw, matches };
}
