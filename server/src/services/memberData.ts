import type { MemberFieldsInput, UpdateMemberInput } from '@familytree/shared';
import type { Prisma } from '../generated/prisma/client';
import { toDateValue } from './mappers';

/** Columns for a new member, with defaults applied. `familyId` is added by the caller. */
export function memberCreateData(
  fields: MemberFieldsInput,
): Omit<Prisma.MemberUncheckedCreateInput, 'familyId'> {
  return {
    firstName: fields.firstName,
    lastName: fields.lastName ?? null,
    maidenName: fields.maidenName ?? null,
    gender: fields.gender ?? 'UNKNOWN',
    birthDate: toDateValue(fields.birthDate) ?? null,
    birthYear: fields.birthYear ?? null,
    birthPlace: fields.birthPlace ?? null,
    deathDate: toDateValue(fields.deathDate) ?? null,
    deathYear: fields.deathYear ?? null,
    deathPlace: fields.deathPlace ?? null,
    isLiving: fields.isLiving ?? !(fields.deathDate || fields.deathYear),
    notes: fields.notes ?? null,
  };
}

/**
 * A full date and a year describe the same event, so setting one of them replaces the other,
 * unless the request says explicitly what the other one should be.
 */
export function normalizeLifeEvents(input: UpdateMemberInput): UpdateMemberInput {
  const changes = { ...input };
  if (input.birthDate && input.birthYear === undefined) changes.birthYear = null;
  if (input.birthYear != null && input.birthDate === undefined) changes.birthDate = null;
  if (input.deathDate && input.deathYear === undefined) changes.deathYear = null;
  if (input.deathYear != null && input.deathDate === undefined) changes.deathDate = null;
  return changes;
}

/** Only the fields that were sent; `null` clears a field. */
export function memberUpdateData(input: UpdateMemberInput): Prisma.MemberUncheckedUpdateInput {
  const data: Prisma.MemberUncheckedUpdateInput = {};
  if (input.firstName !== undefined) data.firstName = input.firstName;
  if (input.lastName !== undefined) data.lastName = input.lastName;
  if (input.maidenName !== undefined) data.maidenName = input.maidenName;
  if (input.gender !== undefined) data.gender = input.gender;
  if (input.birthDate !== undefined) data.birthDate = toDateValue(input.birthDate);
  if (input.birthYear !== undefined) data.birthYear = input.birthYear;
  if (input.birthPlace !== undefined) data.birthPlace = input.birthPlace;
  if (input.deathDate !== undefined) data.deathDate = toDateValue(input.deathDate);
  if (input.deathYear !== undefined) data.deathYear = input.deathYear;
  if (input.deathPlace !== undefined) data.deathPlace = input.deathPlace;
  if (input.notes !== undefined) data.notes = input.notes;
  return data;
}
