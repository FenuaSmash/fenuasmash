import { useMemo, useState, type ReactNode } from 'react';
import { FormProvider, useForm, useWatch, type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import type { TeamRules, Tournament } from '@/api/models';
import { Button } from '@/components/ui/Button';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Field } from '@/components/ui/Field';
import { inputClass } from '@/components/ui/styles';
import { useErrorMessage } from '@/lib/use-error-message';
import { useSaveTeamRules, useTeamRules } from '../api';
import {
  GENDER_MODES,
  MATCH_ORDERS,
  ROSTER_RULES,
  neededPlayers,
  teamRulesSchema,
  toTeamRulesRequest,
  toTeamRulesValues,
  type TeamRulesValues,
} from '../rules';
import { TieBreaksField } from './TieBreaksField';
import { TieCombinationsField } from './TieCombinationsField';
import { TieCompositionField } from './TieCompositionField';

const numberInput = `${inputClass} tabular-nums`;
const SIZE_LIMITS: FieldPath<TeamRulesValues>[] = ['maxWomen', 'maxMen', 'maxPlayers'];

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="border-sable-200 space-y-3 rounded-lg border p-4">
      <legend className="text-sable-800 px-1 text-sm font-medium">{title}</legend>
      {hint && <p className="text-sable-600 text-xs">{hint}</p>}
      {children}
    </fieldset>
  );
}

function TeamRulesEditor({
  tournament,
  rules,
}: {
  tournament: Tournament;
  rules: TeamRules | null;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const save = useSaveTeamRules(tournament.id);
  const [formError, setFormError] = useState<Error | null>(null);
  const [saved, setSaved] = useState(false);

  const playMode = tournament.playMode ?? 'SETS';
  const relay = playMode === 'RELAY';
  const disciplines = useMemo(() => tournament.disciplines ?? [], [tournament.disciplines]);
  const pointsToWin = tournament.scoring?.pointsToWin ?? 21;
  const relayStep = tournament.relayStep ?? null;
  const schema = useMemo(
    () => teamRulesSchema({ disciplines, playMode, relayStep, pointsToWin }),
    [disciplines, playMode, relayStep, pointsToWin],
  );

  const form = useForm<TeamRulesValues>({
    resolver: zodResolver(schema),
    defaultValues: toTeamRulesValues(rules),
    mode: 'onChange',
  });
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = form;

  const genderMode = useWatch({ control, name: 'genderMode' });
  const simultaneous = useWatch({ control, name: 'simultaneousMatches' });
  const slots = useWatch({ control, name: 'slots' }) ?? [];
  const maxMatches = useWatch({ control, name: 'maxMatchesPerPlayer' });
  const combinations = useWatch({ control, name: 'forbiddenCombinations' }) ?? [];
  const [minWomen, minMen, minPlayers] = useWatch({
    control,
    name: ['minWomen', 'minMen', 'minPlayers'],
  });
  const needed = neededPlayers(
    slots.map((s) => s.discipline),
    Number.isInteger(maxMatches) ? maxMatches : null,
    combinations.map(({ first, second }) => [first, second]),
  );
  const mixed = genderMode === 'MIXED';
  const short = mixed
    ? minWomen < needed.women || minMen < needed.men
    : minPlayers < needed.players;
  const locked = rules?.locked ?? false;

  const submit = async (values: TeamRulesValues) => {
    setFormError(null);
    setSaved(false);
    try {
      const updated = await save.mutateAsync(toTeamRulesRequest(values, playMode));
      reset(toTeamRulesValues(updated));
      setSaved(true);
    } catch (error) {
      setFormError(error instanceof Error ? error : new Error(String(error)));
    }
  };

  return (
    <FormProvider {...form}>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-5">
        {locked && <p className="bg-sable-100 rounded-md p-3 text-sm">{t('teams.rules.locked')}</p>}
        {!rules && !locked && (
          <p className="bg-sunset-50 text-sunset-800 rounded-md p-3 text-sm">
            {t('teams.rules.notSaved')}
          </p>
        )}
        {formError && <ErrorMessage>{errorMessage(formError)}</ErrorMessage>}

        <fieldset disabled={locked} className="space-y-5">
          <Section title={t('teams.rules.size')}>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              {GENDER_MODES.map((mode) => (
                <label key={mode} className="text-sable-800 flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    value={mode}
                    className="accent-lagon-600 size-4"
                    {...register('genderMode')}
                  />
                  {t(`teams.rules.genderModes.${mode}`)}
                </label>
              ))}
            </div>
            {mixed ? (
              <div className="grid gap-4 sm:grid-cols-4">
                <Field label={t('teams.rules.minWomen')} error={errors.minWomen?.message}>
                  <input
                    type="number"
                    min={0}
                    className={numberInput}
                    {...register('minWomen', { valueAsNumber: true, deps: ['maxWomen'] })}
                  />
                </Field>
                <Field label={t('teams.rules.maxWomen')} error={errors.maxWomen?.message}>
                  <input
                    type="number"
                    min={0}
                    className={numberInput}
                    {...register('maxWomen', { valueAsNumber: true })}
                  />
                </Field>
                <Field label={t('teams.rules.minMen')} error={errors.minMen?.message}>
                  <input
                    type="number"
                    min={0}
                    className={numberInput}
                    {...register('minMen', { valueAsNumber: true, deps: ['maxMen'] })}
                  />
                </Field>
                <Field label={t('teams.rules.maxMen')} error={errors.maxMen?.message}>
                  <input
                    type="number"
                    min={0}
                    className={numberInput}
                    {...register('maxMen', { valueAsNumber: true })}
                  />
                </Field>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-4">
                <Field label={t('teams.rules.minPlayers')} error={errors.minPlayers?.message}>
                  <input
                    type="number"
                    min={1}
                    className={numberInput}
                    {...register('minPlayers', { valueAsNumber: true, deps: ['maxPlayers'] })}
                  />
                </Field>
                <Field label={t('teams.rules.maxPlayers')} error={errors.maxPlayers?.message}>
                  <input
                    type="number"
                    min={1}
                    className={numberInput}
                    {...register('maxPlayers', { valueAsNumber: true })}
                  />
                </Field>
              </div>
            )}
            <p className={`text-xs ${short ? 'text-sunset-800' : 'text-sable-600'}`}>
              {mixed
                ? t('teams.rules.neededMixed', { women: needed.women, men: needed.men })
                : t('teams.rules.neededPlayers', { count: needed.players })}
              {short && ` ${t('teams.rules.minimumShort')}`}
            </p>
            <Field label={t('teams.rules.rosterRule')} hint={t('teams.rules.rosterRuleHint')}>
              <select className={inputClass} {...register('rosterRule')}>
                {ROSTER_RULES.map((rule) => (
                  <option key={rule} value={rule}>
                    {t(`teams.rules.rosterRules.${rule}`)}
                  </option>
                ))}
              </select>
            </Field>
          </Section>

          <Section
            title={t('teams.rules.composition')}
            hint={relay ? t('teams.rules.compositionRelayHint') : t('teams.rules.compositionHint')}
          >
            <TieCompositionField
              disciplines={disciplines}
              relay={relay && relayStep ? { step: relayStep, target: pointsToWin } : null}
            />
          </Section>

          <Section title={t('teams.rules.playing')}>
            {relay ? (
              <p className="text-sable-600 text-sm">{t('teams.rules.relayPlaying')}</p>
            ) : (
              <>
                <fieldset className="space-y-1">
                  <legend className="text-sable-800 text-sm font-medium">
                    {t('teams.rules.matchOrder')}
                  </legend>
                  {MATCH_ORDERS.map((order) => (
                    <label key={order} className="text-sable-800 flex items-start gap-2 text-sm">
                      <input
                        type="radio"
                        value={order}
                        className="accent-lagon-600 mt-0.5 size-4"
                        {...register('matchOrder')}
                      />
                      <span>
                        {t(`teams.rules.matchOrders.${order}`)}
                        <span className="text-sable-600 block text-xs">
                          {t(`teams.rules.matchOrderHints.${order}`)}
                        </span>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <label className="text-sable-800 flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="accent-lagon-600 size-4"
                    {...register('simultaneousMatches')}
                  />
                  {t('teams.rules.simultaneousMatches')}
                </label>
                {simultaneous && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label={t('teams.rules.maxCourtsPerTie')}
                      error={errors.maxCourtsPerTie?.message}
                      hint={t('teams.rules.maxCourtsPerTieHint')}
                    >
                      <input
                        type="number"
                        min={1}
                        className={numberInput}
                        {...register('maxCourtsPerTie', { valueAsNumber: true })}
                      />
                    </Field>
                  </div>
                )}
              </>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={t('teams.rules.lineupDeadline')}
                error={errors.lineupDeadlineMinutes?.message}
                hint={t('teams.rules.lineupDeadlineHint')}
              >
                <input
                  type="number"
                  min={0}
                  className={numberInput}
                  {...register('lineupDeadlineMinutes', { valueAsNumber: true })}
                />
              </Field>
            </div>
          </Section>

          <Section title={t('teams.rules.lineupRules')} hint={t('teams.rules.lineupRulesHint')}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={t('teams.rules.maxMatchesPerPlayer')}
                error={errors.maxMatchesPerPlayer?.message}
                hint={t('teams.rules.maxMatchesPerPlayerHint')}
              >
                <input
                  type="number"
                  min={1}
                  className={numberInput}
                  {...register('maxMatchesPerPlayer', { valueAsNumber: true, deps: SIZE_LIMITS })}
                />
              </Field>
            </div>
            {mixed && <p className="text-sable-600 text-xs">{t('teams.rules.gendersAlways')}</p>}
            <label className="text-sable-800 flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-lagon-600 mt-0.5 size-4"
                {...register('strengthOrder')}
              />
              <span>
                {t('teams.rules.strengthOrder')}
                <span className="text-sable-600 block text-xs">
                  {t('teams.rules.strengthOrderHint')}
                </span>
              </span>
            </label>
            <div className="space-y-2">
              <p className="text-sable-800 text-sm font-medium">
                {t('teams.rules.forbiddenCombinations')}
              </p>
              <p className="text-sable-600 text-xs">{t('teams.rules.forbiddenCombinationsHint')}</p>
              <TieCombinationsField />
            </div>
          </Section>

          <Section title={t('teams.rules.tiePoints')} hint={t('teams.rules.tiePointsHint')}>
            <div className="grid gap-4 sm:grid-cols-4">
              {(['win', 'draw', 'loss', 'forfeit'] as const).map((result) => (
                <Field
                  key={result}
                  label={t(`teams.rules.tieResults.${result}`)}
                  error={errors.tiePoints?.[result]?.message}
                >
                  <input
                    type="number"
                    min={0}
                    max={10}
                    className={numberInput}
                    {...register(`tiePoints.${result}`, { valueAsNumber: true })}
                  />
                </Field>
              ))}
            </div>
          </Section>

          <Section title={t('teams.rules.tieBreaksTitle')} hint={t('teams.rules.tieBreaksHint')}>
            <TieBreaksField />
          </Section>
        </fieldset>

        {!locked && (
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={isSubmitting || (rules !== null && !isDirty)}>
              {isSubmitting ? t('rules.saving') : t('teams.rules.save')}
            </Button>
            {saved && !isDirty && (
              <span className="text-lagon-700 text-sm">{t('teams.rules.saved')}</span>
            )}
          </div>
        )}
      </form>
    </FormProvider>
  );
}

export function TeamRulesForm({ tournament }: { tournament: Tournament }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const rules = useTeamRules(tournament.id);

  if (rules.isPending) return <p className="text-sable-600">{t('common.loading')}</p>;
  if (rules.isError) return <ErrorMessage>{errorMessage(rules.error)}</ErrorMessage>;
  return (
    <TeamRulesEditor
      key={rules.data?.locked ? 'locked' : 'open'}
      tournament={tournament}
      rules={rules.data}
    />
  );
}
