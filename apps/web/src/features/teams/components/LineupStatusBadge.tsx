import { useTranslation } from 'react-i18next';
import type { LineupStatus } from '@/api/models';

const STYLES: Record<LineupStatus | 'NONE' | 'MISSING', string> = {
  NONE: 'bg-sable-100 text-sable-700',
  MISSING: 'bg-red-100 text-red-800',
  DRAFT: 'bg-sable-200 text-sable-800',
  SUBMITTED: 'bg-sunset-100 text-sunset-800',
  VALIDATED: 'bg-lagon-100 text-lagon-800',
  REJECTED: 'bg-hibiscus-100 text-hibiscus-800',
};

export function LineupStatusBadge({
  status,
  missing = false,
}: {
  status: LineupStatus | null;
  missing?: boolean;
}) {
  const { t } = useTranslation();
  const kind = missing ? 'MISSING' : (status ?? 'NONE');
  return (
    <span className={`rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ${STYLES[kind]}`}>
      {t(`teams.lineup.statuses.${kind}`)}
    </span>
  );
}
