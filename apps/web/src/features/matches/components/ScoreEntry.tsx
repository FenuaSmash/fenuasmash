import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameScore, Match, MatchSide, ScoringRules } from '@/api/models';
import { Button } from '@/components/ui/Button';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Field } from '@/components/ui/Field';
import { inputClass, secondaryButtonClass } from '@/components/ui/styles';
import { RelayLine } from '@/features/teams/components/RelayLine';
import { matchScoring, relayStartIssue } from '@/features/teams/results';
import type { MatchLabels } from '../labels';
import {
  confirmSuggestions,
  entryGames,
  initialRows,
  moveBox,
  recapScores,
  rowIssues,
  typeScore,
  type BoxMove,
  type EntryBox,
  type EntryOutcome,
  type RowIssue,
} from '../score-entry';
import { MAX_CORRECTION_GAMES, validateCorrection, type CorrectionIssue } from '../scoring';

export type ScoreEntryResult = {
  games: GameScore[];
  outcome: EntryOutcome;
  winner: MatchSide | null;
  reason: string | null;
};

const ROW_ISSUE_KEYS = {
  empty: 'gameEmpty',
  incomplete: 'gameIncomplete',
  impossible: 'gameImpossible',
  afterWin: 'afterWin',
} as const satisfies Record<RowIssue, string>;

const KEY_MOVES: Record<string, BoxMove> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  Enter: 'next',
};

const SIDES: { side: MatchSide; box: EntryBox }[] = [
  { side: 'A', box: 'a' },
  { side: 'B', box: 'b' },
];

export function ScoreEntry({
  match,
  labels,
  rules: baseRules,
  large = false,
  withReason = false,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  match: Match;
  labels: MatchLabels;
  rules: ScoringRules;
  large?: boolean;
  withReason?: boolean;
  pending: boolean;
  error: string | null;
  onSubmit: (result: ScoreEntryResult) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const rules = matchScoring(match, baseRules);
  const relayStart = match.relayStart ?? null;
  const [rows, setRows] = useState(() =>
    initialRows(match.score?.games ?? (relayStart ? [relayStart] : []), rules),
  );
  const [outcome, setOutcome] = useState<EntryOutcome>(
    match.outcome === 'RETIRED' ? 'RETIRED' : 'NORMAL',
  );
  const [retiredWinner, setRetiredWinner] = useState<MatchSide | null>(
    match.outcome === 'RETIRED' ? match.winner : null,
  );
  const [reason, setReason] = useState('');
  const [validated, setValidated] = useState(false);
  const [recap, setRecap] = useState<{ games: GameScore[]; winner: MatchSide } | null>(null);
  const boxes = useRef(new Map<string, HTMLInputElement>());

  const onBoxKey = (e: KeyboardEvent<HTMLInputElement>, row: number, box: EntryBox) => {
    const move = KEY_MOVES[e.key];
    if (!move || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const target = moveBox({ row, box }, move, rows.length);
    if (!target) {
      if (move !== 'next') e.preventDefault();
      return;
    }
    e.preventDefault();
    boxes.current.get(`${target.row}-${target.box}`)?.focus();
  };

  const sideName = (side: MatchSide) => labels.side(match, side)?.name ?? t('matches.unknownSide');
  const sideClub = (side: MatchSide) => labels.club(side === 'A' ? match.sideA : match.sideB);
  const issues = rowIssues(rows, outcome, rules);
  const rowText = (issue: RowIssue, index: number) =>
    t(`matches.correction.issues.${ROW_ISSUE_KEYS[issue]}`, {
      game: index + 1,
      points: rules.pointsToWin,
    });
  const shownIssue = (issue: RowIssue | null, index: number) => {
    if (!issue) return null;
    if (validated) return issue;
    const row = rows[index];
    const filled = row.a.trim() !== '' && row.b.trim() !== '';
    return filled && (issue === 'impossible' || issue === 'afterWin') ? issue : null;
  };

  const matchIssueText = (issue: CorrectionIssue) =>
    'game' in issue
      ? null
      : t(`matches.correction.issues.${issue.code}`, {
          points: rules.pointsToWin,
          max: MAX_CORRECTION_GAMES,
        });

  const games = entryGames(rows, outcome);
  const checked = validateCorrection(
    games,
    outcome,
    outcome === 'RETIRED' ? retiredWinner : null,
    rules,
  );

  const belowStart = Boolean(relayStart && games[0] && relayStartIssue(games[0], relayStart));

  const validate = (e: FormEvent) => {
    e.preventDefault();
    setRows(confirmSuggestions(rows));
    setValidated(true);
    if (issues.some(Boolean) || 'issue' in checked || belowStart) return;
    setRecap({ games, winner: checked.winner });
  };

  const boxClass = (suggested: boolean, hasIssue: boolean) =>
    `${inputClass} mt-0 text-center tabular-nums ${
      large ? 'h-16 w-24 text-3xl' : 'h-11 w-20 text-lg'
    } ${suggested ? 'text-sable-400 italic' : 'text-sable-900'} ${
      hasIssue ? 'border-red-400' : ''
    }`;

  if (recap) {
    const loser = recap.winner === 'A' ? 'B' : 'A';
    return (
      <div className="space-y-4" aria-live="polite">
        <div className="bg-lagon-50 border-lagon-200 rounded-lg border p-4 text-center">
          <p className="text-sable-600 text-xs tracking-wide uppercase">
            {t('matches.entry.winner')}
          </p>
          <p className={`font-display text-lagon-800 font-bold ${large ? 'text-3xl' : 'text-xl'}`}>
            {sideName(recap.winner)}
          </p>
          <p className={`font-display tabular-nums ${large ? 'text-3xl' : 'text-xl'} mt-1`}>
            {recapScores(recap.games, recap.winner) || '–'}
          </p>
          <p className="text-sable-600 mt-1 text-sm">
            {outcome === 'RETIRED'
              ? t('matches.entry.retiredRecap', { name: sideName(loser) })
              : t('matches.entry.playedRecap', { name: sideName(loser) })}
          </p>
          {withReason && reason.trim() && (
            <p className="text-sable-600 mt-1 text-sm italic">{reason.trim()}</p>
          )}
        </div>
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => setRecap(null)}
            className={`${secondaryButtonClass} ${large ? 'px-6 py-3 text-base' : ''}`}
          >
            {t('matches.entry.edit')}
          </button>
          <Button
            type="button"
            disabled={pending}
            autoFocus
            className={large ? 'px-8 py-3 text-base' : ''}
            onClick={() =>
              onSubmit({
                games: recap.games,
                outcome,
                winner: outcome === 'RETIRED' ? recap.winner : null,
                reason: withReason ? reason.trim() || null : null,
              })
            }
          >
            {t('matches.entry.confirm')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={validate} noValidate className="space-y-4">
      <RelayLine match={match} className={large ? 'text-base' : ''} />
      <table className="w-full table-fixed">
        <thead>
          <tr>
            <th className={large ? 'w-24' : 'w-16'}>
              <span className="sr-only">{t('matches.entry.game')}</span>
            </th>
            {SIDES.map(({ side }) => (
              <th key={side} scope="col" className="px-2 pb-2 text-center align-bottom">
                <span
                  className={`text-sable-900 block font-semibold ${large ? 'text-lg' : 'text-sm'}`}
                >
                  {sideName(side)}
                </span>
                {sideClub(side) && (
                  <span className="text-sable-600 block text-xs font-normal">{sideClub(side)}</span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const issue = shownIssue(issues[index], index);
            return (
              <tr key={index} className="align-top">
                <th
                  scope="row"
                  className={`text-sable-700 pt-3 text-left font-medium ${large ? 'text-base' : 'text-xs'}`}
                >
                  {t('matches.correction.game', { number: index + 1 })}
                </th>
                {SIDES.map(({ side, box }) => (
                  <td key={side} className="px-2 py-1 text-center">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={2}
                      autoComplete="off"
                      value={row[box]}
                      ref={(node) => {
                        const key = `${index}-${box}`;
                        if (node) boxes.current.set(key, node);
                        else boxes.current.delete(key);
                      }}
                      onFocus={(e) => {
                        e.target.select();
                        setRows((current) => confirmSuggestions(current, index));
                      }}
                      onMouseUp={(e) => e.preventDefault()}
                      onKeyDown={(e) => onBoxKey(e, index, box)}
                      onChange={(e) =>
                        setRows(
                          typeScore(rows, index, box, e.target.value.replace(/\D/g, ''), rules),
                        )
                      }
                      aria-label={`${t('matches.correction.game', { number: index + 1 })} · ${sideName(side)}`}
                      aria-invalid={issue ? true : undefined}
                      title={row.suggested === box ? t('matches.entry.suggested') : undefined}
                      className={boxClass(row.suggested === box, issue !== null)}
                    />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.map((_, index) => {
        const issue = shownIssue(issues[index], index);
        return (
          issue && (
            <p key={index} className="text-sm text-red-700">
              {rowText(issue, index)}
            </p>
          )
        );
      })}
      {rows.some((row) => row.suggested) && (
        <p className="text-sable-500 text-xs italic">{t('matches.entry.suggestionHint')}</p>
      )}

      <fieldset className="space-y-1">
        <legend className="text-sable-800 text-sm font-medium">
          {t('matches.correction.outcome')}
        </legend>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {(['NORMAL', 'RETIRED'] as const).map((value) => (
            <label
              key={value}
              className={`flex items-center gap-2 ${large ? 'py-2 text-base' : 'text-sm'}`}
            >
              <input
                type="radio"
                name={`outcome-${match.id}`}
                checked={outcome === value}
                onChange={() => setOutcome(value)}
                className={large ? 'h-5 w-5' : ''}
              />
              {t(`matches.correction.outcomes.${value}`)}
            </label>
          ))}
        </div>
      </fieldset>

      {outcome === 'RETIRED' && (
        <fieldset className="space-y-1">
          <legend className="text-sable-800 text-sm font-medium">
            {t('matches.correction.retiredWinner')}
          </legend>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {SIDES.map(({ side }) => (
              <label
                key={side}
                className={`flex items-center gap-2 ${large ? 'py-2 text-base' : 'text-sm'}`}
              >
                <input
                  type="radio"
                  name={`winner-${match.id}`}
                  checked={retiredWinner === side}
                  onChange={() => setRetiredWinner(side)}
                  className={large ? 'h-5 w-5' : ''}
                />
                {sideName(side)}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {withReason && (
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

      {validated && belowStart && relayStart && (
        <p className="text-sm text-red-700">
          {t('matches.entry.belowRelayStart', { a: relayStart.a, b: relayStart.b })}
        </p>
      )}
      {validated &&
        !issues.some(Boolean) &&
        'issue' in checked &&
        matchIssueText(checked.issue) && (
          <p className="text-sm text-red-700">{matchIssueText(checked.issue)}</p>
        )}
      {error && <ErrorMessage>{error}</ErrorMessage>}

      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className={`${secondaryButtonClass} ${large ? 'px-6 py-3 text-base' : ''}`}
        >
          {t('common.cancel')}
        </button>
        <Button type="submit" className={large ? 'px-8 py-3 text-base' : ''}>
          {t('matches.entry.validate')}
        </Button>
      </div>
    </form>
  );
}
