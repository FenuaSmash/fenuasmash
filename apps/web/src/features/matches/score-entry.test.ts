import { describe, expect, it } from 'vitest';
import type { ScoringRules } from '@/api/models';
import {
  confirmSuggestions,
  entryGames,
  initialRows,
  moveBox,
  recapScores,
  rowIssues,
  suggestOther,
  typeScore,
  type EntryRow,
} from './score-entry';
import { DEFAULT_SCORING } from './scoring';

const R = DEFAULT_SCORING;
const R15: ScoringRules = { gamesToWin: 2, pointsToWin: 15, twoPointLead: true, pointCap: 21 };
const rows = (...games: [string, string][]): EntryRow[] =>
  games.map(([a, b]) => ({ a, b, suggested: null }));

describe('suggestOther', () => {
  it('suggests the points to win for a score that can only be the loser’s', () => {
    expect(suggestOther('10', R15)).toBe(15);
    expect(suggestOther('13', R15)).toBe(15);
    expect(suggestOther('0', R)).toBe(21);
  });

  it('suggests nothing for an ambiguous or invalid score', () => {
    expect(suggestOther('14', R15)).toBeNull();
    expect(suggestOther('15', R15)).toBeNull();
    expect(suggestOther('16', R15)).toBeNull();
    expect(suggestOther('', R15)).toBeNull();
    expect(suggestOther('x', R15)).toBeNull();
  });
});

describe('rows', () => {
  it('starts with two rows', () => {
    expect(initialRows([], R)).toHaveLength(2);
  });

  it('fills the other box as a suggestion, and lets the user change it', () => {
    let entry = typeScore(initialRows([], R15), 0, 'a', '10', R15);
    expect(entry[0]).toEqual({ a: '10', b: '15', suggested: 'b' });
    entry = typeScore(entry, 0, 'a', '14', R15);
    expect(entry[0]).toEqual({ a: '14', b: '', suggested: null });
    entry = typeScore(entry, 0, 'b', '16', R15);
    entry = typeScore(entry, 0, 'a', '9', R15);
    expect(entry[0]).toEqual({ a: '9', b: '16', suggested: null });
  });

  it('keeps a suggestion once the user types over it', () => {
    let entry = typeScore(initialRows([], R), 0, 'b', '12', R);
    entry = typeScore(entry, 0, 'a', '21', R);
    expect(entry[0]).toEqual({ a: '21', b: '12', suggested: null });
  });

  it('adds a third row at one game each, and takes it away when it is not needed', () => {
    let entry = typeScore(initialRows([], R), 0, 'b', '15', R);
    entry = typeScore(entry, 1, 'a', '18', R);
    expect(entry).toHaveLength(3);
    expect(entry[1]).toEqual({ a: '18', b: '21', suggested: 'b' });
    entry = typeScore(entry, 1, 'a', '21', R);
    expect(entry[1]).toEqual({ a: '21', b: '', suggested: null });
    entry = typeScore(entry, 1, 'b', '10', R);
    expect(entry).toHaveLength(2);
  });

  it('adds no row while a game is not finished', () => {
    let entry = typeScore(initialRows([], R), 0, 'b', '15', R);
    entry = typeScore(entry, 1, 'a', '11', R);
    entry = typeScore(entry, 1, 'b', '6', R);
    expect(entry).toHaveLength(2);
  });

  it('confirms the suggestions', () => {
    const entry = typeScore(initialRows([], R), 0, 'a', '5', R);
    expect(confirmSuggestions(entry)[0].suggested).toBeNull();
  });

  it('keeps the suggestion of the game being typed when moving within it', () => {
    let entry = typeScore(initialRows([], R), 0, 'a', '5', R);
    entry = typeScore(entry, 1, 'a', '7', R);
    const moved = confirmSuggestions(entry, 1);
    expect(moved[0].suggested).toBeNull();
    expect(moved[1].suggested).toBe('b');
    expect(confirmSuggestions(moved, 1)).toBe(moved);
  });
});

describe('moveBox', () => {
  it('goes along the sides, then the games', () => {
    expect(moveBox({ row: 0, box: 'a' }, 'right', 2)).toEqual({ row: 0, box: 'b' });
    expect(moveBox({ row: 0, box: 'b' }, 'next', 2)).toEqual({ row: 1, box: 'a' });
    expect(moveBox({ row: 1, box: 'a' }, 'left', 2)).toEqual({ row: 0, box: 'b' });
    expect(moveBox({ row: 0, box: 'b' }, 'down', 3)).toEqual({ row: 1, box: 'b' });
    expect(moveBox({ row: 2, box: 'a' }, 'up', 3)).toEqual({ row: 1, box: 'a' });
  });

  it('stops at the edges', () => {
    expect(moveBox({ row: 0, box: 'a' }, 'left', 2)).toBeNull();
    expect(moveBox({ row: 0, box: 'a' }, 'up', 2)).toBeNull();
    expect(moveBox({ row: 1, box: 'b' }, 'next', 2)).toBeNull();
    expect(moveBox({ row: 1, box: 'b' }, 'down', 2)).toBeNull();
  });
});

describe('rowIssues', () => {
  it('flags each row with its problem', () => {
    expect(rowIssues(rows(['21', '15'], ['25', '10']), 'NORMAL', R)).toEqual([null, 'impossible']);
    expect(rowIssues(rows(['21', '15'], ['11', '8']), 'NORMAL', R)).toEqual([null, 'incomplete']);
    expect(rowIssues(rows(['21', '15'], ['', '']), 'NORMAL', R)).toEqual([null, 'empty']);
    expect(rowIssues(rows(['21', '15'], ['21', '3'], ['21', '9']), 'NORMAL', R)).toEqual([
      null,
      null,
      'afterWin',
    ]);
  });

  it('accepts an unfinished last game, or no game at all, after a retirement', () => {
    expect(rowIssues(rows(['21', '15'], ['5', '3']), 'RETIRED', R)).toEqual([null, null]);
    expect(rowIssues(rows(['21', '15'], ['', '']), 'RETIRED', R)).toEqual([null, null]);
    expect(rowIssues(rows(['5', '3'], ['21', '3']), 'RETIRED', R)).toEqual(['incomplete', null]);
  });
});

describe('entryGames and recapScores', () => {
  it('keeps the played games and writes them from the winner’s side', () => {
    const games = entryGames(rows(['15', '21'], ['21', '18'], ['19', '21']), 'NORMAL');
    expect(recapScores(games, 'B')).toBe('21-15, 18-21, 21-19');
    expect(entryGames(rows(['21', '15'], ['', '']), 'RETIRED')).toEqual([{ a: 21, b: 15 }]);
  });
});
