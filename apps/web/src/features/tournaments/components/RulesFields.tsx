import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Field } from '@/components/ui/Field';
import { inputClass } from '@/components/ui/styles';
import { DISCIPLINES } from '@/features/events/constants';
import type { TranslationKey } from '@/i18n';
import { COMPETITION_TYPES, DRAW_FORMATS, PLAY_MODES, type RulesValues } from '../rules';

const smallButton =
  'rounded-md border border-sable-300 bg-white px-3 py-1.5 text-sm hover:bg-sable-50 disabled:opacity-40';
const selectClass = 'rounded-md border border-sable-300 bg-white px-3 py-2 text-sm';

export function RulesFields({ typeLocked = false }: { typeLocked?: boolean }) {
  const { t } = useTranslation();
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<{ rules: RulesValues }>();

  const competitionType = useWatch({ control, name: 'rules.competitionType' });
  const playMode = useWatch({ control, name: 'rules.playMode' });
  const team = competitionType === 'TEAM';
  const relay = team && playMode === 'RELAY';
  const drawFormat = useWatch({ control, name: 'rules.drawFormat' });
  const twoPointLead = useWatch({ control, name: 'rules.scoring.twoPointLead' });
  const watchedDisciplines = useWatch({ control, name: 'rules.disciplines' });
  const offered = DISCIPLINES.filter(
    (d) => Array.isArray(watchedDisciplines) && watchedDisciplines.includes(d),
  );
  const combinations = useFieldArray({ control, name: 'rules.forbiddenCombinations' });
  const ruleErrors = errors.rules;

  return (
    <div className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="text-sable-800 text-sm font-medium">{t('rules.competitionType')}</legend>
        {typeLocked ? (
          <p className="text-sable-800 text-sm">
            {t(`rules.competitionTypes.${competitionType}`)}
            <span className="text-sable-600 block text-xs">{t('rules.competitionTypeLocked')}</span>
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {COMPETITION_TYPES.map((type) => (
              <label
                key={type}
                className="border-sable-200 has-checked:border-lagon-500 has-checked:bg-lagon-50 flex cursor-pointer gap-2 rounded-lg border p-3 text-sm"
              >
                <input
                  type="radio"
                  value={type}
                  className="accent-lagon-600 mt-0.5 size-4"
                  {...register('rules.competitionType')}
                />
                <span>
                  <span className="text-sable-900 block font-medium">
                    {t(`rules.competitionTypes.${type}`)}
                  </span>
                  <span className="text-sable-600 block text-xs">
                    {t(`rules.competitionTypeHints.${type}`)}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      {team && (
        <Field
          label={t('rules.playMode')}
          error={ruleErrors?.playMode?.message}
          hint={t(`rules.playModeHints.${playMode}`)}
        >
          <select className={inputClass} {...register('rules.playMode')}>
            {PLAY_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {t(`rules.playModes.${mode}`)}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field
        label={t('rules.drawFormat')}
        error={ruleErrors?.drawFormat?.message}
        hint={t(`rules.drawFormatHints.${drawFormat}`)}
      >
        <select className={inputClass} {...register('rules.drawFormat')}>
          {DRAW_FORMATS.map((format) => (
            <option key={format} value={format}>
              {t(`rules.drawFormats.${format}`)}
            </option>
          ))}
        </select>
      </Field>

      <fieldset className="border-sable-200 space-y-3 rounded-lg border p-4">
        <legend className="text-sable-800 px-1 text-sm font-medium">
          {relay ? t('rules.relayScoring') : t('rules.scoring')}
        </legend>
        {team && (
          <p className="text-sable-600 text-xs">
            {relay ? t('rules.relayScoringHint') : t('rules.matchScoringHint')}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          {relay ? (
            <Field label={t('rules.relayStep')} error={ruleErrors?.relayStep?.message}>
              <input
                type="number"
                min={1}
                max={49}
                className={`${inputClass} tabular-nums`}
                {...register('rules.relayStep', { valueAsNumber: true })}
              />
            </Field>
          ) : (
            <Field label={t('rules.gamesToWin')} error={ruleErrors?.scoring?.gamesToWin?.message}>
              <input
                type="number"
                min={1}
                max={3}
                className={`${inputClass} tabular-nums`}
                {...register('rules.scoring.gamesToWin', { valueAsNumber: true })}
              />
            </Field>
          )}
          <Field
            label={relay ? t('rules.relayTarget') : t('rules.pointsToWin')}
            error={ruleErrors?.scoring?.pointsToWin?.message}
          >
            <input
              type="number"
              min={1}
              max={50}
              className={`${inputClass} tabular-nums`}
              {...register('rules.scoring.pointsToWin', { valueAsNumber: true })}
            />
          </Field>
          {twoPointLead && (
            <Field label={t('rules.pointCap')} error={ruleErrors?.scoring?.pointCap?.message}>
              <input
                type="number"
                min={1}
                max={50}
                className={`${inputClass} tabular-nums`}
                {...register('rules.scoring.pointCap', { valueAsNumber: true })}
              />
            </Field>
          )}
        </div>

        <label className="text-sable-800 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="accent-lagon-600 size-4"
            {...register('rules.scoring.twoPointLead')}
          />
          {relay ? t('rules.relayTwoPointLead') : t('rules.twoPointLead')}
        </label>
        <p className="text-sable-600 text-xs">
          {relay
            ? twoPointLead
              ? t('rules.relayPointCapHint')
              : t('rules.relayTwoPointLeadHint')
            : twoPointLead
              ? t('rules.pointCapHint')
              : t('rules.twoPointLeadHint')}
        </p>
      </fieldset>

      <fieldset className="border-sable-200 space-y-3 rounded-lg border p-4">
        <legend className="text-sable-800 px-1 text-sm font-medium">
          {t('rules.disciplines')}
        </legend>
        <p className="text-sable-600 text-xs">
          {team ? t('rules.teamDisciplinesHint') : t('rules.disciplinesHint')}
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          {DISCIPLINES.map((discipline) => (
            <label key={discipline} className="text-sable-800 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                value={discipline}
                className="accent-lagon-600 size-4"
                {...register('rules.disciplines')}
              />
              {t(`events.disciplines.${discipline}`)}
            </label>
          ))}
        </div>
        {ruleErrors?.disciplines?.message && (
          <p className="text-sm text-red-700">
            {t(ruleErrors.disciplines.message as TranslationKey)}
          </p>
        )}
      </fieldset>

      {!team && (
        <fieldset className="border-sable-200 space-y-3 rounded-lg border p-4">
          <legend className="text-sable-800 px-1 text-sm font-medium">
            {t('rules.forbiddenCombinations')}
          </legend>
          <p className="text-sable-600 text-xs">{t('rules.forbiddenCombinationsHint')}</p>

          {combinations.fields.map((field, index) => {
            const error = ruleErrors?.forbiddenCombinations?.[index]?.second?.message;
            return (
              <div key={field.id} className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={t('rules.combinationFirst')}
                    className={selectClass}
                    {...register(`rules.forbiddenCombinations.${index}.first`)}
                  >
                    {DISCIPLINES.map((d) => (
                      <option key={d} value={d}>
                        {t(`events.disciplines.${d}`)}
                      </option>
                    ))}
                  </select>
                  <span className="text-sable-600 text-sm">{t('rules.combinationWith')}</span>
                  <select
                    aria-label={t('rules.combinationSecond')}
                    className={selectClass}
                    {...register(`rules.forbiddenCombinations.${index}.second`)}
                  >
                    {DISCIPLINES.map((d) => (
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
            disabled={offered.length < 2}
            onClick={() => combinations.append({ first: offered[0], second: offered[1] })}
            className={smallButton}
          >
            + {t('rules.addCombination')}
          </button>
        </fieldset>
      )}
    </div>
  );
}
