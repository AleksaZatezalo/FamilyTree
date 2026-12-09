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
    birthPlace: fields.birthPlace ?? null,
    deathDate: toDateValue(fields.deathDate) ?? null,
    deathPlace: fields.deathPlace ?? null,
    isLiving: fields.isLiving ?? !fields.deathDate,
    notes: fields.notes ?? null,
  };
}

/** Only the fields that were sent; `null` clears a field. */
export function memberUpdateData(input: UpdateMemberInput): Prisma.MemberUncheckedUpdateInput {
  const data: Prisma.MemberUncheckedUpdateInput = {};
  if (input.firstName !== undefined) data.firstName = input.firstName;
  if (input.lastName !== undefined) data.lastName = input.lastName;
  if (input.maidenName !== undefined) data.maidenName = input.maidenName;
  if (input.gender !== undefined) data.gender = input.gender;
  if (input.birthDate !== undefined) data.birthDate = toDateValue(input.birthDate);
  if (input.birthPlace !== undefined) data.birthPlace = input.birthPlace;
  if (input.deathDate !== undefined) data.deathDate = toDateValue(input.deathDate);
  if (input.deathPlace !== undefined) data.deathPlace = input.deathPlace;
  if (input.notes !== undefined) data.notes = input.notes;
  return data;
}
