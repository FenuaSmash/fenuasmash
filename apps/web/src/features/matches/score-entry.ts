import type { GameScore, MatchSide, ScoringRules } from '@/api/models';
import { gameWinner, isFinishedGame } from './scoring';

export type EntryBox = 'a' | 'b';
export type EntryRow = { a: string; b: string; suggested: EntryBox | null };
export type EntryOutcome = 'NORMAL' | 'RETIRED';
export type RowIssue = 'empty' | 'incomplete' | 'impossible' | 'afterWin';

const EMPTY_ROW: EntryRow = { a: '', b: '', suggested: null };
const other = (box: EntryBox): EntryBox => (box === 'a' ? 'b' : 'a');

export const maxRows = (rules: ScoringRules) => 2 * rules.gamesToWin - 1;
const minRows = (rules: ScoringRules) => Math.min(2, maxRows(rules));

const parse = (value: string) => {
  const trimmed = value.trim();
  if (!/^\d{1,2}$/.test(trimmed)) return null;
  return Number(trimmed);
};

export const rowGame = (row: EntryRow): GameScore | null => {
  const a = parse(row.a);
  const b = parse(row.b);
  return a === null || b === null ? null : { a, b };
};

const isEmptyRow = (row: EntryRow) => row.a.trim() === '' && row.b.trim() === '';

export function suggestOther(value: string, rules: ScoringRules): number | null {
  const points = parse(value);
  return points !== null && points <= rules.pointsToWin - 2 ? rules.pointsToWin : null;
}

function gamesTally(rows: EntryRow[], rules: ScoringRules) {
  const won = { A: 0, B: 0 };
  for (const row of rows) {
    const game = rowGame(row);
    if (!game || !isFinishedGame(game.a, game.b, rules)) continue;
    const winner = gameWinner(game.a, game.b, rules);
    if (winner) won[winner] += 1;
  }
  return won;
}

const needsAnotherRow = (rows: EntryRow[], rules: ScoringRules) => {
  const finished = rows.every((row) => {
    const game = rowGame(row);
    return game !== null && isFinishedGame(game.a, game.b, rules);
  });
  if (!finished) return false;
  const won = gamesTally(rows, rules);
  return won.A < rules.gamesToWin && won.B < rules.gamesToWin;
};

export function fitRows(rows: EntryRow[], rules: ScoringRules): EntryRow[] {
  const fitted = [...rows];
  while (
    fitted.length > minRows(rules) &&
    isEmptyRow(fitted[fitted.length - 1]) &&
    !needsAnotherRow(fitted.slice(0, -1), rules)
  ) {
    fitted.pop();
  }
  while (fitted.length < minRows(rules)) fitted.push({ ...EMPTY_ROW });
  while (fitted.length < maxRows(rules) && needsAnotherRow(fitted, rules)) {
    fitted.push({ ...EMPTY_ROW });
  }
  return fitted;
}

export function initialRows(games: GameScore[], rules: ScoringRules): EntryRow[] {
  return fitRows(
    games
      .slice(0, maxRows(rules))
      .map((g) => ({ a: String(g.a), b: String(g.b), suggested: null })),
    rules,
  );
}

export function typeScore(
  rows: EntryRow[],
  index: number,
  box: EntryBox,
  value: string,
  rules: ScoringRules,
): EntryRow[] {
  const next = rows.map((row, i) => {
    if (i !== index) return row;
    const typed: EntryRow = {
      ...row,
      [box]: value,
      suggested: row.suggested === box ? null : row.suggested,
    };
    const otherBox = other(box);
    const otherFree = typed[otherBox].trim() === '' || typed.suggested === otherBox;
    if (!otherFree) return typed;
    const suggestion = suggestOther(value, rules);
    if (suggestion !== null)
      return { ...typed, [otherBox]: String(suggestion), suggested: otherBox };
    return typed.suggested === otherBox ? { ...typed, [otherBox]: '', suggested: null } : typed;
  });
  return fitRows(next, rules);
}

export const confirmSuggestions = (rows: EntryRow[], except?: number) =>
  rows.some((row, index) => row.suggested && index !== except)
    ? rows.map((row, index) =>
        row.suggested && index !== except ? { ...row, suggested: null } : row,
      )
    : rows;

export type BoxPosition = { row: number; box: EntryBox };
export type BoxMove = 'left' | 'right' | 'up' | 'down' | 'next';

export function moveBox(
  { row, box }: BoxPosition,
  move: BoxMove,
  rowCount: number,
): BoxPosition | null {
  const linear = row * 2 + (box === 'a' ? 0 : 1);
  const at = (index: number): BoxPosition | null =>
    index < 0 || index >= rowCount * 2
      ? null
      : { row: Math.floor(index / 2), box: index % 2 === 0 ? 'a' : 'b' };
  if (move === 'left') return at(linear - 1);
  if (move === 'right' || move === 'next') return at(linear + 1);
  if (move === 'up') return row > 0 ? { row: row - 1, box } : null;
  return row < rowCount - 1 ? { row: row + 1, box } : null;
}

const playedRows = (rows: EntryRow[], outcome: EntryOutcome) => {
  if (outcome === 'NORMAL') return rows;
  let end = rows.length;
  while (end > 0 && isEmptyRow(rows[end - 1])) end -= 1;
  return rows.slice(0, end);
};

export function rowIssues(
  rows: EntryRow[],
  outcome: EntryOutcome,
  rules: ScoringRules,
): (RowIssue | null)[] {
  const played = playedRows(rows, outcome);
  const won = { A: 0, B: 0 };
  let decided = false;
  return rows.map((row, index) => {
    if (index >= played.length) return null;
    if (decided) return isEmptyRow(row) ? null : 'afterWin';
    const game = rowGame(row);
    if (!game) return isEmptyRow(row) ? 'empty' : 'impossible';
    const winner = gameWinner(game.a, game.b, rules);
    if (winner && !isFinishedGame(game.a, game.b, rules)) return 'impossible';
    if (!winner) {
      return outcome === 'RETIRED' && index === played.length - 1 ? null : 'incomplete';
    }
    won[winner] += 1;
    if (won[winner] >= rules.gamesToWin) decided = true;
    return null;
  });
}

export const entryGames = (rows: EntryRow[], outcome: EntryOutcome) =>
  playedRows(rows, outcome)
    .map(rowGame)
    .filter((game): game is GameScore => game !== null);

export const recapScores = (games: GameScore[], winner: MatchSide) =>
  games.map((g) => (winner === 'A' ? `${g.a}-${g.b}` : `${g.b}-${g.a}`)).join(', ');
