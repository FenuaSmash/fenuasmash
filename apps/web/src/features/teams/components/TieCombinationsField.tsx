import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { Discipline } from '@/api/models';
import type { TranslationKey } from '@/i18n';
import type { TeamRulesValues } from '../rules';

const smallButton =
  'rounded-md border border-sable-300 bg-white px-3 py-1.5 text-sm hover:bg-sable-50 disabled:opacity-40';
const selectClass = 'rounded-md border border-sable-300 bg-white px-3 py-2 text-sm';

export function TieCombinationsField() {
  const { t } = useTranslation();
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<TeamRulesValues>();
  const combinations = useFieldArray({ control, name: 'forbiddenCombinations' });
  const watched = useWatch({ control, name: 'slots' });
  const inTie = [...new Set((watched ?? []).map((s) => s.discipline))] as Discipline[];

  return (
    <div className="space-y-2">
      {combinations.fields.map((field, index) => {
        const error = errors.forbiddenCombinations?.[index]?.second?.message;
        return (
          <div key={field.id} className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label={t('rules.combinationFirst')}
                className={selectClass}
                {...register(`forbiddenCombinations.${index}.first`)}
              >
                {inTie.map((d) => (
                  <option key={d} value={d}>
                    {t(`events.disciplines.${d}`)}
                  </option>
                ))}
              </select>
              <span className="text-sable-600 text-sm">{t('rules.combinationWith')}</span>
              <select
                aria-label={t('rules.combinationSecond')}
                className={selectClass}
                {...register(`forbiddenCombinations.${index}.second`)}
              >
                {inTie.map((d) => (
                  <option key={d} value={d}>
                    {t(`events.disciplines.${d}`)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label={t('rules.remove')}
                onClick={() => combinations.remove(index)}
                className={smallButton}
              >
                ×
              </button>
            </div>
            {error && <p className="text-sm text-red-700">{t(error as TranslationKey)}</p>}
          </div>
        );
      })}
      <button
        type="button"
        disabled={inTie.length === 0}
        onClick={() => combinations.append({ first: inTie[0], second: inTie[0] })}
        className={smallButton}
      >
        + {t('rules.addCombination')}
      </button>
    </div>
  );
}
