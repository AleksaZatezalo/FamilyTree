import { normalizeSearchText } from '@familytree/shared';
import type { FamilyMember, MemberQuery } from '@familytree/shared';

const nameText = (member: FamilyMember) =>
  normalizeSearchText(
    [member.firstName, member.lastName, member.maidenName].filter(Boolean).join(' '),
  );

const detailText = (member: FamilyMember) =>
  normalizeSearchText(
    [
      member.birthPlace,
      member.deathPlace,
      member.notes,
      member.birthDate?.slice(0, 4) ?? member.birthYear,
      member.deathDate?.slice(0, 4) ?? member.deathYear,
    ]
      .filter(Boolean)
      .join(' '),
  );

const compareText = (a: string | null, b: string | null) =>
  (a ?? '').localeCompare(b ?? '', undefined, { sensitivity: 'base' });

/**
 * Filters members by free text (names first, then places, notes and years), generation, gender
 * and living status. Every word of the text must match; matching ignores case and accents.
 */
export function searchMembers(members: FamilyMember[], query: MemberQuery): FamilyMember[] {
  const words = normalizeSearchText(query.q ?? '')
    .split(/\s+/)
    .filter(Boolean);

  const ranked = members.flatMap((member) => {
    if (query.gender && member.gender !== query.gender) return [];
    if (query.living !== undefined && member.isLiving !== query.living) return [];
    if (query.generation?.length && !query.generation.includes(member.generation)) return [];

    if (words.length === 0) return [{ member, rank: 0 }];
    const names = nameText(member);
    if (words.every((word) => names.includes(word))) return [{ member, rank: 0 }];
    const everything = `${names} ${detailText(member)}`;
    return words.every((word) => everything.includes(word)) ? [{ member, rank: 1 }] : [];
  });

  return ranked
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (words.length === 0 && a.member.generation !== b.member.generation) {
        return a.member.generation - b.member.generation;
      }
      return (
        compareText(a.member.lastName, b.member.lastName) ||
        compareText(a.member.firstName, b.member.firstName) ||
        compareText(a.member.id, b.member.id)
      );
    })
    .map(({ member }) => member);
}
