import { describe, expect, it } from 'vitest';
import type { FamilyMember } from '@familytree/shared';
import { searchMembers } from './search';

let counter = 0;
const person = (overrides: Partial<FamilyMember>): FamilyMember => ({
  id: `id-${counter++}`,
  familyId: 'family',
  firstName: 'First',
  lastName: null,
  maidenName: null,
  gender: 'UNKNOWN',
  birthDate: null,
  birthYear: null,
  birthPlace: null,
  deathDate: null,
  deathYear: null,
  deathPlace: null,
  isLiving: true,
  notes: null,
  isFounder: false,
  isPlaceholder: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  generation: 1,
  ...overrides,
});

const josé = person({
  firstName: 'José',
  lastName: 'García',
  gender: 'MALE',
  birthPlace: 'Sevilla',
});
const ana = person({
  firstName: 'Ana',
  lastName: 'Novak',
  maidenName: 'Horvat',
  gender: 'FEMALE',
  birthDate: '1950-03-12',
  generation: 2,
});
const lena = person({
  firstName: 'Lena',
  lastName: 'Novak',
  gender: 'FEMALE',
  isLiving: false,
  deathDate: '2001-05-01',
  notes: 'Worked in Sevilla for years',
  generation: 3,
});
const everyone = [lena, josé, ana];

const names = (members: FamilyMember[]) => members.map((member) => member.firstName);

describe('searchMembers', () => {
  it('returns everyone ordered by generation when there is no filter', () => {
    expect(names(searchMembers(everyone, {}))).toEqual(['José', 'Ana', 'Lena']);
  });

  it('matches names ignoring case and accents', () => {
    expect(names(searchMembers(everyone, { q: 'JOSE garcia' }))).toEqual(['José']);
  });

  it('matches maiden names', () => {
    expect(names(searchMembers(everyone, { q: 'horvat' }))).toEqual(['Ana']);
  });

  it('requires every word to match', () => {
    expect(searchMembers(everyone, { q: 'ana garcia' })).toEqual([]);
  });

  it('also searches places, notes and years, ranking name matches first', () => {
    expect(names(searchMembers(everyone, { q: 'sevilla' }))).toEqual(['José', 'Lena']);
    expect(names(searchMembers(everyone, { q: '1950' }))).toEqual(['Ana']);
    expect(names(searchMembers(everyone, { q: '2001' }))).toEqual(['Lena']);
  });

  it('filters by generation, gender and living status', () => {
    expect(names(searchMembers(everyone, { generation: [2, 3] }))).toEqual(['Ana', 'Lena']);
    expect(names(searchMembers(everyone, { gender: 'MALE' }))).toEqual(['José']);
    expect(names(searchMembers(everyone, { living: false }))).toEqual(['Lena']);
  });

  it('combines text and filters', () => {
    expect(names(searchMembers(everyone, { q: 'novak', generation: [3] }))).toEqual(['Lena']);
  });
});
