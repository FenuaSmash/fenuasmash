import { useTranslation } from 'react-i18next';
import type { Team, TeamIssueCode } from '@/api/models';
import { countGenders, effectiveStrength } from '../roster';

export function StrengthValue({ team }: { team: Team }) {
  const { t } = useTranslation();
  const strength = effectiveStrength(team);
  return (
    <span className="tabular-nums">
      {strength === null ? '—' : Math.round(strength)}
      {team.strengthOverride !== null && (
        <span className="bg-sunset-100 text-sunset-800 ml-1.5 rounded px-1.5 py-0.5 text-xs font-medium">
          {t('teams.strengthManual')}
        </span>
      )}
    </span>
  );
}

export function TeamList({
  teams,
  selectedId,
  onSelect,
}: {
  teams: Team[];
  selectedId: string | undefined;
  onSelect: (teamId: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <ul className="divide-sable-200 divide-y rounded-lg bg-white shadow-sm">
      {teams.map((team, index) => {
        const genders = team.players ? countGenders(team.players) : null;
        const selected = team.id === selectedId;
        return (
          <li key={team.id}>
            <button
              type="button"
              onClick={() => onSelect(team.id)}
              aria-current={selected ? 'true' : undefined}
              className={`grid w-full grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left text-sm ${
                selected ? 'bg-lagon-50' : 'hover:bg-sable-50'
              }`}
            >
              <span className="text-sable-500 tabular-nums">{index + 1}</span>
              <span className="min-w-0">
                <span className="block truncate font-medium">{team.name}</span>
                <span className="text-sable-600 block truncate text-xs">
                  {team.clubName ?? t('teams.noClub')} ·{' '}
                  {genders
                    ? t('teams.rosterCounts', {
                        count: team.playerCount,
                        women: genders.women,
                        men: genders.men,
                      })
                    : t('teams.players', { count: team.playerCount })}
                </span>
                {(team.issues.length > 0 || team.captain) && (
                  <span className="mt-1 flex flex-wrap gap-1">
                    {team.issues.map((issue) => (
                      <span
                        key={issue.code}
                        className="rounded bg-red-50 px-1.5 py-0.5 text-xs text-red-800"
                      >
                        {t(`teams.issues.${issue.code as TeamIssueCode}`)}
                      </span>
                    ))}
                    {team.captain && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-xs ${
                          team.captain.status === 'ACTIVE'
                            ? 'bg-lagon-100 text-lagon-800'
                            : 'bg-sable-100 text-sable-700'
                        }`}
                      >
                        {t(`teams.captain.statuses.${team.captain.status}`)}
                      </span>
                    )}
                  </span>
                )}
              </span>
              <span className="text-right">
                <span className="text-sable-500 block text-xs">{t('teams.strength')}</span>
                <StrengthValue team={team} />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
