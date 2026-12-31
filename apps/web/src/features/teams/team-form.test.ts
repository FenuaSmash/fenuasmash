import { describe, expect, it } from 'vitest';
import {
  captainSchema,
  suggestTeamName,
  teamSchema,
  toCaptainRequest,
  toTeamRequest,
} from './team-form';

describe('team form', () => {
  it('suggests the next free name for a club', () => {
    expect(suggestTeamName('Moorea Badminton', [])).toBe('Moorea Badminton 1');
    expect(
      suggestTeamName('Moorea Badminton', [{ name: 'moorea badminton 1' }, { name: 'Other 2' }]),
    ).toBe('Moorea Badminton 2');
  });

  it('sends an empty strength override as null', () => {
    expect(toTeamRequest({ name: ' Faa’a 1 ', clubId: '', strengthOverride: '' })).toEqual({
      name: 'Faa’a 1',
      clubId: null,
      strengthOverride: null,
    });
    expect(toTeamRequest({ name: 'A', clubId: 'c1', strengthOverride: '812.5' })).toEqual({
      name: 'A',
      clubId: 'c1',
      strengthOverride: 812.5,
    });
  });

  it('refuses a negative or non numeric strength', () => {
    const parse = (strengthOverride: string) =>
      teamSchema.safeParse({ name: 'A', clubId: '', strengthOverride }).success;
    expect(parse('')).toBe(true);
    expect(parse('900')).toBe(true);
    expect(parse('-3')).toBe(false);
    expect(parse('abc')).toBe(false);
  });

  it('lets the captain email default to the player email', () => {
    expect(captainSchema.safeParse({ playerId: 'p1', email: '' }).success).toBe(true);
    expect(captainSchema.safeParse({ playerId: '', email: 'nope' }).success).toBe(false);
    expect(toCaptainRequest({ playerId: '', email: ' cap@example.com ' })).toEqual({
      playerId: null,
      email: 'cap@example.com',
    });
  });
});
