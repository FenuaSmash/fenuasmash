import { useFieldArray, useFormContext, useWatch, type FieldPath } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { Discipline } from '@/api/models';
import type { TranslationKey } from '@/i18n';
import { MAX_TIE_SLOTS, relayTargets, slotLabels, type TeamRulesValues } from '../rules';

const smallButton =
  'rounded-md border border-sable-300 bg-white px-2.5 py-1 text-sm hover:bg-sable-50 disabled:opacity-40';
const selectClass = 'rounded-md border border-sable-300 bg-white px-3 py-2 text-sm';
const DEPENDENT: FieldPath<TeamRulesValues>[] = ['maxWomen', 'maxMen', 'maxPlayers', 'slots'];

export function TieCompositionField({
  disciplines,
  relay,
}: {
  disciplines: Discipline[];
  relay: { step: number; target: number } | null;
}) {
  const { t } = useTranslation();
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<TeamRulesValues>();
  const slots = useFieldArray({ control, name: 'slots' });
  const watched = useWatch({ control, name: 'slots' });
  const chosen = (watched ?? []).map((s) => s.discipline);
  const labels = slotLabels(chosen);
  const targets = relay ? relayTargets(chosen.length, relay.step, relay.target) : [];
  const listError = errors.slots?.message ?? errors.slots?.root?.message;

  return (
    <div className="space-y-2">
      <ol className="space-y-2">
        {slots.fields.map((field, index) => {
          const error = errors.slots?.[index]?.discipline?.message;
          return (
            <li key={field.id} className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sable-500 w-6 text-right text-sm tabular-nums">
                  {index + 1}.
                </span>
                <select
                  aria-label={t('teams.rules.slotDiscipline', { number: index + 1 })}
                  className={selectClass}
                  {...register(`slots.${index}.discipline`, { deps: DEPENDENT })}
                >
                  {disciplines.map((d) => (
                    <option key={d} value={d}>
                      {t(`events.disciplines.${d}`)}
                    </option>
                  ))}
                </select>
                <span className="bg-sable-100 text-sable-700 rounded px-2 py-0.5 font-mono text-xs">
                  {labels[index]}
                </span>
                {relay && (
                  <span className="text-sable-600 text-xs tabular-nums">
                    {t('teams.rules.relayUpTo', { points: targets[index] })}
                  </span>
                )}
                <span className="ml-auto flex gap-1">
                  <button
                    type="button"
                    aria-label={t('rules.moveUp')}
                    disabled={index === 0}
                    onClick={() => slots.move(index, index - 1)}
                    className={smallButton}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={t('rules.moveDown')}
                    disabled={index === slots.fields.length - 1}
                    onClick={() => slots.move(index, index + 1)}
                    className={smallButton}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label={t('rules.remove')}
                    onClick={() => slots.remove(index)}
                    className={smallButton}
                  >
                    ×
                  </button>
                </span>
              </div>
              {error && <p className="text-sm text-red-700">{t(error as TranslationKey)}</p>}
            </li>
          );
        })}
      </ol>
      {listError && <p className="text-sm text-red-700">{t(listError as TranslationKey)}</p>}
      <button
        type="button"
        disabled={slots.fields.length >= MAX_TIE_SLOTS || disciplines.length === 0}
        onClick={() => slots.append({ discipline: disciplines[0] })}
        className={smallButton}
      >
        + {t('teams.rules.addSlot')}
      </button>
    </div>
  );
}
