import { useState } from 'react';
import { ArrowDown01Icon, ArrowUp01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useTranslation } from 'react-i18next';
import type { Court, TeamRules, Tie, Tournament } from '@/api/models';
import { Button } from '@/components/ui/Button';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { inputClass, secondaryButtonClass } from '@/components/ui/styles';
import { playerName } from '@/features/registrations/format';
import { courtsFrom } from '@/features/schedule/grid';
import {
  keptSlots,
  proposeOrder,
  restWarnings,
  tieCourtCount,
  tieTimeline,
} from '@/features/schedule/tie-planner';
import { formatTime } from '@/lib/dates';
import { useErrorMessage } from '@/lib/use-error-message';
import { useSetTieOrder, useTieMatches, useUpdateTie } from '../lineups-api';

const MINUTE = 60_000;

export function TieOrderPanel({
  tie,
  rules,
  tournament,
  courts,
}: {
  tie: Tie;
  rules: TeamRules;
  tournament: Pick<Tournament, 'playMode' | 'averageMatchMinutes' | 'minimumRestMinutes'>;
  courts: Court[];
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const tieMatches = useTieMatches(tie.id);
  const setOrder = useSetTieOrder(tie.id);
  const update = useUpdateTie(tie.id);
  const [draft, setDraft] = useState(tie.order);
  const relay = tournament.playMode === 'RELAY';
  const duration = (tournament.averageMatchMinutes ?? 25) * MINUTE;
  const rest = tournament.minimumRestMinutes * MINUTE;
  const activeCount = courts.filter((c) => c.active).length;
  const maxCourts = tieCourtCount({ ...tie, maxCourts: null }, rules, relay, activeCount);
  const courtCount = tie.plannedCourtIds.length || tieCourtCount(tie, rules, relay, activeCount);
  const entries = tieMatches.data ?? [];
  const players = new Map(
    entries.map((e) => [e.slot, [...e.playersA, ...e.playersB].map((p) => p.id)]),
  );
  const names = new Map(
    entries.flatMap((e) => [...e.playersA, ...e.playersB]).map((p) => [p.id, playerName(p)]),
  );
  const known = entries.some((e) => e.playersA.length > 0 || e.playersB.length > 0);
  const { keep } = keptSlots(
    tie.order,
    entries.map((e) => ({ tieSlot: e.slot, status: e.match.status })),
  );
  const timeline = tieTimeline(draft, players, courtCount, duration);
  const warnings = known ? restWarnings(timeline, players, duration, rest) : [];
  const start = tie.startsAt ? Date.parse(tie.startsAt) : null;
  const dirty = draft.join() !== tie.order.join();
  const label = (slot: number) => rules.slots.find((s) => s.slot === slot)?.label ?? String(slot);
  const courtNumber = (index: number) =>
    courts.find((c) => c.id === tie.plannedCourtIds[index])?.number ?? index + 1;
  const pending = setOrder.isPending || update.isPending;
  const error = setOrder.error ?? update.error;

  const move = (index: number, by: number) => {
    const next = [...draft];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    setDraft(next);
  };

  return (
    <section
      className="space-y-3 rounded-lg bg-white p-4 shadow-sm"
      aria-labelledby={`order-${tie.id}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id={`order-${tie.id}`} className="font-display text-base font-semibold">
            {t('schedule.tie.orderTitle')}
          </h3>
          <p className="text-sable-600 text-sm">
            {relay
              ? t('schedule.tie.orderRelay')
              : rules.matchOrder === 'REST'
                ? t('schedule.tie.orderRest')
                : t('schedule.tie.orderFixed')}
          </p>
        </div>
        {!relay && rules.simultaneousMatches && tie.startsAt && tie.plannedCourtIds.length > 0 && (
          <label className="block">
            <span className="text-sable-800 text-sm font-medium">{t('schedule.tie.courts')}</span>
            <select
              value={courtCount}
              disabled={pending || keep > 0}
              onChange={(e) => {
                const count = Number(e.target.value);
                update.mutate({
                  maxCourts: count,
                  plannedCourtIds: courtsFrom(courts, tie.plannedCourtIds[0], count),
                });
              }}
              className={inputClass}
            >
              {Array.from({ length: Math.max(maxCourts, activeCount) }, (_, i) => i + 1).map(
                (n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ),
              )}
            </select>
          </label>
        )}
      </header>

      <ol className="divide-sable-100 border-sable-200 divide-y rounded-md border">
        {draft.map((slot, index) => {
          const entry = entries.find((e) => e.slot === slot);
          const at = timeline[index];
          const locked = relay || index < keep;
          const flagged = warnings.some((w) => w.slot === slot);
          return (
            <li
              key={slot}
              className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm ${flagged ? 'bg-red-50' : ''}`}
            >
              <span className="text-sable-500 w-5 tabular-nums">{index + 1}</span>
              <span className="w-12 font-semibold">{label(slot)}</span>
              <span className="text-sable-600 w-36 text-xs tabular-nums">
                {start !== null && at
                  ? `${formatTime(new Date(start + at.start).toISOString())} · ${t('courts.label', { number: courtNumber(at.court) })}`
                  : t('captain.noTime')}
              </span>
              <span className="min-w-0 flex-1 truncate">
                {entry && known
                  ? `${entry.playersA.map(playerName).join(' / ') || '—'} ${t('teams.ties.versus')} ${entry.playersB.map(playerName).join(' / ') || '—'}`
                  : ''}
              </span>
              {index < keep ? (
                <span className="text-sable-500 text-xs">{t('schedule.tie.started')}</span>
              ) : (
                !locked && (
                  <span className="flex gap-1">
                    <button
                      type="button"
                      disabled={pending || index <= keep}
                      onClick={() => move(index, -1)}
                      aria-label={t('schedule.tie.up', { slot: label(slot) })}
                      className="text-sable-600 hover:bg-sable-100 rounded p-1 disabled:opacity-30"
                    >
                      <HugeiconsIcon icon={ArrowUp01Icon} size={16} />
                    </button>
                    <button
                      type="button"
                      disabled={pending || index === draft.length - 1}
                      onClick={() => move(index, 1)}
                      aria-label={t('schedule.tie.down', { slot: label(slot) })}
                      className="text-sable-600 hover:bg-sable-100 rounded p-1 disabled:opacity-30"
                    >
                      <HugeiconsIcon icon={ArrowDown01Icon} size={16} />
                    </button>
                  </span>
                )
              )}
            </li>
          );
        })}
      </ol>

      {known ? (
        warnings.length > 0 ? (
          <ul className="space-y-1 text-sm text-red-800">
            {warnings.map((w) => (
              <li key={`${w.slot}-${w.playerId}`}>
                {t('schedule.tie.restWarning', {
                  player: names.get(w.playerId) ?? '?',
                  slot: label(w.slot),
                  minutes: w.restMinutes,
                  rest: tournament.minimumRestMinutes,
                })}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-lagon-800 text-sm">
            {t('schedule.tie.noWarning', { rest: tournament.minimumRestMinutes })}
          </p>
        )
      ) : (
        <p className="text-sable-600 text-sm">{t('schedule.tie.noPlayers')}</p>
      )}

      {error && <ErrorMessage>{errorMessage(error)}</ErrorMessage>}

      {!relay && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={!dirty || pending} onClick={() => setOrder.mutate(draft)}>
            {t('schedule.tie.save')}
          </Button>
          {known && (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                setDraft(
                  proposeOrder({ order: draft, players, courts: courtCount, duration, rest, keep }),
                )
              }
              className={secondaryButtonClass}
            >
              {t('schedule.tie.propose')}
            </button>
          )}
          {dirty && (
            <button
              type="button"
              disabled={pending}
              onClick={() => setDraft(tie.order)}
              className={secondaryButtonClass}
            >
              {t('schedule.tie.reset')}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
