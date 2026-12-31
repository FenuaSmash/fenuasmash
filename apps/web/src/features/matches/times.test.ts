import { describe, expect, it } from 'vitest';
import { durationMinutes, playStartedAt } from './times';
import { testMatch } from './test-match';

describe('playStartedAt', () => {
  it('uses the start of play, or else the end of the warm-up', () => {
    const started = testMatch({
      calledAt: '2026-11-14T10:00:00Z',
      startedAt: '2026-11-14T10:02:00Z',
    });
    expect(playStartedAt(started, 3)).toBe(Date.parse('2026-11-14T10:02:00Z'));
    const called = testMatch({ calledAt: '2026-11-14T10:00:00Z' });
    expect(playStartedAt(called, 3)).toBe(Date.parse('2026-11-14T10:03:00Z'));
    expect(playStartedAt(testMatch({}), 3)).toBeNull();
  });
});

describe('durationMinutes', () => {
  it('is the time from the start of play to the end', () => {
    const played = testMatch({
      startedAt: '2026-11-14T10:03:00Z',
      endedAt: '2026-11-14T10:37:20Z',
    });
    expect(durationMinutes(played)).toBe(34);
    expect(durationMinutes(testMatch({ endedAt: '2026-11-14T10:37:00Z' }))).toBeNull();
  });
});
