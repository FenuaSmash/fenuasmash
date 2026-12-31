import { useTranslation } from 'react-i18next';
import type { Match } from '@/api/models';

export function RelayLine({ match, className = '' }: { match: Match; className?: string }) {
  const { t } = useTranslation();
  if (match.relayTarget == null) return null;
  return (
    <p className={`text-ocean-800 text-sm font-medium ${className}`}>
      {match.relayStart
        ? t('teams.results.relayFrom', {
            a: match.relayStart.a,
            b: match.relayStart.b,
            target: match.relayTarget,
          })
        : t('teams.results.relayTarget', { target: match.relayTarget })}
    </p>
  );
}
