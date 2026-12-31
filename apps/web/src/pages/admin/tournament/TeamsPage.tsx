import { useQueries } from '@tanstack/react-query';
import { Link, Navigate, useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { Team } from '@/api/models';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { useClubs } from '@/features/clubs/api';
import { useDraw } from '@/features/draw/api';
import { useEvents } from '@/features/events/api';
import { EventPicker } from '@/features/registrations/components/EventPicker';
import { teamsQuery, useCreateTeam, useTeamRules } from '@/features/teams/api';
import { TeamDetailsForm } from '@/features/teams/components/TeamDetailsForm';
import { TeamList } from '@/features/teams/components/TeamList';
import { TeamPanel } from '@/features/teams/components/TeamPanel';
import { useTournament } from '@/features/tournaments/api';
import { useErrorMessage } from '@/lib/use-error-message';

export function TeamsPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { tournamentId = '' } = useParams();
  const tournament = useTournament(tournamentId);
  const events = useEvents(tournamentId);
  const rules = useTeamRules(tournamentId);
  const clubs = useClubs();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('event') ?? events.data?.[0]?.id;
  const event = events.data?.find((e) => e.id === selectedId);
  const teamQueries = useQueries({
    queries: (events.data ?? []).map((e) => teamsQuery(e.id)),
  });
  const allTeams = teamQueries.flatMap((q) => q.data ?? []);
  const teamsOfEvent = teamQueries[events.data?.findIndex((e) => e.id === event?.id) ?? -1];
  const draw = useDraw(event?.id ?? '');
  const locked = draw.data?.status === 'PUBLISHED';
  const create = useCreateTeam(event?.id ?? '');

  const counts = new Map<string, number>();
  for (const team of allTeams) counts.set(team.eventId, (counts.get(team.eventId) ?? 0) + 1);

  const teams = teamsOfEvent?.data ?? [];
  const selectedTeam = teams.find((team) => team.id === searchParams.get('team'));

  const otherTeamOf = (teamId: string) => (playerId: string) =>
    allTeams.find(
      (team: Team) => team.id !== teamId && team.players?.some((p) => p.id === playerId),
    ) ?? null;

  const select = (params: { event?: string; team?: string }) => {
    const next: Record<string, string> = {};
    const eventId = params.event ?? event?.id;
    if (eventId) next.event = eventId;
    if (params.team) next.team = params.team;
    setSearchParams(next);
  };

  if (tournament.data && tournament.data.competitionType !== 'TEAM') {
    return <Navigate to="../registrations" replace />;
  }
  if (events.isPending || rules.isPending || clubs.isPending) {
    return <p className="text-sable-600">{t('common.loading')}</p>;
  }
  if (events.isError) return <ErrorMessage>{errorMessage(events.error)}</ErrorMessage>;
  if (rules.isError) return <ErrorMessage>{errorMessage(rules.error)}</ErrorMessage>;
  if (events.data.length === 0) {
    return <p className="text-sable-600">{t('registrations.noEvents')}</p>;
  }
  if (rules.data === null) {
    return (
      <div className="max-w-3xl rounded-lg bg-white p-6 shadow-sm">
        <p className="text-sable-700 text-sm">{t('teams.rulesMissing')}</p>
        <Link
          to="../settings#team-rules"
          className="text-lagon-700 mt-2 inline-block text-sm font-medium hover:underline"
        >
          {t('teams.rulesLink')}
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl">
      <div className="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <EventPicker
          events={events.data}
          counts={counts}
          selectedId={selectedId}
          onSelect={(eventId) => setSearchParams({ event: eventId })}
        />

        {event && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-lg font-semibold">{event.name}</h2>
              <p className="text-sable-600 text-sm">
                {t('teams.count', { count: teams.length })} · {t('teams.sortHint')}
              </p>
            </div>

            {teamsOfEvent?.isPending && <p className="text-sable-600">{t('common.loading')}</p>}
            {teamsOfEvent?.isError && (
              <ErrorMessage>{errorMessage(teamsOfEvent.error)}</ErrorMessage>
            )}
            {teamsOfEvent?.data && teams.length === 0 && (
              <p className="text-sable-600 rounded-lg bg-white p-6 text-center shadow-sm">
                {t('teams.empty')}
              </p>
            )}
            {teams.length > 0 && (
              <TeamList
                teams={teams}
                selectedId={selectedTeam?.id}
                onSelect={(teamId) => select({ team: teamId })}
              />
            )}

            {selectedTeam && (
              <TeamPanel
                key={selectedTeam.id}
                team={selectedTeam}
                teams={teams}
                rules={rules.data}
                event={event}
                clubs={clubs.data ?? []}
                locked={locked}
                otherTeamOf={otherTeamOf(selectedTeam.id)}
                onDeleted={() => select({})}
              />
            )}

            <section className="space-y-3 rounded-lg bg-white p-6 shadow-sm">
              <h3 className="font-display text-base font-semibold">{t('teams.create')}</h3>
              {locked ? (
                <p className="text-sable-700 text-sm">{t('teams.drawLocked')}</p>
              ) : (
                <TeamDetailsForm
                  key={event.id}
                  teams={teams}
                  clubs={clubs.data ?? []}
                  strengthLocked={false}
                  submitLabel={t('teams.create')}
                  pending={create.isPending}
                  error={create.error}
                  onSubmit={async (input) => {
                    const team = await create.mutateAsync(input);
                    if (team) select({ team: team.id });
                    return team;
                  }}
                />
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
