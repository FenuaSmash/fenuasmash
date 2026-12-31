import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Match, MatchSide, ScoringRules } from '@/api/models';
import { ConfirmDialog, Dialog } from '@/components/ui/ConfirmDialog';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { useErrorMessage } from '@/lib/use-error-message';
import { useChangeMatchStatus, useEnterScore, useUpdateOfficials } from '../api';
import type { MatchLabels } from '../labels';
import { ACTION_STATUS, DANGER_ACTIONS, type MatchAction } from '../match-menu';
import { MatchHeading } from './MatchSides';
import { OfficialsForm } from './OfficialsForm';
import { ScoreEntry, type ScoreEntryResult } from './ScoreEntry';

export type PendingAction = { match: Match; action: MatchAction };

const matchTitle = (match: Match, labels: MatchLabels, versus: string) =>
  `${labels.side(match, 'A')?.name ?? '?'} ${versus} ${labels.side(match, 'B')?.name ?? '?'}`;

export function MatchActionDialog({
  pending: current,
  labels,
  rules,
  onClose,
  onDone,
}: {
  pending: PendingAction | null;
  labels: MatchLabels;
  rules: ScoringRules;
  onClose: () => void;
  onDone?: (done: PendingAction) => void;
}) {
  if (!current) return null;
  return (
    <ActionDialog
      key={`${current.match.id}-${current.action}`}
      current={current}
      labels={labels}
      rules={rules}
      onClose={onClose}
      onDone={onDone}
    />
  );
}

function ActionDialog({
  current,
  labels,
  rules,
  onClose,
  onDone,
}: {
  current: PendingAction;
  labels: MatchLabels;
  rules: ScoringRules;
  onClose: () => void;
  onDone?: (done: PendingAction) => void;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { match, action } = current;
  const changeStatus = useChangeMatchStatus(match.tournamentId);
  const enterScore = useEnterScore(match.tournamentId);
  const officials = useUpdateOfficials(match.tournamentId);
  const [winner, setWinner] = useState<MatchSide | null>(null);

  const finish = () => {
    onClose();
    onDone?.(current);
  };
  const title = matchTitle(match, labels, t('matches.versus'));
  const name = (side: MatchSide) => labels.side(match, side)?.name ?? t('matches.unknownSide');

  if (action === 'enterScore') {
    const submit = ({ games, outcome, winner: retired }: ScoreEntryResult) =>
      enterScore.submit(match, { games, outcome, winner: retired }, finish);
    return (
      <Dialog open wide title={t('matches.entry.title', { match: title })} onClose={onClose}>
        <div className="mb-3">
          <MatchHeading match={match} labels={labels} />
        </div>
        <ScoreEntry
          match={match}
          labels={labels}
          rules={rules}
          pending={enterScore.isPending}
          error={enterScore.error ? errorMessage(enterScore.error) : null}
          onCancel={onClose}
          onSubmit={submit}
        />
      </Dialog>
    );
  }

  if (action === 'officials') {
    return (
      <Dialog open title={t('matches.menu.officials')} onClose={onClose}>
        <p className="text-sable-600 mb-3 text-sm">{title}</p>
        {officials.error && <ErrorMessage>{errorMessage(officials.error)}</ErrorMessage>}
        <OfficialsForm
          match={match}
          pending={officials.isPending}
          onCancel={onClose}
          onSubmit={(names) => officials.mutate({ match, ...names }, { onSuccess: finish })}
        />
      </Dialog>
    );
  }

  const status = ACTION_STATUS[action];
  if (!status) return null;
  const walkover = action === 'walkover';

  return (
    <ConfirmDialog
      open
      title={t(`matches.confirm.${action as ConfirmedKey}.title`)}
      confirmLabel={t(`matches.confirm.${action as ConfirmedKey}.confirm`)}
      danger={DANGER_ACTIONS.includes(action)}
      pending={changeStatus.isPending}
      disabled={walkover && winner === null}
      onCancel={onClose}
      onConfirm={() =>
        changeStatus.mutate(
          {
            match,
            status,
            winner: walkover ? winner : null,
            outcome: null,
          },
          { onSuccess: finish },
        )
      }
    >
      <p className="text-sable-900 font-medium">{title}</p>
      <p>{t(`matches.confirm.${action as ConfirmedKey}.text`)}</p>
      {walkover && (
        <fieldset className="space-y-1">
          <legend className="text-sable-800 font-medium">
            {t('matches.result.walkoverWinner')}
          </legend>
          {(['A', 'B'] as const).map((side) => (
            <label key={side} className="flex items-center gap-2 py-1">
              <input
                type="radio"
                name={`walkover-${match.id}`}
                checked={winner === side}
                onChange={() => setWinner(side)}
              />
              {name(side)}
            </label>
          ))}
        </fieldset>
      )}
      {changeStatus.error && <ErrorMessage>{errorMessage(changeStatus.error)}</ErrorMessage>}
    </ConfirmDialog>
  );
}

type ConfirmedKey =
  'playedLater' | 'backToQueue' | 'backToScheduled' | 'walkover' | 'cancel' | 'reopen';
