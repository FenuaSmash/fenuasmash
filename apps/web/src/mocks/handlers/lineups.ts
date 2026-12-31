import { delay, http, HttpResponse } from 'msw';
import type {
  CurrentUser,
  Lineup,
  LineupIssue,
  LineupPlayer,
  LineupRequest,
  Tie,
  UpdateTieRequest,
} from '@/api/models';
import { PLANNABLE } from '@/features/schedule/planner';
import { layTie, slotPlayers } from '@/features/schedule/tie-planner';
import { captainLock, lineupIssues, type SlotChoice } from '@/features/teams/lineup';
import { db } from '../data';
import type { LineupRecord } from '../team-tournament';
import { refreshTie } from '../tie-results';
import { layOutTie, proposeTieOrder, tieContext } from '../tie-schedule';
import { accountFrom } from './auth';
import { eventTeams } from './teams';
import { problem } from './utils';

const OPEN_MATCH = ['SCHEDULED', 'READY'];

const rulesOf = (tie: Tie) => db.teamRules.find((r) => r.tournamentId === tie.tournamentId);
const recordOf = (tieId: string, teamId: string) =>
  db.lineups.find((l) => l.tieId === tieId && l.teamId === teamId);

const lineupPlayer = (id: string): LineupPlayer[] =>
  db.players
    .filter((p) => p.id === id)
    .map((p) => ({ id: p.id, firstName: p.firstName, lastName: p.lastName, gender: p.gender }));

function toLineup(record: LineupRecord, tie: Tie): Lineup {
  return {
    tieId: record.tieId,
    teamId: record.teamId,
    status: record.status,
    slots: (rulesOf(tie)?.slots ?? []).map((slot) => ({
      ...slot,
      players: (record.slots.find((s) => s.slot === slot.slot)?.playerIds ?? []).flatMap(
        lineupPlayer,
      ),
    })),
    submittedAt: record.submittedAt,
    reviewedAt: record.reviewedAt,
    rejectionReason: record.rejectionReason,
    reopenedUntil: record.reopenedUntil,
    updatedBy: record.updatedBy,
  };
}

function syncTie(tie: Tie) {
  tie.lineupA = tie.teamA ? (recordOf(tie.id, tie.teamA.id)?.status ?? null) : null;
  tie.lineupB = tie.teamB ? (recordOf(tie.id, tie.teamB.id)?.status ?? null) : null;
}

function placePlayers(tie: Tie) {
  for (const match of db.matches.filter((m) => m.tieId === tie.id)) {
    if (!OPEN_MATCH.includes(match.status)) continue;
    const players = (teamId: string | undefined) =>
      (teamId &&
        recordOf(tie.id, teamId)?.slots.find((s) => s.slot === match.tieSlot)?.playerIds) ||
      [];
    match.playersA = players(tie.teamA?.id);
    match.playersB = players(tie.teamB?.id);
    if (match.status === 'SCHEDULED' && match.sideA && match.sideB) match.status = 'READY';
    match.updatedAt = new Date().toISOString();
  }
  refreshTie(tie, false);
  layOutTie(tie);
}

function slotTaken(tie: Tie, start: number, courtIds: string[]) {
  const { matches, duration } = tieContext(tie);
  return layTie(tie, start, courtIds, matches, slotPlayers(matches), duration).some((p) => {
    const from = Date.parse(p.plannedStartAt);
    return db.matches.some(
      (m) =>
        m.tieId !== tie.id &&
        m.plannedStartAt &&
        m.plannedCourtId === p.plannedCourtId &&
        Math.abs(Date.parse(m.plannedStartAt) - from) < duration,
    );
  });
}

function checkLineup(tie: Tie, teamId: string, slots: SlotChoice[]): LineupIssue[] {
  const rules = rulesOf(tie);
  const team = eventTeams(tie.eventId).find((t) => t.id === teamId);
  const record = db.teams.find((t) => t.id === teamId);
  if (!rules || !team || !record) return [];
  const roster = record.playerIds.flatMap((id) => db.players.filter((p) => p.id === id));
  return [...team.issues, ...lineupIssues(rules, roster, slots, { complete: true })];
}

const invalidLineup = (issues: LineupIssue[]) =>
  HttpResponse.json(
    { code: 'INVALID_LINEUP', detail: 'The line-up breaks the rules', status: 400, issues },
    { status: 400 },
  );

type Found =
  | { error: Response }
  | { error: null; tie: Tie; teamId: string; viewer: CurrentUser; captain: boolean };

function find(request: Request, params: Record<string, unknown>, organizerOnly = false): Found {
  const viewer = accountFrom(request);
  if (!viewer) return { error: problem(401, 'UNAUTHORIZED', 'Log in first') };
  if (viewer.role === 'CLUB') return { error: problem(403, 'FORBIDDEN', 'Not allowed') };
  const captain = viewer.role === 'TEAM_MANAGER';
  if (captain && organizerOnly) return { error: problem(403, 'FORBIDDEN', 'Not allowed') };
  const tie = db.ties.find((t) => t.id === params.tieId);
  if (!tie) return { error: problem(404, 'TIE_NOT_FOUND', 'Tie not found') };
  const teamId = String(params.teamId ?? '');
  if (teamId && tie.teamA?.id !== teamId && tie.teamB?.id !== teamId) {
    return { error: problem(404, 'TEAM_NOT_FOUND', 'The team does not play this tie') };
  }
  return { error: null, tie, teamId, viewer, captain };
}

const managesTeam = (viewer: CurrentUser, teamId: string) =>
  db.teams.some((t) => t.id === teamId && t.managerAccountId === viewer.id);

export const lineupHandlers = [
  http.get('/api/ties/:tieId/lineups/:teamId', async ({ params, request }) => {
    await delay();
    const found = find(request, params);
    if (found.error) return found.error;
    const { tie, teamId, viewer, captain } = found;
    if (captain && !managesTeam(viewer, teamId)) {
      const other = tie.teamA?.id === teamId ? tie.teamB?.id : tie.teamA?.id;
      if (!other || !managesTeam(viewer, other)) {
        return problem(403, 'NOT_TEAM_MANAGER', 'Not the captain of this team');
      }
      if (!tie.lineupsPublishedAt) {
        return problem(403, 'LINEUP_HIDDEN', 'The line-ups are not published yet');
      }
    }
    const record = recordOf(tie.id, teamId);
    if (!record) return problem(404, 'LINEUP_NOT_FOUND', 'No line-up yet');
    return HttpResponse.json(toLineup(record, tie));
  }),

  http.put('/api/ties/:tieId/lineups/:teamId', async ({ params, request }) => {
    await delay();
    const found = find(request, params);
    if (found.error) return found.error;
    const { tie, teamId, viewer, captain } = found;
    if (captain && !managesTeam(viewer, teamId)) {
      return problem(403, 'NOT_TEAM_MANAGER', 'Not the captain of this team');
    }
    if (tie.status === 'FINISHED') return problem(409, 'TIE_OVER', 'The tie is over');
    const body = (await request.json()) as LineupRequest;
    const slots: SlotChoice[] = Array.isArray(body.slots)
      ? body.slots.map((s) => ({ slot: s.slot, playerIds: s.playerIds ?? [] }))
      : [];
    if (new Set(slots.map((s) => s.slot)).size !== slots.length) {
      return problem(400, 'DUPLICATE_SLOT', 'A match appears twice');
    }
    const record = recordOf(tie.id, teamId);
    if (captain) {
      const lock = captainLock(tie, record ?? null, Date.now());
      if (lock === 'PUBLISHED') return problem(409, 'LINEUPS_PUBLISHED', 'Already published');
      if (lock === 'VALIDATED') {
        return problem(409, 'LINEUP_ALREADY_VALIDATED', 'Validated by the organizer');
      }
      if (lock === 'DEADLINE_PASSED') {
        return problem(409, 'LINEUP_DEADLINE_PASSED', 'The deadline has passed');
      }
    } else if (
      tieContext(tie).relay &&
      db.matches.some((m) => m.tieId === tie.id && !OPEN_MATCH.includes(m.status))
    ) {
      return problem(409, 'TIE_STARTED', 'A relay line-up is locked once the tie starts');
    } else if (record) {
      const started = db.matches.some((m) => {
        if (m.tieId !== tie.id || OPEN_MATCH.includes(m.status)) return false;
        const before = record.slots.find((s) => s.slot === m.tieSlot)?.playerIds ?? [];
        const after = slots.find((s) => s.slot === m.tieSlot)?.playerIds ?? [];
        return before.join() !== after.join();
      });
      if (started) return problem(409, 'MATCH_ALREADY_STARTED', 'A changed match was called');
    }
    const submit = body.submit !== false;
    if (submit) {
      const issues = checkLineup(tie, teamId, slots);
      if (issues.length > 0) return invalidLineup(issues);
    }
    const now = new Date().toISOString();
    const next: LineupRecord = {
      tieId: tie.id,
      teamId,
      status: !submit ? 'DRAFT' : captain ? 'SUBMITTED' : 'VALIDATED',
      slots,
      submittedAt: submit ? now : (record?.submittedAt ?? null),
      reviewedAt: submit && !captain ? now : null,
      rejectionReason: null,
      reopenedUntil: record?.reopenedUntil ?? null,
      updatedBy: captain ? 'CAPTAIN' : 'ORGANIZER',
    };
    db.lineups = [...db.lineups.filter((l) => l !== record), next];
    syncTie(tie);
    if (tie.lineupsPublishedAt) placePlayers(tie);
    return HttpResponse.json(toLineup(next, tie));
  }),

  http.post('/api/ties/:tieId/lineups/:teamId/validate', async ({ params, request }) => {
    await delay();
    const found = find(request, params, true);
    if (found.error) return found.error;
    const { tie, teamId } = found;
    const record = recordOf(tie.id, teamId);
    if (!record) return problem(404, 'LINEUP_NOT_FOUND', 'No line-up yet');
    if (record.status === 'VALIDATED') {
      return problem(409, 'LINEUP_ALREADY_VALIDATED', 'Already validated');
    }
    if (record.status !== 'SUBMITTED') {
      return problem(409, 'LINEUP_NOT_SUBMITTED', 'The captain has not sent it');
    }
    const issues = checkLineup(tie, teamId, record.slots);
    if (issues.length > 0) return invalidLineup(issues);
    record.status = 'VALIDATED';
    record.reviewedAt = new Date().toISOString();
    syncTie(tie);
    return HttpResponse.json(toLineup(record, tie));
  }),

  http.post('/api/ties/:tieId/lineups/:teamId/reject', async ({ params, request }) => {
    await delay();
    const found = find(request, params, true);
    if (found.error) return found.error;
    const { tie, teamId } = found;
    const record = recordOf(tie.id, teamId);
    if (!record) return problem(404, 'LINEUP_NOT_FOUND', 'No line-up yet');
    if (tie.lineupsPublishedAt) return problem(409, 'LINEUPS_PUBLISHED', 'Already published');
    if (record.status !== 'SUBMITTED' && record.status !== 'VALIDATED') {
      return problem(409, 'LINEUP_NOT_SUBMITTED', 'The captain has not sent it');
    }
    const { reason } = (await request.json()) as { reason?: string };
    if (!reason?.trim() || reason.length > 500) {
      return problem(400, 'VALIDATION_FAILED', 'A reason is needed', [
        { field: 'reason', message: 'invalid' },
      ]);
    }
    record.status = 'REJECTED';
    record.rejectionReason = reason.trim();
    record.reviewedAt = new Date().toISOString();
    syncTie(tie);
    return HttpResponse.json(toLineup(record, tie));
  }),

  http.post('/api/ties/:tieId/lineups/:teamId/reopen', async ({ params, request }) => {
    await delay();
    const found = find(request, params, true);
    if (found.error) return found.error;
    const { tie, teamId } = found;
    if (tie.lineupsPublishedAt) return problem(409, 'LINEUPS_PUBLISHED', 'Already published');
    const { until } = (await request.json()) as { until?: string | null };
    const time = until ? Date.parse(until) : null;
    const tooLate = time !== null && tie.startsAt !== null && time > Date.parse(tie.startsAt);
    if (until !== null && (time === null || Number.isNaN(time) || time <= Date.now() || tooLate)) {
      return problem(400, 'VALIDATION_FAILED', 'In the future, before the start of the tie', [
        { field: 'until', message: 'invalid' },
      ]);
    }
    let record = recordOf(tie.id, teamId);
    if (!record) {
      record = {
        tieId: tie.id,
        teamId,
        status: 'DRAFT',
        slots: [],
        submittedAt: null,
        reviewedAt: null,
        rejectionReason: null,
        reopenedUntil: null,
        updatedBy: 'ORGANIZER',
      };
      db.lineups = [...db.lineups, record];
    }
    record.reopenedUntil = until ?? null;
    if (until && record.status === 'VALIDATED') record.status = 'SUBMITTED';
    syncTie(tie);
    return HttpResponse.json(toLineup(record, tie));
  }),

  http.post('/api/ties/:tieId/publish-lineups', async ({ params, request }) => {
    await delay();
    const found = find(request, params, true);
    if (found.error) return found.error;
    const { tie } = found;
    const both = [tie.lineupA, tie.lineupB];
    if (!both.every((s) => s === 'VALIDATED')) {
      return problem(409, 'LINEUPS_NOT_VALIDATED', 'Both line-ups must be validated');
    }
    tie.lineupsPublishedAt = new Date().toISOString();
    placePlayers(tie);
    proposeTieOrder(tie);
    layOutTie(tie);
    return HttpResponse.json(tie);
  }),

  http.patch('/api/ties/:tieId', async ({ params, request }) => {
    await delay();
    const found = find(request, params, true);
    if (found.error) return found.error;
    const { tie } = found;
    const body = (await request.json()) as UpdateTieRequest;
    const time = body.startsAt === undefined ? null : Date.parse(body.startsAt);
    if (time !== null && Number.isNaN(time)) {
      return problem(400, 'VALIDATION_FAILED', 'Invalid start', [
        { field: 'startsAt', message: 'invalid' },
      ]);
    }
    const { courts, courtCount } = tieContext(tie);
    const courtIds = body.plannedCourtIds;
    if (courtIds !== undefined) {
      const limit = tieContext({ ...tie, maxCourts: body.maxCourts ?? tie.maxCourts }).courtCount;
      if (
        !Array.isArray(courtIds) ||
        courtIds.length === 0 ||
        courtIds.length > Math.max(limit, courtCount) ||
        new Set(courtIds).size !== courtIds.length
      ) {
        return problem(400, 'VALIDATION_FAILED', 'Invalid courts', [
          { field: 'plannedCourtIds', message: 'invalid' },
        ]);
      }
      const chosen = courtIds.map((id) => courts.find((c) => c.id === id));
      if (chosen.some((c) => !c)) return problem(404, 'COURT_NOT_FOUND', 'Court not found');
      if (chosen.some((c) => !c?.active)) {
        return problem(409, 'COURT_INACTIVE', 'The court is disabled');
      }
    }
    const moving = time !== null || courtIds !== undefined;
    if (moving && db.matches.some((m) => m.tieId === tie.id && !PLANNABLE.includes(m.status))) {
      return problem(409, 'TIE_STARTED', 'A match of the tie is on a court or over');
    }
    const start = time ?? (tie.startsAt ? Date.parse(tie.startsAt) : null);
    const nextCourts = courtIds ?? tie.plannedCourtIds;
    if (moving && start !== null && nextCourts.length > 0 && slotTaken(tie, start, nextCourts)) {
      return problem(409, 'COURTS_TAKEN', 'Another match is planned on these courts');
    }
    if (time !== null) {
      const minutes = rulesOf(tie)?.lineupDeadlineMinutes ?? 0;
      tie.startsAt = new Date(time).toISOString();
      tie.lineupDeadline = new Date(time - minutes * 60_000).toISOString();
    }
    if (courtIds !== undefined) tie.plannedCourtIds = courtIds;
    if (body.maxCourts !== undefined) tie.maxCourts = body.maxCourts;
    if (moving) layOutTie(tie);
    return HttpResponse.json(tie);
  }),
];
