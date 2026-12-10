import type { Member } from './types';

/** "First Last" – the name shown on cards, in search results and in exports. */
export function displayName(member: Pick<Member, 'firstName' | 'lastName'>): string {
  return [member.firstName, member.lastName].filter(Boolean).join(' ');
}

/** "1950 – 2020", "b. 1950", "d. 2020" or an empty string when no years are known. */
export function lifespanLabel(
  member: Pick<Member, 'birthDate' | 'birthYear' | 'deathDate' | 'deathYear' | 'isLiving'>,
): string {
  const birthYear =
    member.birthDate?.slice(0, 4) || (member.birthYear ? String(member.birthYear) : undefined);
  const deathYear =
    member.deathDate?.slice(0, 4) || (member.deathYear ? String(member.deathYear) : undefined);
  if (birthYear && deathYear) return `${birthYear} – ${deathYear}`;
  if (birthYear) return member.isLiving ? `b. ${birthYear}` : `${birthYear} – ?`;
  if (deathYear) return `d. ${deathYear}`;
  return '';
}

/** Up to two capital letters for avatar circles. */
export function initials(member: Pick<Member, 'firstName' | 'lastName'>): string {
  const first = Array.from(member.firstName.trim())[0] ?? '';
  const last = Array.from((member.lastName ?? '').trim())[0] ?? '';
  return (first + last).toUpperCase();
}

/** Lower-case and strip diacritics so "José" matches "jose". */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase();
}
