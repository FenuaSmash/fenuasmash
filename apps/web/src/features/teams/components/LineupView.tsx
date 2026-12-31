import { useTranslation } from 'react-i18next';
import type { Lineup, TieSlot } from '@/api/models';

export function LineupView({ slots, lineup }: { slots: TieSlot[]; lineup: Lineup | null }) {
  const { t } = useTranslation();
  return (
    <ul className="divide-sable-100 border-sable-200 divide-y rounded-md border text-sm">
      {slots.map((slot) => {
        const players = lineup?.slots.find((s) => s.slot === slot.slot)?.players ?? [];
        return (
          <li key={slot.slot} className="flex items-center gap-3 px-3 py-2">
            <span className="text-sable-600 w-12 shrink-0 font-medium">{slot.label}</span>
            <span className={players.length ? '' : 'text-sable-500'}>
              {players.length
                ? players.map((p) => `${p.firstName} ${p.lastName}`).join(' / ')
                : t('teams.lineup.empty')}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
