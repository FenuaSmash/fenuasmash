import { delay, http, HttpResponse } from 'msw';
import type { Tie, TieMatch } from '@/api/models';
import { db } from '../data';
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

  http.get('/api/ties/:tieId/matches', async ({ params }) => {
    await delay();
    const tie = db.ties.find((t) => t.id === params.tieId);
    if (!tie) return problem(404, 'TIE_NOT_FOUND', 'Tie not found');
    const slots = db.teamRules.find((r) => r.tournamentId === tie.tournamentId)?.slots ?? [];
    const matches: TieMatch[] = db.matches
      .filter((m) => m.tieId === tie.id)
      .flatMap((match) => {
        const slot = slots.find((s) => s.slot === match.tieSlot);
        return slot
          ? [
              {
                slot: slot.slot,
                discipline: slot.discipline,
                label: slot.label,
                match,
                playersA: [],
                playersB: [],
              },
            ]
          : [];
      })
      .sort((a, b) => tie.order.indexOf(a.slot) - tie.order.indexOf(b.slot));
    return HttpResponse.json(matches);
  }),
];
