import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Club, Event, Gender, Team, TeamRules } from '@/api/models';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Pagination } from '@/components/ui/Pagination';
import { inputClass } from '@/components/ui/styles';
import { usePlayers } from '@/features/players/api';
import { PLAYERS_PAGE_SIZE } from '@/features/players/constants';
import { useErrorMessage } from '@/lib/use-error-message';
import { useAddTeamMember } from '../api';
import { addPlayerProblem, playerStrength } from '../roster';

export function PlayerPicker({
  team,
  rules,
  event,
  clubs,
  otherTeamOf,
}: {
  team: Team;
  rules: TeamRules;
  event: Event;
  clubs: Club[];
  otherTeamOf: (playerId: string) => Team | null;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const clubLocked = rules.rosterRule === 'TEAM_CLUB' && team.clubId !== null;
  const [q, setQ] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [club, setClub] = useState('');
  const [page, setPage] = useState(0);
  const clubId = clubLocked ? (team.clubId ?? '') : club;
  const players = usePlayers({ q, clubId, gender, page });
  const add = useAddTeamMember(team.eventId, team.id);
  const roster = team.players ?? [];

  return (
    <section className="space-y-3">
      <div>
        <h3 className="font-display text-base font-semibold">{t('teams.addPlayers')}</h3>
        <p className="text-sable-600 text-xs">
          {clubLocked
            ? t('teams.pickerClubHint', { club: team.clubName ?? '' })
            : t('teams.pickerHint')}
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <label className="block">
          <span className="sr-only">{t('teams.searchPlayer')}</span>
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
            placeholder={t('teams.searchPlayer')}
            className={`${inputClass} mt-0`}
          />
        </label>
        <label className="block">
          <span className="sr-only">{t('teams.filterGender')}</span>
          <select
            value={gender}
            onChange={(e) => {
              setGender(e.target.value as Gender | '');
              setPage(0);
            }}
            className={`${inputClass} mt-0`}
          >
            <option value="">{t('teams.allGenders')}</option>
            <option value="FEMALE">{t('players.genders.FEMALE')}</option>
            <option value="MALE">{t('players.genders.MALE')}</option>
          </select>
        </label>
        {!clubLocked && (
          <label className="block">
            <span className="sr-only">{t('teams.filterClub')}</span>
            <select
              value={club}
              onChange={(e) => {
                setClub(e.target.value);
                setPage(0);
              }}
              className={`${inputClass} mt-0`}
            >
              <option value="">{t('teams.allClubs')}</option>
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {add.isError && <ErrorMessage>{errorMessage(add.error)}</ErrorMessage>}
      {players.isPending && <p className="text-sable-600 text-sm">{t('common.loading')}</p>}
      {players.isError && <ErrorMessage>{errorMessage(players.error)}</ErrorMessage>}
      {players.data && players.data.items.length === 0 && (
        <p className="text-sable-600 text-sm">{t('teams.noPlayerFound')}</p>
      )}
      {players.data && players.data.items.length > 0 && (
        <ul className="divide-sable-200 border-sable-200 divide-y rounded-md border">
          {players.data.items.map((player) => {
            const problem = addPlayerProblem({
              rules,
              roster,
              teamClubId: team.clubId,
              player: { ...player, clubId: player.club.id },
              otherTeamOf: (id) => otherTeamOf(id)?.id ?? null,
              birthYears: { min: event.minBirthYear, max: event.maxBirthYear },
            });
            const other = problem === 'PLAYER_IN_ANOTHER_TEAM' ? otherTeamOf(player.id) : null;
            const strength = playerStrength(player.rankings);
            const name = `${player.firstName} ${player.lastName}`;
            return (
              <li key={player.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{name}</span>
                  <span className="text-sable-600 block truncate text-xs">
                    {t(`players.genders.${player.gender}`)} · {player.club.name} ·{' '}
                    {player.birthDate.slice(0, 4)} ·{' '}
                    {strength === null
                      ? t('teams.unranked')
                      : t('teams.playerStrength', { strength: Math.round(strength) })}
                  </span>
                </span>
                {problem ? (
                  <span className="text-sable-600 max-w-56 text-right text-xs">
                    {problem === 'PLAYER_IN_ANOTHER_TEAM'
                      ? t('teams.addProblems.PLAYER_IN_ANOTHER_TEAM', { team: other?.name ?? '' })
                      : t(`teams.addProblems.${problem}`)}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={add.isPending}
                    onClick={() => add.mutate(player.id)}
                    className="text-lagon-700 font-medium hover:underline disabled:opacity-50"
                    aria-label={t('teams.addPlayer', { name })}
                  >
                    {t('teams.add')}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {players.data && (
        <Pagination
          page={page}
          size={PLAYERS_PAGE_SIZE}
          totalItems={players.data.totalItems}
          onChange={setPage}
        />
      )}
    </section>
  );
}
