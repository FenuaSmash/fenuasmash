import { describe, expect, it } from 'vitest';
import { menuActions } from './match-menu';
import { testMatch } from './test-match';

const match = testMatch;

describe('menuActions', () => {
  it('gives a match on court its score, its court and its end', () => {
    expect(menuActions(match({ status: 'CALLED', courtId: 'c1' }), 'court')).toEqual([
      'enterScore',
      'playedLater',
      'move',
      'backToQueue',
      'officials',
      'walkover',
      'cancel',
    ]);
    expect(menuActions(match({ status: 'IN_PROGRESS', courtId: 'c1' }), 'court')).toEqual([
      'enterScore',
      'playedLater',
      'move',
      'officials',
    ]);
    expect(menuActions(match({ status: 'WARMUP', courtId: 'c1' }), 'court')).toContain('move');
  });

  it('lets a match to play be picked only when it can be called', () => {
    expect(menuActions(match({}), 'toPlay', { callable: true })).toContain('pick');
    expect(menuActions(match({}), 'toPlay', { callable: false })).not.toContain('pick');
    expect(menuActions(match({ status: 'SCHEDULED', sideB: null }), 'toPlay')).toEqual([
      'officials',
      'cancel',
    ]);
  });

  it('corrects or reopens a finished match from the list only', () => {
    expect(menuActions(match({ status: 'FINISHED' }), 'list')).toEqual(['correct', 'reopen']);
    expect(menuActions(match({ status: 'AWAITING_SCORE' }), 'list')).toEqual([
      'enterScore',
      'officials',
    ]);
    expect(menuActions(match({ status: 'WALKOVER' }), 'list')).toEqual([]);
  });
});
