import { useFieldArray, useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { TeamRulesValues } from '../rules';

const smallButton =
  'rounded-md border border-sable-300 bg-white px-2.5 py-1 text-sm hover:bg-sable-50 disabled:opacity-40';

export function TieBreaksField() {
  const { t } = useTranslation();
  const { register, control } = useFormContext<TeamRulesValues>();
  const breaks = useFieldArray({ control, name: 'tieBreaks' });

  return (
    <ol className="space-y-2">
      <li className="text-sable-700 flex items-center gap-2 text-sm">
        <span className="text-sable-500 w-6 text-right tabular-nums">1.</span>
        {t('teams.rules.tiePointsFirst')}
      </li>
      {breaks.fields.map((field, index) => (
        <li key={field.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-sable-500 w-6 text-right tabular-nums">{index + 2}.</span>
          <label className="text-sable-800 flex items-center gap-2">
            <input
              type="checkbox"
              className="accent-lagon-600 size-4"
              {...register(`tieBreaks.${index}.enabled`)}
            />
            {t(`teams.rules.tieBreaks.${field.criterion}`)}
          </label>
          <span className="ml-auto flex gap-1">
            <button
              type="button"
              aria-label={t('rules.moveUp')}
              disabled={index === 0}
              onClick={() => breaks.move(index, index - 1)}
              className={smallButton}
            >
              ↑
            </button>
            <button
              type="button"
              aria-label={t('rules.moveDown')}
              disabled={index === breaks.fields.length - 1}
              onClick={() => breaks.move(index, index + 1)}
              className={smallButton}
            >
              ↓
            </button>
          </span>
        </li>
      ))}
    </ol>
  );
}
