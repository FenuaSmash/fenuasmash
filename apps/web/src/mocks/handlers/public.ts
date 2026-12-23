import { delay, http, HttpResponse } from 'msw';
import type { PublicEntry } from '@/api/models';
import { db } from '../data';
import { problem } from './utils';

export const publicHandlers = [
  http.get('/api/tournaments/:tournamentId/entries', async ({ params }) => {
    await delay();
    if (!db.tournaments.some((t) => t.id === params.tournamentId)) {
      return problem(404, 'TOURNAMENT_NOT_FOUND', 'Tournament not found');
    }
    const entries: PublicEntry[] = db.registrations
      .filter((r) => r.tournamentId === params.tournamentId && r.status === 'CONFIRMED')
      .map((r) => ({
        registrationId: r.id,
        eventId: r.eventId,
        players: [r.player, ...(r.partner ? [r.partner] : [])].map((p) => ({
          firstName: p.firstName,
          lastName: p.lastName,
          clubName: p.clubName,
        })),
      }));
    return HttpResponse.json(entries);
  }),
];
