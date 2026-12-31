import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Lineup, LineupIssue, PlayerSummary, TeamRules } from '@/api/models';
import { Button } from '@/components/ui/Button';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { inputClass, secondaryButtonClass } from '@/components/ui/styles';
import { ApiError } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import {
  allowedGenders,
  choicesOf,
  disciplinePoints,
  isLineupCode,
  isTeamCode,
  lineupIssues,
  playersPerSlot,
  toLineupRequest,
  type SlotChoice,
} from '../lineup';
import { useSaveLineup } from '../lineups-api';

export function IssueText({ issue, roster }: { issue: LineupIssue; roster: PlayerSummary[] }) {
  const { t } = useTranslation();
  const player = roster.find((p) => p.id === issue.playerId);
  const text = isLineupCode(issue.code)
    ? t(`teams.lineup.issues.${issue.code}`)
    : isTeamCode(issue.code)
      ? t(`teams.issueDetails.${issue.code}`)
      : issue.message;
  return (
    <>
      {text}
      {player && ` (${player.firstName} ${player.lastName})`}
    </>
  );
}

export function LineupForm({
  tieId,
  teamId,
  rules,
  roster,
  lineup,
  teamIssues,
  organizer,
  onDone,
}: {
  tieId: string;
  teamId: string;
  rules: TeamRules;
  roster: PlayerSummary[];
  lineup: Lineup | null;
  teamIssues: LineupIssue[];
  organizer: boolean;
  onDone?: () => void;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const save = useSaveLineup(tieId, teamId);
  const [choices, setChoices] = useState<SlotChoice[]>(() => choicesOf(lineup, rules.slots));
  const [saved, setSaved] = useState<'draft' | 'sent' | null>(null);

  const live = lineupIssues(rules, roster, choices, { complete: false });
  const complete = [...teamIssues, ...lineupIssues(rules, roster, choices, { complete: true })];
  const serverIssues = save.error instanceof ApiError ? save.error.issues : [];
  const slotIssues = (slot: number) => live.filter((i) => i.slot === slot);
  const generalIssues = [...teamIssues, ...live.filter((i) => i.slot === null)];

  const choose = (slot: number, index: number, playerId: string) => {
    setSaved(null);
    setChoices((list) =>
      list.map((c) => {
        if (c.slot !== slot) return c;
        const ids = [...c.playerIds];
        ids[index] = playerId;
        return { ...c, playerIds: ids };
      }),
    );
  };

  const submit = (send: boolean) =>
    save.mutate(toLineupRequest(choices, send), {
      onSuccess: () => {
        setSaved(send ? 'sent' : 'draft');
        if (send) onDone?.();
      },
    });

  const matchCount = (playerId: string) =>
    choices.filter((c) => c.playerIds.includes(playerId)).length;

  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {rules.slots.map((slot) => {
          const choice = choices.find((c) => c.slot === slot.slot);
          const issues = slotIssues(slot.slot);
          return (
            <li
              key={slot.slot}
              className={`rounded-md border p-3 ${issues.length ? 'border-red-300 bg-red-50/40' : 'border-sable-200'}`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="w-12 shrink-0 text-sm font-semibold">{slot.label}</span>
                {Array.from({ length: playersPerSlot(slot.discipline) }, (_, index) => {
                  const genders = rules.disciplineGenders
                    ? allowedGenders(slot.discipline, index)
                    : ['MALE', 'FEMALE'];
                  const options = roster.filter((p) => genders.includes(p.gender));
                  const value = choice?.playerIds[index] ?? '';
                  return (
                    <label key={index} className="block min-w-48 flex-1">
                      <select
                        value={value}
                        onChange={(e) => choose(slot.slot, index, e.target.value)}
                        className={`${inputClass} mt-0`}
                        aria-label={t('teams.lineup.playerOf', {
                          slot: slot.label,
                          number: index + 1,
                        })}
                      >
                        <option value="">{t('teams.lineup.choose')}</option>
                        {options.map((p) => {
                          const points = disciplinePoints(slot.discipline, p.rankings);
                          return (
                            <option key={p.id} value={p.id}>
                              {p.firstName} {p.lastName}
                              {points !== null ? ` · ${Math.round(points)}` : ''}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                  );
                })}
              </div>
              {issues.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-sm text-red-800">
                  {issues.map((issue, i) => (
                    <li key={i}>
                      <IssueText issue={issue} roster={roster} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>

      <section className="bg-sable-50 rounded-md p-3 text-sm">
        <h4 className="text-sable-800 mb-1 font-medium">{t('teams.lineup.playersTitle')}</h4>
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {roster.map((p) => {
            const count = matchCount(p.id);
            const over = rules.maxMatchesPerPlayer !== null && count > rules.maxMatchesPerPlayer;
            return (
              <li key={p.id} className={over ? 'text-red-700' : count ? '' : 'text-sable-500'}>
                {p.firstName} {p.lastName}{' '}
                <span className="tabular-nums">
                  {rules.maxMatchesPerPlayer === null
                    ? `(${count})`
                    : `(${count}/${rules.maxMatchesPerPlayer})`}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {generalIssues.length > 0 && (
        <ul className="space-y-0.5 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {generalIssues.map((issue, i) => (
            <li key={i}>
              <IssueText issue={issue} roster={roster} />
            </li>
          ))}
        </ul>
      )}

      {save.isError && (
        <ErrorMessage>
          {errorMessage(save.error)}
          {serverIssues.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {serverIssues.map((issue, i) => (
                <li key={i}>
                  <IssueText issue={issue} roster={roster} />
                </li>
              ))}
            </ul>
          )}
        </ErrorMessage>
      )}
      {saved && (
        <p className="bg-lagon-50 text-lagon-800 rounded-md p-3 text-sm" role="status">
          {saved === 'draft'
            ? t('teams.lineup.draftSaved')
            : organizer
              ? t('teams.lineup.validatedSaved')
              : t('teams.lineup.sent')}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={save.isPending}
          onClick={() => submit(false)}
          className={secondaryButtonClass}
        >
          {t('teams.lineup.saveDraft')}
        </button>
        <Button
          type="button"
          disabled={save.isPending || complete.length > 0}
          onClick={() => submit(true)}
        >
          {organizer ? t('teams.lineup.saveValidated') : t('teams.lineup.send')}
        </Button>
        {complete.length > 0 && (
          <span className="text-sable-600 text-xs">
            {t('teams.lineup.toFix', { count: complete.length })}
          </span>
        )}
      </div>
    </div>
  );
}
