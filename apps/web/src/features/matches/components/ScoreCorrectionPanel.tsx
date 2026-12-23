import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Match, ScoringRules } from '@/api/models';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { useErrorMessage } from '@/lib/use-error-message';
import { useCorrectScore, useScoreCorrections } from '../api';
import type { MatchLabels } from '../labels';
import { ScoreCorrectionForm } from './ScoreCorrectionForm';
import { ScoreCorrectionHistory } from './ScoreCorrectionHistory';

export function ScoreCorrectionPanel({
  match,
  labels,
  rules,
  onClose,
}: {
  match: Match;
  labels: MatchLabels;
  rules: ScoringRules;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const correct = useCorrectScore(match.tournamentId);
  const history = useScoreCorrections(match.id);
  const [editing, setEditing] = useState(true);
  const canCorrect = match.status === 'FINISHED';

  return (
    <div className="border-sable-200 basis-full space-y-3 border-t pt-3">
      {editing && canCorrect ? (
        <ScoreCorrectionForm
          key={match.stateVersion}
          match={match}
          labels={labels}
          rules={rules}
          pending={correct.isPending}
          error={correct.error ? errorMessage(correct.error) : null}
          onCancel={onClose}
          onSubmit={(input) =>
            correct.mutate({ match, ...input }, { onSuccess: () => setEditing(false) })
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {correct.isSuccess && (
            <p role="status" className="text-lagon-800 text-sm">
              {t('matches.correction.saved')}
            </p>
          )}
          <div className="ml-auto flex gap-3">
            {canCorrect && (
              <button
                type="button"
                onClick={() => {
                  correct.reset();
                  setEditing(true);
                }}
                className="text-lagon-700 text-sm hover:underline"
              >
                {t('matches.correction.again')}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="text-sable-600 text-sm hover:underline"
            >
              {t('matches.correction.close')}
            </button>
          </div>
        </div>
      )}
      {history.isError && <ErrorMessage>{errorMessage(history.error)}</ErrorMessage>}
      {history.data && (
        <ScoreCorrectionHistory match={match} corrections={history.data} labels={labels} />
      )}
    </div>
  );
}
