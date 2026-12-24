import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import type { Court, CourtAssignment, Match, MatchStatus } from '@/api/models';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { useEvents } from '@/features/events/api';
import {
  useAssignCourt,
  useChangeMatchStatus,
  useCourtAssignments,
  useCreateMatch,
  useTournamentMatches,
  useUpdateOfficials,
} from '@/features/matches/api';
import {
  awaitingScore,
  buildPlayerIndex,
  matchesToPlay,
  playsElsewhere,
} from '@/features/matches/board';
import { AwaitingScores } from '@/features/matches/components/AwaitingScores';
import { CourtTile } from '@/features/matches/components/CourtTile';
import { CreateMatchForm } from '@/features/matches/components/CreateMatchForm';
import { MatchesToPlay } from '@/features/matches/components/MatchesToPlay';
import { MatchList } from '@/features/matches/components/MatchList';
import { MatchSides } from '@/features/matches/components/MatchSides';
import type { ResultInput } from '@/features/matches/components/ResultForm';
import { DEFAULT_SCORING } from '@/features/matches/scoring';
import { DEFAULT_WARMUP_MINUTES, LIVE_REFRESH_MS } from '@/features/matches/status';
import { useMatchLabels } from '@/features/matches/use-match-labels';
import { useTournamentRegistrations } from '@/features/registrations/api';
import { useTournament } from '@/features/tournaments/api';
import { SCHEDULE_DEFAULTS } from '@/features/tournaments/schedule-settings';
import { useErrorMessage } from '@/lib/use-error-message';
import { useNow } from '@/lib/use-now';

type Replacement = { match: Match; court: Court; current: Match };

export function MatchesPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { tournamentId = '' } = useParams();
  const now = useNow(15_000);
  const [selected, setSelected] = useState<Match | null>(null);
  const [dragged, setDragged] = useState<Match | null>(null);
  const [replacement, setReplacement] = useState<Replacement | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  const labels = useMatchLabels(tournamentId);
  const tournament = useTournament(tournamentId);
  const events = useEvents(tournamentId);
  const registrations = useTournamentRegistrations(tournamentId);
  const assignments = useCourtAssignments(tournamentId);
  const matches = useTournamentMatches(tournamentId);
  const assign = useAssignCourt(tournamentId);
  const changeStatus = useChangeMatchStatus(tournamentId);
  const createMatch = useCreateMatch(tournamentId);
  const updateOfficials = useUpdateOfficials(tournamentId);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
  );

  const rest = tournament.data?.minimumRestMinutes ?? SCHEDULE_DEFAULTS.minimumRestMinutes;
  const warmupMinutes = tournament.data?.warmupMinutes ?? DEFAULT_WARMUP_MINUTES;
  const players = useMemo(
    () => buildPlayerIndex(registrations.data ?? [], matches.data ?? [], rest, now),
    [registrations.data, matches.data, rest, now],
  );

  useEffect(() => {
    if (!selected) return;
    const clear = (e: KeyboardEvent) => e.key === 'Escape' && setSelected(null);
    window.addEventListener('keydown', clear);
    return () => window.removeEventListener('keydown', clear);
  }, [selected]);

  const pending = assign.isPending || changeStatus.isPending || updateOfficials.isPending;
  const actionError = assign.error ?? changeStatus.error ?? updateOfficials.error;

  const resetErrors = () => {
    setBlocked(false);
    assign.reset();
    changeStatus.reset();
    updateOfficials.reset();
  };

  const callOn = (match: Match, { court, match: current }: CourtAssignment) => {
    setSelected(null);
    if (!court.active || current?.id === match.id) return;
    resetErrors();
    if (playsElsewhere(match, court.id, players, matches.data ?? [])) {
      setBlocked(true);
      return;
    }
    if (current === null) {
      assign.mutate({ match, courtId: court.id });
    } else if (match.status === 'READY') {
      setReplacement({ match, court, current });
    }
  };

  const confirmReplacement = () => {
    if (!replacement) return;
    const { match, court, current } = replacement;
    changeStatus
      .mutateAsync({ match: current, status: 'AWAITING_SCORE', winner: null, outcome: null })
      .then(() => assign.mutateAsync({ match, courtId: court.id }))
      .catch(() => undefined)
      .finally(() => setReplacement(null));
  };

  const setStatus = (match: Match, status: MatchStatus, result?: ResultInput) => {
    resetErrors();
    changeStatus.mutate({
      match,
      status,
      winner: result?.winner ?? null,
      outcome: result?.outcome ?? null,
    });
  };

  const saveOfficials = (
    match: Match,
    officials: { umpire: string | null; serviceJudge: string | null },
  ) => {
    resetErrors();
    updateOfficials.mutate({ match, ...officials }, { onSuccess: () => setEditing(null) });
  };

  const number = (match: Match) =>
    match.number != null
      ? t('schedule.labels.number', { number: match.number })
      : `${labels.side(match, 'A')?.name ?? '?'} ${t('matches.versus')} ${labels.side(match, 'B')?.name ?? '?'}`;

  const courtNumber = (id: string | number | undefined) =>
    assignments.data?.find((a) => a.court.id === id)?.court.number ?? '';

  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      t('matches.board.dnd.start', { match: number(active.data.current?.match as Match) }),
    onDragOver: ({ active, over }) =>
      over
        ? t('matches.board.dnd.over', {
            match: number(active.data.current?.match as Match),
            court: courtNumber(over.id),
          })
        : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? t('matches.board.dnd.end', {
            match: number(active.data.current?.match as Match),
            court: courtNumber(over.id),
          })
        : t('matches.board.dnd.cancel'),
    onDragCancel: () => t('matches.board.dnd.cancel'),
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragged(null);
    const match = active.data.current?.match as Match | undefined;
    const assignment = over?.data.current?.assignment as CourtAssignment | undefined;
    if (match && assignment) callOn(match, assignment);
  };

  if (assignments.isPending || matches.isPending) {
    return <p className="text-sable-600">{t('common.loading')}</p>;
  }
  if (assignments.isError) return <ErrorMessage>{errorMessage(assignments.error)}</ErrorMessage>;
  if (matches.isError) return <ErrorMessage>{errorMessage(matches.error)}</ErrorMessage>;

  const toPlay = matchesToPlay(matches.data);
  const toScore = awaitingScore(matches.data);
  const rules = tournament.data?.scoring ?? DEFAULT_SCORING;
  const courtOf = (matchId: string) =>
    labels.court(matches.data.find((m) => m.id === matchId)?.courtId ?? null);

  return (
    <DndContext
      sensors={sensors}
      accessibility={{ announcements }}
      onDragStart={({ active }) => setDragged((active.data.current?.match as Match) ?? null)}
      onDragCancel={() => setDragged(null)}
      onDragEnd={onDragEnd}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold">{t('matches.title')}</h2>
            <p className="text-sable-600 text-sm">{t('matches.hint')}</p>
          </div>
          <p className="text-sable-500 text-xs">
            {t('matches.liveHint', { seconds: LIVE_REFRESH_MS / 1000 })}
          </p>
        </div>

        {actionError && <ErrorMessage>{errorMessage(actionError)}</ErrorMessage>}
        {blocked && <ErrorMessage>{t('apiErrors.SIDE_ON_ANOTHER_COURT')}</ErrorMessage>}

        <div aria-live="polite">
          {selected && (
            <div className="bg-lagon-50 border-lagon-200 flex flex-wrap items-center justify-between gap-2 rounded-md border px-4 py-2 text-sm">
              <span>{t('matches.pickCourt', { sides: number(selected) })}</span>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-lagon-700 hover:underline"
              >
                {t('common.cancel')}
              </button>
            </div>
          )}
        </div>

        <section className="space-y-3">
          <h3 className="font-display text-base font-semibold">{t('matches.courtsTitle')}</h3>
          {assignments.data.length === 0 ? (
            <p className="text-sable-600 rounded-lg bg-white p-6 text-center text-sm shadow-sm">
              {t('tablets.noCourts')}
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {assignments.data.map((assignment) => (
                <CourtTile
                  key={assignment.court.id}
                  assignment={assignment}
                  labels={labels}
                  warmupMinutes={warmupMinutes}
                  selected={selected}
                  pending={pending}
                  editing={assignment.match !== null && editing === assignment.match.id}
                  onTarget={() => selected && callOn(selected, assignment)}
                  onStatus={setStatus}
                  onMove={setSelected}
                  onEdit={(match) => setEditing(match?.id ?? null)}
                  onOfficials={saveOfficials}
                />
              ))}
            </ul>
          )}
        </section>

        {toScore.length > 0 && (
          <section className="space-y-3">
            <h3 className="font-display text-base font-semibold">
              {t('matches.board.toScoreTitle', { count: toScore.length })}
            </h3>
            <AwaitingScores
              matches={toScore}
              labels={labels}
              rules={rules}
              pending={changeStatus.isPending}
              error={null}
              onSubmit={(match, result, done) => {
                resetErrors();
                changeStatus.mutate({ match, status: 'FINISHED', ...result }, { onSuccess: done });
              }}
            />
          </section>
        )}

        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h3 className="font-display text-base font-semibold">
              {t('matches.board.toPlayTitle', { count: toPlay.length })}
            </h3>
            <p className="text-sable-600 flex flex-wrap gap-x-3 text-xs">
              <span className="text-lagon-700 font-medium">{t('matches.board.legend.ready')}</span>
              <span className="text-hibiscus-700 font-medium">
                {t('matches.board.legend.resting')}
              </span>
              <span className="text-sable-900 font-medium">{t('matches.board.legend.other')}</span>
            </p>
          </div>
          <MatchesToPlay
            matches={toPlay}
            labels={labels}
            players={players}
            courtOf={courtOf}
            selectedId={selected?.id ?? null}
            editingId={editing}
            pending={pending}
            onSelect={setSelected}
            onEdit={(match) => setEditing(match?.id ?? null)}
            onOfficials={saveOfficials}
          />
        </section>

        {events.data && registrations.data && events.data.length > 0 && (
          <CreateMatchForm
            events={events.data}
            registrations={registrations.data}
            pending={createMatch.isPending}
            error={createMatch.error ? errorMessage(createMatch.error) : null}
            onSubmit={(input) => createMatch.mutate(input)}
          />
        )}

        <MatchList
          matches={matches.data}
          events={events.data ?? []}
          labels={labels}
          rules={rules}
          pending={pending}
          onStatus={setStatus}
        />
      </div>

      <DragOverlay dropAnimation={null}>
        {dragged && (
          <div className="border-lagon-400 w-72 cursor-grabbing rounded-lg border-2 bg-white px-3 py-2 shadow-xl">
            <p className="text-sable-800 text-xs font-medium">{number(dragged)}</p>
            <MatchSides match={dragged} labels={labels} />
          </div>
        )}
      </DragOverlay>

      <ConfirmDialog
        open={replacement !== null}
        title={t('matches.board.occupied.title', {
          court: replacement?.court.number ?? '',
        })}
        confirmLabel={t('matches.board.occupied.confirm')}
        pending={pending}
        onConfirm={confirmReplacement}
        onCancel={() => setReplacement(null)}
      >
        {replacement && (
          <p>
            {t('matches.board.occupied.text', {
              current: number(replacement.current),
              next: number(replacement.match),
            })}
          </p>
        )}
      </ConfirmDialog>
    </DndContext>
  );
}
