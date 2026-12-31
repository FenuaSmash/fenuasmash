import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { Team, TeamIssueCode, Tie } from '@/api/models';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { useTournament } from '@/features/tournaments/api';
import { formatDayTime } from '@/lib/dates';
import { useErrorMessage } from '@/lib/use-error-message';
import { captainLock, lineupMissing, sideOf } from '../lineup';
import { useTournamentTies } from '../lineups-api';
import { byPlayerStrength, playerStrength } from '../roster';
import { LineupStatusBadge } from './LineupStatusBadge';

function TieLine({ tie, team, now }: { tie: Tie; team: Team; now: number }) {
  const { t } = useTranslation();
  const mine = sideOf(tie, team.id) === 'A';
  const opponent = mine ? tie.teamB : tie.teamA;
  const status = mine ? tie.lineupA : tie.lineupB;
  const lock = captainLock(tie, status ? { status, reopenedUntil: null } : null, now);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
      <span className="min-w-0 flex-1">
        <span className="block font-medium">
          {t('teams.ties.number', { number: tie.number ?? '?' })} ·{' '}
          {t('captain.against', { team: opponent?.name ?? t('captain.unknownOpponent') })}
        </span>
        <span className="text-sable-600 block text-xs">
          {tie.startsAt ? formatDayTime(tie.startsAt) : t('captain.noTime')}
          {tie.lineupDeadline &&
            ` · ${t('captain.deadline', { time: formatDayTime(tie.lineupDeadline) })}`}
        </span>
      </span>
      <LineupStatusBadge status={status} missing={lineupMissing(tie, status, now)} />
      {tie.teamA && tie.teamB && (
        <Link
          to={`/captain/ties/${tie.id}/teams/${team.id}`}
          className="text-lagon-700 font-medium hover:underline"
        >
          {lock ? t('captain.view') : t('captain.compose')}
        </Link>
      )}
    </li>
  );
}

export function CaptainTeamCard({ team, now }: { team: Team; now: number }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const tournament = useTournament(team.tournamentId);
  const ties = useTournamentTies(team.tournamentId);
  const mine = (ties.data ?? []).filter(
    (tie) => tie.teamA?.id === team.id || tie.teamB?.id === team.id,
  );
  const players = [...(team.players ?? [])].sort(byPlayerStrength);

  return (
    <article className="space-y-4 rounded-lg bg-white p-5 shadow-sm" aria-label={team.name}>
      <header>
        <h2 className="font-display text-lg font-semibold">{team.name}</h2>
        <p className="text-sable-600 text-sm">{tournament.data?.name ?? ' '}</p>
      </header>

      <section className="space-y-2">
        <h3 className="text-sable-800 text-sm font-semibold">{t('captain.ties')}</h3>
        {ties.isPending && <p className="text-sable-600 text-sm">{t('common.loading')}</p>}
        {ties.isError && <ErrorMessage>{errorMessage(ties.error)}</ErrorMessage>}
        {ties.data && mine.length === 0 && (
          <p className="text-sable-600 text-sm">{t('captain.noTies')}</p>
        )}
        {mine.length > 0 && (
          <ul className="divide-sable-100 border-sable-200 divide-y rounded-md border">
            {mine.map((tie) => (
              <TieLine key={tie.id} tie={tie} team={team} now={now} />
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-sable-800 text-sm font-semibold">
          {t('teams.roster')} · {t('teams.players', { count: players.length })}
        </h3>
        {team.issues.length > 0 && (
          <p className="text-sm text-red-700">
            {team.issues.map((i) => t(`teams.issues.${i.code as TeamIssueCode}`)).join(' · ')}
          </p>
        )}
        <ul className="text-sm sm:columns-2">
          {players.map((p) => {
            const strength = playerStrength(p.rankings);
            return (
              <li key={p.id} className="flex justify-between gap-3 py-0.5">
                <span>
                  {p.firstName} {p.lastName}{' '}
                  <span className="text-sable-500 text-xs">
                    {t(`teams.genderShort.${p.gender}`)}
                  </span>
                </span>
                <span className="text-sable-600 text-xs tabular-nums">
                  {strength === null ? t('teams.unranked') : Math.round(strength)}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="text-sable-500 text-xs">{t('captain.rosterHint')}</p>
      </section>
    </article>
  );
}
