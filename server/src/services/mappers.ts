import type { Member, Relationship } from '@familytree/shared';
import type {
  Member as MemberRow,
  Relationship as RelationshipRow,
} from '../generated/prisma/client';

/** `@db.Date` columns come back as UTC midnight. */
export const toDateString = (value: Date | null): string | null =>
  value ? value.toISOString().slice(0, 10) : null;

export const toDateValue = (value: string | null | undefined): Date | null | undefined =>
  value === undefined || value === null ? value : new Date(`${value}T00:00:00.000Z`);

export function toMember(row: MemberRow): Member {
  return {
    id: row.id,
    familyId: row.familyId,
    firstName: row.firstName,
    lastName: row.lastName,
    maidenName: row.maidenName,
    gender: row.gender,
    birthDate: toDateString(row.birthDate),
    birthYear: row.birthYear,
    birthPlace: row.birthPlace,
    deathDate: toDateString(row.deathDate),
    deathYear: row.deathYear,
    deathPlace: row.deathPlace,
    isLiving: row.isLiving,
    notes: row.notes,
    isFounder: row.isFounder,
    isPlaceholder: row.isPlaceholder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toRelationship(row: RelationshipRow): Relationship {
  return {
    id: row.id,
    familyId: row.familyId,
    type: row.type,
    fromId: row.fromId,
    toId: row.toId,
    parentalType: row.parentalType,
    partnerStatus: row.partnerStatus,
    startDate: toDateString(row.startDate),
    endDate: toDateString(row.endDate),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
