import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react';
import { useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import { snapCenterToCursor } from '@dnd-kit/modifiers';
import type { Court, CourtAssignment, Match } from '@/api/models';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { useEvents } from '@/features/events/api';
import {
  useAssignCourt,
  useChangeMatchStatus,
  useCourtAssignments,
  useCreateMatch,
  useTournamentMatches,
} from '@/features/matches/api';
import {
  awaitingScore,
  buildPlayerIndex,
  canCall,
  matchesToPlay,
  playerAlerts,
  type PlayerAlert,
} from '@/features/matches/board';
import { AwaitingScores } from '@/features/matches/components/AwaitingScores';
import { CourtTile } from '@/features/matches/components/CourtTile';
import { CreateMatchForm } from '@/features/matches/components/CreateMatchForm';
import {
  MatchActionDialog,
  type PendingAction,
} from '@/features/matches/components/MatchActionDialog';
import { MatchesToPlay } from '@/features/matches/components/MatchesToPlay';
import { MatchList } from '@/features/matches/components/MatchList';
import { MatchMenu } from '@/features/matches/components/MatchMenu';
import { MatchSides } from '@/features/matches/components/MatchSides';
import {
  anchorOf,
  CONFIRMED_ACTIONS,
  menuActions,
  type MatchAction,
  type MenuAnchor,
  type MenuPlace,
} from '@/features/matches/match-menu';
import { DEFAULT_SCORING } from '@/features/matches/scoring';
import { DEFAULT_WARMUP_MINUTES, LIVE_REFRESH_MS, ON_COURT } from '@/features/matches/status';
import { useMatchLabels } from '@/features/matches/use-match-labels';
import { playerName } from '@/features/registrations/format';
import { useTournamentRegistrations } from '@/features/registrations/api';
import { useTournamentTies } from '@/features/teams/lineups-api';
import { useTeamPlayers } from '@/features/teams/use-team-players';
import { useTournament } from '@/features/tournaments/api';
import { SCHEDULE_DEFAULTS } from '@/features/tournaments/schedule-settings';
import { formatTime } from '@/lib/dates';
import { useErrorMessage } from '@/lib/use-error-message';
import { useNow } from '@/lib/use-now';

type CallRequest = { match: Match; court: Court; current: Match | null; resting: PlayerAlert[] };
type OpenMenu = { match: Match; actions: MatchAction[]; anchor: MenuAnchor };

export function MatchesPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { tournamentId = '' } = useParams();
  const now = useNow(15_000);
  const [selected, setSelected] = useState<Match | null>(null);
  const [dragged, setDragged] = useState<Match | null>(null);
  const [call, setCall] = useState<CallRequest | null>(null);
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [action, setAction] = useState<PendingAction | null>(null);
  const [correcting, setCorrecting] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const labels = useMatchLabels(tournamentId);
  const tournament = useTournament(tournamentId);
  const events = useEvents(tournamentId);
  const registrations = useTournamentRegistrations(tournamentId);
  const assignments = useCourtAssignments(tournamentId);
  const matches = useTournamentMatches(tournamentId);
  const assign = useAssignCourt(tournamentId);
  const changeStatus = useChangeMatchStatus(tournamentId);
  const createMatch = useCreateMatch(tournamentId);
  const teamCompetition = tournament.data?.competitionType === 'TEAM';
  const ties = useTournamentTies(tournamentId, teamCompetition);
  const lineupPlayers = useTeamPlayers(tournamentId, teamCompetition);
  const tieOf = (match: Match | null) =>
    (match?.tieId && ties.data?.find((tie) => tie.id === match.tieId)) || null;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  const rest = tournament.data?.minimumRestMinutes ?? SCHEDULE_DEFAULTS.minimumRestMinutes;
  const warmupMinutes = tournament.data?.warmupMinutes ?? DEFAULT_WARMUP_MINUTES;
  const players = useMemo(
    () => buildPlayerIndex(registrations.data ?? [], matches.data ?? [], rest, now, lineupPlayers),
    [registrations.data, matches.data, rest, now, lineupPlayers],
  );

  useEffect(() => {
    if (!selected) return;
    const clear = (e: KeyboardEvent) => e.key === 'Escape' && setSelected(null);
    window.addEventListener('keydown', clear);
    return () => window.removeEventListener('keydown', clear);
  }, [selected]);

  const closeMenu = useCallback(() => setMenu(null), []);
  const pending = assign.isPending || changeStatus.isPending;
  const actionError = assign.error ?? changeStatus.error;

  const resetErrors = () => {
    assign.reset();
    changeStatus.reset();
  };

  const callOn = (match: Match, { court, match: current }: CourtAssignment) => {
    setSelected(null);
    setNotice(null);
    if (!court.active || current?.id === match.id) return;
    if (ON_COURT.includes(match.status)) {
      resetErrors();
      if (current !== null) setNotice(t('matches.board.moveToFreeCourt'));
      else assign.mutate({ match, courtId: court.id });
      return;
    }
    const alerts = playerAlerts(match, players);
    if (alerts.busy.length > 0) return;
    if (current !== null && match.status !== 'READY') return;
    resetErrors();
    if (current === null && alerts.resting.length === 0) {
      assign.mutate({ match, courtId: court.id });
      return;
    }
    setCall({ match, court, current, resting: alerts.resting });
  };

  const confirmCall = () => {
    if (!call) return;
    const { match, court, current } = call;
    const free = current
      ? changeStatus.mutateAsync({
          match: current,
          status: 'AWAITING_SCORE',
          winner: null,
          outcome: null,
        })
      : Promise.resolve();
    free
      .then(() => assign.mutateAsync({ match, courtId: court.id }))
      .catch(() => undefined)
      .finally(() => setCall(null));
  };

  const openMenu = (match: Match, place: MenuPlace, event: MouseEvent<HTMLElement>) =>
    setMenu({
      match,
      actions: menuActions(match, place, { callable: canCall(match, players) }),
      anchor: anchorOf(event),
    });

  const pick = (match: Match, picked: MatchAction) => {
    resetErrors();
    if (picked === 'pick' || picked === 'move') setSelected(match);
    else if (picked === 'correct') setCorrecting(match.id);
    else if (picked === 'ready') {
      changeStatus.mutate({ match, status: 'READY', winner: null, outcome: null });
    } else if (
      picked === 'enterScore' ||
      picked === 'officials' ||
      CONFIRMED_ACTIONS.includes(picked)
    ) {
      setAction({ match, action: picked });
    }
  };

  const number = (match: Match) =>
    match.number != null
      ? t('schedule.labels.number', { number: match.number })
      : `${labels.side(match, 'A')?.name ?? '?'} ${t('matches.versus')} ${labels.side(match, 'B')?.name ?? '?'}`;

  const courtNumber = (id: string | number | undefined) =>
    assignments.data?.find((a) => a.court.id === id)?.court.number ?? '';

  const draggedMatch = (data: { current?: Record<string, unknown> } | null | undefined) =>
    data?.current?.match as Match;

  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      t('matches.board.dnd.start', { match: number(draggedMatch(active.data)) }),
    onDragOver: ({ active, over }) =>
      over
        ? t('matches.board.dnd.over', {
            match: number(draggedMatch(active.data)),
            court: courtNumber(over.id),
          })
        : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? t('matches.board.dnd.end', {
            match: number(draggedMatch(active.data)),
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

  const toPlay = matchesToPlay(matches.data, labels.court);
  const toScore = awaitingScore(matches.data);
  const rules = tournament.data?.scoring ?? DEFAULT_SCORING;
  const courtOf = (matchId: string) =>
    labels.court(matches.data.find((m) => m.id === matchId)?.courtId ?? null);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      accessibility={{ announcements }}
      onDragStart={({ active }) => {
        setMenu(null);
        setDragged(draggedMatch(active.data) ?? null);
      }}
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
        {notice && <ErrorMessage>{notice}</ErrorMessage>}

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
                  onTarget={() => selected && callOn(selected, assignment)}
                  onMenu={(match, event) => openMenu(match, 'court', event)}
                  tie={tieOf(assignment.match)}
                  players={players}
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
              onEnter={(match) => setAction({ match, action: 'enterScore' })}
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
            pending={pending}
            onSelect={setSelected}
            onMenu={(match, event) => openMenu(match, 'toPlay', event)}
            ties={ties.data}
          />
        </section>

        {!teamCompetition && events.data && registrations.data && events.data.length > 0 && (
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
          correcting={correcting}
          onCorrecting={setCorrecting}
          onMenu={(match, actions, event) => setMenu({ match, actions, anchor: anchorOf(event) })}
        />
      </div>

      <DragOverlay dropAnimation={null} modifiers={[snapCenterToCursor]}>
        {dragged && (
          <div className="border-lagon-400 pointer-events-none w-64 cursor-grabbing rounded-lg border-2 bg-white px-3 py-2 shadow-xl">
            <p className="text-sable-800 text-xs font-medium">{number(dragged)}</p>
            <MatchSides match={dragged} labels={labels} />
          </div>
        )}
      </DragOverlay>

      {menu && (
        <MatchMenu
          title={number(menu.match)}
          anchor={menu.anchor}
          actions={menu.actions}
          onClose={closeMenu}
          onPick={(picked) => pick(menu.match, picked)}
        />
      )}

      <MatchActionDialog
        pending={action}
        labels={labels}
        rules={rules}
        onClose={() => setAction(null)}
      />

      <ConfirmDialog
        open={call !== null}
        title={
          call?.current
            ? t('matches.board.occupied.title', { court: call.court.number })
            : t('matches.board.resting.title')
        }
        confirmLabel={
          call?.current ? t('matches.board.occupied.confirm') : t('matches.board.resting.confirm')
        }
        pending={pending}
        onConfirm={confirmCall}
        onCancel={() => setCall(null)}
      >
        {call?.current && (
          <p>
            {t('matches.board.occupied.text', {
              current: number(call.current),
              next: number(call.match),
            })}
          </p>
        )}
        {call && call.resting.length > 0 && (
          <ul className="text-hibiscus-800 list-disc space-y-1 pl-5">
            {call.resting.map(({ player, state }) => (
              <li key={player.id}>
                {t('matches.board.resting.player', {
                  name: playerName(player),
                  time: state.kind === 'resting' ? formatTime(state.until) : '',
                })}
              </li>
            ))}
          </ul>
        )}
      </ConfirmDialog>
    </DndContext>
  );
}
