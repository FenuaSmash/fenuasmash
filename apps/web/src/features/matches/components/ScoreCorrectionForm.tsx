import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { CorrectScoreRequest, Match, MatchSide, ScoringRules } from '@/api/models';
import { Button } from '@/components/ui/Button';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Field } from '@/components/ui/Field';
import { inputClass } from '@/components/ui/styles';
import type { MatchLabels } from '../labels';
import { MAX_CORRECTION_GAMES, validateCorrection, type CorrectionIssue } from '../scoring';

type Row = { a: string; b: string };
type Outcome = CorrectScoreRequest['outcome'];
type FormIssue = CorrectionIssue | { code: 'gameEmpty'; game: number };

const toRows = (match: Match, rules: ScoringRules): Row[] => {
  const games = (match.score?.games ?? []).map((g) => ({ a: String(g.a), b: String(g.b) }));
  const missing = Math.max(0, rules.gamesToWin - games.length);
  return [...games, ...Array.from({ length: missing }, () => ({ a: '', b: '' }))];
};

const scoreInputClass = `${inputClass} mt-0 w-16 text-center tabular-nums`;

export function ScoreCorrectionForm({
  match,
  labels,
  rules,
  entry = false,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  match: Match;
  labels: MatchLabels;
  rules: ScoringRules;
  entry?: boolean;
  pending: boolean;
  error: string | null;
  onSubmit: (input: Omit<CorrectScoreRequest, 'stateVersion'>) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[]>(() => toRows(match, rules));
  const [outcome, setOutcome] = useState<Outcome>(
    match.outcome === 'RETIRED' ? 'RETIRED' : 'NORMAL',
  );
  const [winner, setWinner] = useState<MatchSide | null>(
    match.outcome === 'RETIRED' ? match.winner : null,
  );
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const name = (side: MatchSide) => labels.side(match, side)?.name ?? t('matches.unknownSide');
  const empty = rows.findIndex((r) => r.a.trim() === '' || r.b.trim() === '');
  const games = rows.map((r) => ({ a: Number(r.a), b: Number(r.b) }));
  const checked =
    empty >= 0
      ? { issue: { code: 'gameEmpty', game: empty + 1 } as FormIssue }
      : validateCorrection(games, outcome, outcome === 'RETIRED' ? winner : null, rules);
  const issue = 'issue' in checked ? checked.issue : null;

  const issueText = (value: FormIssue) => {
    const key = `matches.correction.issues.${value.code}` as const;
    return 'game' in value
      ? t(key, { game: value.game, points: rules.pointsToWin })
      : t(key, { points: rules.pointsToWin, max: MAX_CORRECTION_GAMES });
  };

  const setScore = (index: number, side: keyof Row, value: string) =>
    setRows((current) => current.map((r, i) => (i === index ? { ...r, [side]: value } : r)));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (issue) return;
    onSubmit({
      games,
      outcome,
      winner: outcome === 'RETIRED' ? winner : null,
      reason: reason.trim() || null,
    });
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      className="border-sable-200 bg-sable-50 space-y-3 rounded-md border p-3"
    >
      <table className="text-sm">
        <thead>
          <tr className="text-sable-600 text-xs">
            <th />
            {(['A', 'B'] as const).map((side) => (
              <th key={side} scope="col" className="max-w-32 truncate px-1 pb-1 font-medium">
                {name(side)}
              </th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              <th scope="row" className="text-sable-700 pr-3 text-left text-xs font-medium">
                {t('matches.correction.game', { number: index + 1 })}
              </th>
              {(['a', 'b'] as const).map((side) => (
                <td key={side} className="px-1 py-0.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={99}
                    value={row[side]}
                    onChange={(e) => setScore(index, side, e.target.value)}
                    aria-label={`${t('matches.correction.game', { number: index + 1 })} · ${name(side === 'a' ? 'A' : 'B')}`}
                    className={scoreInputClass}
                  />
                </td>
              ))}
              <td className="pl-1">
                {rows.length > 1 && index === rows.length - 1 && (
                  <button
                    type="button"
                    onClick={() => setRows((current) => current.slice(0, -1))}
                    className="text-sable-600 text-xs hover:underline"
                  >
                    {t('matches.correction.removeGame')}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length < MAX_CORRECTION_GAMES && (
        <button
          type="button"
          onClick={() => setRows((current) => [...current, { a: '', b: '' }])}
          className="text-lagon-700 text-sm hover:underline"
        >
          {t('matches.correction.addGame')}
        </button>
      )}

      <fieldset className="space-y-1">
        <legend className="text-sable-800 text-sm font-medium">
          {t('matches.correction.outcome')}
        </legend>
        {(['NORMAL', 'RETIRED'] as const).map((value) => (
          <label key={value} className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={`outcome-${match.id}`}
              checked={outcome === value}
              onChange={() => setOutcome(value)}
            />
            {t(`matches.correction.outcomes.${value}`)}
          </label>
        ))}
      </fieldset>

      {outcome === 'RETIRED' && (
        <fieldset className="space-y-1">
          <legend className="text-sable-800 text-sm font-medium">
            {t('matches.correction.retiredWinner')}
          </legend>
          {(['A', 'B'] as const).map((side) => (
            <label key={side} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name={`winner-${match.id}`}
                checked={winner === side}
                onChange={() => setWinner(side)}
              />
              {name(side)}
            </label>
          ))}
        </fieldset>
      )}

      {!entry && (
        <Field label={t('matches.correction.reason')}>
          <textarea
            rows={2}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('matches.correction.reasonPlaceholder')}
            className={inputClass}
          />
        </Field>
      )}

      {'winner' in checked && (
        <p className="text-lagon-800 text-sm">
          {t('matches.correction.preview', { winner: name(checked.winner) })}
        </p>
      )}
      {submitted && issue && <p className="text-sm text-red-700">{issueText(issue)}</p>}
      {error && <ErrorMessage>{error}</ErrorMessage>}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="text-sable-600 text-sm hover:underline">
          {t('common.cancel')}
        </button>
        <Button type="submit" disabled={pending}>
          {entry ? t('matches.board.saveScore') : t('matches.correction.save')}
        </Button>
      </div>
    </form>
  );
}
