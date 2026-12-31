import { useTranslation } from 'react-i18next';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { CaptainTeamCard } from '@/features/teams/components/CaptainTeamCard';
import { useMyTeams } from '@/features/teams/lineups-api';
import { useErrorMessage } from '@/lib/use-error-message';
import { useNow } from '@/lib/use-now';

export function CaptainHomePage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const teams = useMyTeams();
  const now = useNow(30_000);

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">{t('captain.title')}</h1>
        <p className="text-sable-600 text-sm">{t('captain.hint')}</p>
      </div>
      {teams.isPending && <p className="text-sable-600">{t('common.loading')}</p>}
      {teams.isError && <ErrorMessage>{errorMessage(teams.error)}</ErrorMessage>}
      {teams.data?.length === 0 && (
        <p className="text-sable-600 rounded-lg bg-white p-6 shadow-sm">{t('captain.noTeams')}</p>
      )}
      {teams.data?.map((team) => (
        <CaptainTeamCard key={team.id} team={team} now={now} />
      ))}
    </div>
  );
}
