import { delay, http, HttpResponse } from 'msw';
import type { LineupPlayer, Tie, TieMatch } from '@/api/models';
import { keptSlots, validOrder } from '@/features/schedule/tie-planner';
import { db } from '../data';
import { refreshTie, syncRelay, tieMatches } from '../tie-results';
import { layOutTie, tieContext } from '../tie-schedule';
import { accountFrom } from './auth';
import { problem } from './utils';

const courtNumber = (tie: Tie) =>
  db.courts.find((c) => c.id === tie.plannedCourtIds[0])?.number ?? Number.MAX_SAFE_INTEGER;

const inScheduleOrder = (a: Tie, b: Tie) =>
  (a.startsAt ?? '\uffff').localeCompare(b.startsAt ?? '\uffff') ||
  courtNumber(a) - courtNumber(b) ||
  (a.number ?? 0) - (b.number ?? 0);

export const tieHandlers = [
  http.get('/api/tournaments/:tournamentId/ties', async ({ params }) => {
    await delay();
    if (!db.tournaments.some((t) => t.id === params.tournamentId)) {
      return problem(404, 'TOURNAMENT_NOT_FOUND', 'Tournament not found');
    }
    return HttpResponse.json(
      db.ties.filter((t) => t.tournamentId === params.tournamentId).sort(inScheduleOrder),
    );
  }),

  http.get('/api/events/:eventId/ties', async ({ params }) => {
    await delay();
    if (!db.events.some((e) => e.id === params.eventId)) {
      return problem(404, 'EVENT_NOT_FOUND', 'Event not found');
    }
    return HttpResponse.json(
      db.ties.filter((t) => t.eventId === params.eventId).sort(inScheduleOrder),
    );
  }),

  http.get('/api/ties/:tieId', async ({ params }) => {
    await delay();
    const tie = db.ties.find((t) => t.id === params.tieId);
    return tie ? HttpResponse.json(tie) : problem(404, 'TIE_NOT_FOUND', 'Tie not found');
  }),

  http.get('/api/ties/:tieId/matches', async ({ params, request }) => {
    await delay();
    const tie = db.ties.find((t) => t.id === params.tieId);
    if (!tie) return problem(404, 'TIE_NOT_FOUND', 'Tie not found');
    const viewer = accountFrom(request);
    const organizer = viewer?.role === 'ADMIN' || viewer?.role === 'ORGANIZER';
    const slots = db.teamRules.find((r) => r.tournamentId === tie.tournamentId)?.slots ?? [];
    const lineupIds = (teamId: string | undefined, slot: number) =>
      db.lineups
        .find((l) => l.tieId === tie.id && l.teamId === teamId)
        ?.slots.find((s) => s.slot === slot)?.playerIds ?? [];
    const players = (ids: string[]): LineupPlayer[] =>
      ids.flatMap((id) =>
        db.players
          .filter((p) => p.id === id)
          .map((p) => ({
            id: p.id,
            firstName: p.firstName,
            lastName: p.lastName,
            gender: p.gender,
          })),
      );
    const matches: TieMatch[] = db.matches
      .filter((m) => m.tieId === tie.id)
      .flatMap((match) => {
        const slot = slots.find((s) => s.slot === match.tieSlot);
        if (!slot) return [];
        const side = (published: string[] | null | undefined, teamId: string | undefined) =>
          players(
            tie.lineupsPublishedAt
              ? (published ?? [])
              : organizer
                ? lineupIds(teamId, slot.slot)
                : [],
          );
        return [
          {
            slot: slot.slot,
            discipline: slot.discipline,
            label: slot.label,
            match,
            playersA: side(match.playersA, tie.teamA?.id),
            playersB: side(match.playersB, tie.teamB?.id),
          },
        ];
      })
      .sort((a, b) => tie.order.indexOf(a.slot) - tie.order.indexOf(b.slot));
    return HttpResponse.json(matches);
  }),

  http.put('/api/ties/:tieId/order', async ({ params, request }) => {
    await delay();
    const viewer = accountFrom(request);
    if (!viewer) return problem(401, 'UNAUTHORIZED', 'Log in first');
    if (viewer.role !== 'ADMIN' && viewer.role !== 'ORGANIZER') {
      return problem(403, 'FORBIDDEN', 'Not allowed');
    }
    const tie = db.ties.find((t) => t.id === params.tieId);
    if (!tie) return problem(404, 'TIE_NOT_FOUND', 'Tie not found');
    const { relay, matches } = tieContext(tie);
    if (relay) return problem(409, 'TIE_ORDER_FIXED', 'A relay plays in the composition order');
    const body = (await request.json().catch(() => null)) as { slots?: unknown } | null;
    const slots = Array.isArray(body?.slots) ? (body.slots as number[]) : [];
    const { keep } = keptSlots(tie.order, matches);
    if (!validOrder(slots, tie.order, keep)) {
      return problem(400, 'INVALID_TIE_ORDER', 'Every match once, the started ones first', [
        { field: 'slots', message: 'invalid' },
      ]);
    }
    tie.order = slots;
    layOutTie(tie);
    return HttpResponse.json(tie);
  }),

  http.post('/api/ties/:tieId/walkover', async ({ params, request }) => {
    await delay();
    const found = organizerTie(request, params.tieId);
    if ('error' in found) return found.error;
    const { tie } = found;
    const { winner } = ((await request.json().catch(() => null)) ?? {}) as { winner?: unknown };
    if (winner !== 'A' && winner !== 'B') {
      return problem(400, 'VALIDATION_FAILED', 'The winner is A or B', [
        { field: 'winner', message: 'invalid' },
      ]);
    }
    if (tie.status === 'FINISHED') return problem(409, 'TIE_OVER', 'The tie is over');
    if (!tie.teamA || !tie.teamB) {
      return problem(409, 'MATCH_SIDES_INCOMPLETE', 'A team is not known yet');
    }
    const now = new Date().toISOString();
    for (const slot of tie.order) {
      syncRelay(tie);
      const match = tieMatches(tie).find((m) => m.tieSlot === slot);
      if (!match || ['FINISHED', 'WALKOVER', 'CANCELLED'].includes(match.status)) continue;
      Object.assign(match, {
        status: 'WALKOVER',
        winner,
        outcome: 'WALKOVER',
        courtId: null,
        endedAt: now,
        updatedAt: now,
        stateVersion: match.stateVersion + 1,
      });
    }
    tie.outcome = 'WALKOVER';
    tie.winner = winner;
    refreshTie(tie);
    return HttpResponse.json(tie);
  }),

  http.post('/api/ties/:tieId/decide', async ({ params, request }) => {
    await delay();
    const found = organizerTie(request, params.tieId);
    if ('error' in found) return found.error;
    const { tie } = found;
    const { winner } = ((await request.json().catch(() => null)) ?? {}) as { winner?: unknown };
    if (winner !== 'A' && winner !== 'B') {
      return problem(400, 'VALIDATION_FAILED', 'The winner is A or B', [
        { field: 'winner', message: 'invalid' },
      ]);
    }
    if (tie.status !== 'LEVEL') return problem(409, 'TIE_NOT_LEVEL', 'The tie is not level');
    tie.outcome = 'DECIDED';
    tie.winner = winner;
    refreshTie(tie);
    return HttpResponse.json(tie);
  }),
];

function organizerTie(request: Request, tieId: unknown): { tie: Tie } | { error: Response } {
  const viewer = accountFrom(request);
  if (!viewer) return { error: problem(401, 'UNAUTHORIZED', 'Log in first') };
  if (viewer.role !== 'ADMIN' && viewer.role !== 'ORGANIZER') {
    return { error: problem(403, 'FORBIDDEN', 'Not allowed') };
  }
  const tie = db.ties.find((t) => t.id === tieId);
  if (!tie) return { error: problem(404, 'TIE_NOT_FOUND', 'Tie not found') };
  return { tie };
}
