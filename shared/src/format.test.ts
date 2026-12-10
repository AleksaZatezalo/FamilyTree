import { describe, expect, it } from 'vitest';
import { displayName, initials, lifespanLabel, normalizeSearchText } from './format';

describe('displayName', () => {
  it('joins the first and last name', () => {
    expect(displayName({ firstName: 'Anna', lastName: 'Novak' })).toBe('Anna Novak');
  });

  it('copes with a missing last name', () => {
    expect(displayName({ firstName: 'Anna', lastName: null })).toBe('Anna');
  });
});

describe('lifespanLabel', () => {
  it.each([
    [
      {
        birthDate: '1950-03-12',
        birthYear: null,
        deathDate: '2020-01-02',
        deathYear: null,
        isLiving: false,
      },
      '1950 – 2020',
    ],
    [
      {
        birthDate: '1990-05-01',
        birthYear: null,
        deathDate: null,
        deathYear: null,
        isLiving: true,
      },
      'b. 1990',
    ],
    [
      {
        birthDate: '1900-05-01',
        birthYear: null,
        deathDate: null,
        deathYear: null,
        isLiving: false,
      },
      '1900 – ?',
    ],
    [
      {
        birthDate: null,
        birthYear: null,
        deathDate: '1980-01-01',
        deathYear: null,
        isLiving: false,
      },
      'd. 1980',
    ],
    [{ birthDate: null, birthYear: null, deathDate: null, deathYear: null, isLiving: true }, ''],
    [{ birthDate: null, birthYear: null, deathDate: null, deathYear: null, isLiving: false }, ''],
    [
      { birthDate: null, birthYear: 1950, deathDate: null, deathYear: 2020, isLiving: false },
      '1950 – 2020',
    ],
    [
      { birthDate: null, birthYear: 1990, deathDate: null, deathYear: null, isLiving: true },
      'b. 1990',
    ],
    [
      { birthDate: null, birthYear: 1900, deathDate: null, deathYear: null, isLiving: false },
      '1900 – ?',
    ],
    [
      { birthDate: null, birthYear: null, deathDate: null, deathYear: 1980, isLiving: false },
      'd. 1980',
    ],
  ])('describes %j as "%s"', (member, expected) => {
    expect(lifespanLabel(member)).toBe(expected);
  });
});

describe('initials', () => {
  it('uses the first letters of the first and last name in capitals', () => {
    expect(initials({ firstName: 'anna', lastName: 'novak' })).toBe('AN');
    expect(initials({ firstName: 'Anna', lastName: null })).toBe('A');
  });

  it('does not split characters outside the basic plane', () => {
    expect(initials({ firstName: '𝒜nna', lastName: 'Ćosić' })).toBe('𝒜Ć');
  });

  it('is empty for blank names', () => {
    expect(initials({ firstName: '  ', lastName: null })).toBe('');
  });
});

describe('normalizeSearchText', () => {
  it('lower-cases and removes accents', () => {
    expect(normalizeSearchText('José GARCÍA Čović')).toBe('jose garcia covic');
  });

  it('leaves plain text alone', () => {
    expect(normalizeSearchText('anna 1950')).toBe('anna 1950');
  });
});
