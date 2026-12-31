import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Club, Event, Team, TeamRules } from '@/api/models';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { useErrorMessage } from '@/lib/use-error-message';
import { useDeleteTeam, useUpdateTeam } from '../api';
import { CaptainField } from './CaptainField';
import { PlayerPicker } from './PlayerPicker';
import { TeamDetailsForm } from './TeamDetailsForm';
import { StrengthValue } from './TeamList';
import { TeamRoster } from './TeamRoster';

export function TeamPanel({
  team,
  teams,
  rules,
  event,
  clubs,
  locked,
  otherTeamOf,
  onDeleted,
}: {
  team: Team;
  teams: Team[];
  rules: TeamRules;
  event: Event;
  clubs: Club[];
  locked: boolean;
  otherTeamOf: (playerId: string) => Team | null;
  onDeleted: () => void;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const update = useUpdateTeam(team.eventId, team.id);
  const remove = useDeleteTeam(team.eventId);
  const [confirming, setConfirming] = useState(false);

  return (
    <article className="space-y-6 rounded-lg bg-white p-6 shadow-sm" aria-label={team.name}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">{team.name}</h2>
          <p className="text-sable-600 text-sm">
            {team.clubName ?? t('teams.noClub')} · {t('teams.strength')}{' '}
            <StrengthValue team={team} />
          </p>
        </div>
        {!locked && (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="text-sm text-red-700 hover:underline"
          >
            {t('teams.delete')}
          </button>
        )}
      </header>

      <TeamDetailsForm
        team={team}
        teams={teams}
        clubs={clubs}
        strengthLocked={locked}
        submitLabel={t('common.save')}
        pending={update.isPending}
        error={update.error}
        onSubmit={(input) => update.mutateAsync(input)}
      />

      <TeamRoster team={team} rules={rules} />
      <PlayerPicker
        team={team}
        rules={rules}
        event={event}
        clubs={clubs}
        otherTeamOf={otherTeamOf}
      />
      <CaptainField team={team} />

      <ConfirmDialog
        open={confirming}
        title={t('teams.deleteTitle', { name: team.name })}
        confirmLabel={t('teams.delete')}
        danger
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(team.id, {
            onSuccess: () => {
              setConfirming(false);
              onDeleted();
            },
          })
        }
        onCancel={() => setConfirming(false)}
      >
        <p>{t('teams.deleteText')}</p>
        {remove.isError && <ErrorMessage>{errorMessage(remove.error)}</ErrorMessage>}
      </ConfirmDialog>
    </article>
  );
}
