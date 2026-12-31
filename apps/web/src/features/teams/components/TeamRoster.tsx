import { useTranslation } from 'react-i18next';
import type { PlayerSummary, Team, TeamIssueCode, TeamRules } from '@/api/models';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { useErrorMessage } from '@/lib/use-error-message';
import { useRemoveTeamMember } from '../api';
import { byPlayerStrength, countGenders, playerStrength } from '../roster';

function Limit({ min, max }: { min: number; max: number | null }) {
  const { t } = useTranslation();
  return <>{max === null ? t('teams.limitMin', { min }) : t('teams.limitRange', { min, max })}</>;
}

export function TeamRoster({ team, rules }: { team: Team; rules: TeamRules }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const remove = useRemoveTeamMember(team.eventId, team.id);
  const players = [...(team.players ?? [])].sort(byPlayerStrength);
  const { women, men } = countGenders(players);
  const mixed =
    rules.maxWomen !== null || rules.maxMen !== null || rules.minWomen + rules.minMen > 0;

  const label = (player: PlayerSummary) => `${player.firstName} ${player.lastName}`;

  return (
    <section className="space-y-3">
      <div>
        <h3 className="font-display text-base font-semibold">{t('teams.roster')}</h3>
        <p className="text-sable-600 text-sm">
          {t('teams.players', { count: players.length })} (
          <Limit min={rules.minPlayers} max={rules.maxPlayers} />)
          {mixed && (
            <>
              {' · '}
              {t('teams.women', { count: women })} (
              <Limit min={rules.minWomen} max={rules.maxWomen} />){' · '}
              {t('teams.men', { count: men })} (
              <Limit min={rules.minMen} max={rules.maxMen} />)
            </>
          )}
        </p>
      </div>
      {team.issues.length > 0 && (
        <ul className="space-y-1 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {team.issues.map((issue) => (
            <li key={issue.code}>{t(`teams.issueDetails.${issue.code as TeamIssueCode}`)}</li>
          ))}
        </ul>
      )}
      {remove.isError && <ErrorMessage>{errorMessage(remove.error)}</ErrorMessage>}
      {players.length === 0 ? (
        <p className="text-sable-600 text-sm">{t('teams.rosterEmpty')}</p>
      ) : (
        <ul className="divide-sable-200 border-sable-200 divide-y rounded-md border">
          {players.map((player) => {
            const strength = playerStrength(player.rankings);
            return (
              <li key={player.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span
                  className={`w-6 shrink-0 rounded text-center text-xs font-medium ${
                    player.gender === 'FEMALE'
                      ? 'bg-hibiscus-100 text-hibiscus-800'
                      : 'bg-ocean-100 text-ocean-800'
                  }`}
                  title={t(`players.genders.${player.gender}`)}
                >
                  {t(`teams.genderShort.${player.gender}`)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {label(player)}
                    {team.captain?.playerId === player.id && (
                      <span className="bg-lagon-100 text-lagon-800 ml-2 rounded px-1.5 py-0.5 text-xs">
                        {t('teams.captain.badge')}
                      </span>
                    )}
                  </span>
                  <span className="text-sable-600 block truncate text-xs">
                    {player.clubName} · {player.licenseNumber}
                  </span>
                </span>
                <span className="text-sable-700 text-right text-xs tabular-nums">
                  {strength === null ? t('teams.unranked') : Math.round(strength)}
                </span>
                <button
                  type="button"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(player.id)}
                  className="text-sm text-red-700 hover:underline disabled:opacity-50"
                  aria-label={t('teams.removePlayer', { name: label(player) })}
                >
                  {t('teams.remove')}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
