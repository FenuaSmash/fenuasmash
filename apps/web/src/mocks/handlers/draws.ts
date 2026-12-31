import { delay, http, HttpResponse } from 'msw';
import type { Draw, DrawSettings, DrawSlotRef } from '@/api/models';
import { DrawSettingsError, makeDraw, toDrawEntries } from '@/features/draw/algorithm';
import { generateEventMatches } from '@/features/schedule/generate';
import { teamStandings } from '@/features/teams/standings';
import { createTies, teamDrawEntries, teamRef } from '@/features/teams/ties';
import { db } from '../data';
import { nextNumber, stampMatches } from '../matches';
import { poolStandings } from '../standings';
import { eventTeams } from './teams';
import { problem } from './utils';

const findEvent = (id: unknown) => db.events.find((e) => e.id === id);
const findDraw = (eventId: unknown) => db.draws.find((d) => d.eventId === eventId);
const drawNotFound = () => problem(404, 'DRAW_NOT_FOUND', 'No draw for this event');
const published = () => problem(409, 'DRAW_PUBLISHED', 'The draw is published');

export const isDrawPublished = (eventId: string) => findDraw(eventId)?.status === 'PUBLISHED';

function swapSlots(draw: Draw, a: DrawSlotRef, b: DrawSlotRef) {
  if ('pool' in a && 'pool' in b) {
    const poolA = draw.pools.find((p) => p.name === a.pool);
    const poolB = draw.pools.find((p) => p.name === b.pool);
    const entryA = poolA?.entries.at(a.index);
    const entryB = poolB?.entries.at(b.index);
    if (!poolA || !poolB || !entryA || !entryB) return false;
    poolA.entries[a.index] = entryB;
    poolB.entries[b.index] = entryA;
    return true;
  }
  if ('position' in a && 'position' in b && draw.bracket) {
    const slotA = draw.bracket.slots.find((s) => s.position === a.position);
    const slotB = draw.bracket.slots.find((s) => s.position === b.position);
    if (!slotA || !slotB || slotA.bye || slotB.bye) return false;
    [slotA.entry, slotB.entry] = [slotB.entry, slotA.entry];
    [slotA.qualifier, slotB.qualifier] = [slotB.qualifier, slotA.qualifier];
    return true;
  }
  return false;
}

export const drawHandlers = [
  http.get('/api/events/:eventId/draw', async ({ params }) => {
    await delay();
    const draw = findDraw(params.eventId);
    return draw ? HttpResponse.json(draw) : drawNotFound();
  }),

  http.get('/api/events/:eventId/draw/standings', async ({ params, request }) => {
    await delay();
    const event = findEvent(params.eventId);
    if (!event) return problem(404, 'EVENT_NOT_FOUND', 'Event not found');
    const draw = findDraw(event.id);
    if (!draw) return drawNotFound();
    const tournament = db.tournaments.find((t) => t.id === event.tournamentId);
    const hidden =
      !request.headers.has('Authorization') &&
      tournament?.publicVisibility === 'AT_START' &&
      Date.now() < Date.parse(tournament.startsAt);
    if (hidden) return HttpResponse.json([]);
    if (tournament?.competitionType === 'TEAM') {
      const rules = db.teamRules.find((r) => r.tournamentId === tournament.id);
      return HttpResponse.json(
        teamStandings(
          draw,
          db.ties.filter((t) => t.eventId === event.id),
          rules?.tiePoints ?? { win: 3, draw: 2, loss: 1, forfeit: 0 },
          rules?.tieBreaks ?? [],
        ),
      );
    }
    return HttpResponse.json(poolStandings(draw, db.matches, tournament?.scoring));
  }),

  http.post('/api/events/:eventId/draw', async ({ params, request }) => {
    await delay(400);
    const event = findEvent(params.eventId);
    if (!event) return problem(404, 'EVENT_NOT_FOUND', 'Event not found');
    if (isDrawPublished(event.id)) return published();
    const tournament = db.tournaments.find((t) => t.id === event.tournamentId);
    const settings = (await request.json()) as DrawSettings;

    const teamEvent = tournament?.competitionType === 'TEAM';
    const registrations = db.registrations.filter((r) => r.eventId === event.id);
    const confirmed = registrations.filter((r) => r.status === 'CONFIRMED');
    const teams = teamEvent ? eventTeams(event.id) : [];
    const ranked = teamEvent ? teamDrawEntries(teams) : toDrawEntries(confirmed, event.discipline);
    const excluded = teamEvent
      ? teams.filter((t) => t.issues.length > 0).map((t) => t.id)
      : registrations.filter((r) => r.status !== 'CONFIRMED').map((r) => r.id);
    try {
      const plan = makeDraw({
        format: tournament?.drawFormat ?? 'POOLS_THEN_ELIMINATION',
        ranked,
        poolCount: settings.poolCount,
        qualifiersPerPool: settings.qualifiersPerPool,
        seedCount: settings.seedCount,
      });
      const draw: Draw = {
        eventId: event.id,
        status: 'DRAFT',
        seedCount: plan.seedCount,
        pools: plan.pools,
        bracket: plan.bracket,
        excludedRegistrationIds: excluded,
        createdAt: new Date().toISOString(),
        publishedAt: null,
      };
      db.draws = db.draws.filter((d) => d.eventId !== event.id);
      db.draws.push(draw);
      event.poolCount = plan.pools.length > 0 ? plan.pools.length : null;
      event.qualifiersPerPool =
        plan.bracket && plan.pools.length > 0 ? plan.pools[0].qualifiers : null;
      return HttpResponse.json(draw, { status: 201 });
    } catch (error) {
      if (error instanceof DrawSettingsError) return problem(400, error.code, error.message);
      throw error;
    }
  }),

  http.post('/api/events/:eventId/draw/swap', async ({ params, request }) => {
    await delay();
    const draw = findDraw(params.eventId);
    if (!draw) return drawNotFound();
    if (draw.status === 'PUBLISHED') return published();
    const { a, b } = (await request.json()) as { a: DrawSlotRef; b: DrawSlotRef };
    if (!swapSlots(draw, a, b))
      return problem(400, 'INVALID_SWAP', 'These two places cannot be swapped');
    return HttpResponse.json(draw);
  }),

  http.post('/api/events/:eventId/draw/publish', async ({ params }) => {
    await delay();
    const draw = findDraw(params.eventId);
    if (!draw) return drawNotFound();
    draw.status = 'PUBLISHED';
    draw.publishedAt = new Date().toISOString();
    const event = db.events.find((e) => e.id === draw.eventId);
    const tournament = db.tournaments.find((t) => t.id === event?.tournamentId);
    if (event && tournament?.competitionType === 'TEAM') {
      if (!db.ties.some((t) => t.eventId === event.id)) {
        const rules = db.teamRules.find((r) => r.tournamentId === tournament.id);
        const { ties, matches } = createTies({
          event,
          draw,
          slots: rules?.slots ?? [],
          teams: new Map(eventTeams(event.id).map((t) => [t.id, teamRef(t)])),
          firstTieNumber:
            Math.max(
              0,
              ...db.ties.filter((t) => t.tournamentId === tournament.id).map((t) => t.number ?? 0),
            ) + 1,
          firstMatchNumber: nextNumber(db.matches, tournament.id),
          newId: () => crypto.randomUUID(),
          now: draw.publishedAt,
        });
        db.ties.push(...ties);
        db.matches.push(...matches);
      }
    } else if (event && !db.matches.some((m) => m.eventId === event.id && m.phase)) {
      const generated = generateEventMatches(
        event,
        draw,
        nextNumber(db.matches, event.tournamentId),
        () => crypto.randomUUID(),
      );
      db.matches.push(...stampMatches(generated));
    }
    return HttpResponse.json(draw);
  }),

  http.delete('/api/events/:eventId/draw', async ({ params }) => {
    await delay();
    const draw = findDraw(params.eventId);
    if (!draw) return drawNotFound();
    if (draw.status === 'PUBLISHED') return published();
    db.draws = db.draws.filter((d) => d !== draw);
    return new HttpResponse(null, { status: 204 });
  }),
];
