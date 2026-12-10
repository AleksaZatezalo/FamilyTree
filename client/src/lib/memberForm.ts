import { memberFieldsSchema } from '@familytree/shared';
import type { Gender, Member, MemberFieldsInput } from '@familytree/shared';
import { fieldErrorsFromApiError } from '../api/client';

export interface MemberFormValues {
  firstName: string;
  lastName: string;
  maidenName: string;
  gender: Gender;
  birthDate: string;
  birthYear: string;
  /** Only the year of birth is known: `birthYear` is sent and `birthDate` is not. */
  birthYearOnly: boolean;
  birthPlace: string;
  isLiving: boolean;
  deathDate: string;
  deathYear: string;
  /** Only the year of death is known: `deathYear` is sent and `deathDate` is not. */
  deathYearOnly: boolean;
  deathPlace: string;
  notes: string;
}

export type MemberFormField = keyof MemberFormValues;
export type MemberFormErrors = Partial<Record<MemberFormField, string>>;

export const EMPTY_MEMBER_FORM: MemberFormValues = {
  firstName: '',
  lastName: '',
  maidenName: '',
  gender: 'UNKNOWN',
  birthDate: '',
  birthYear: '',
  birthYearOnly: false,
  birthPlace: '',
  isLiving: true,
  deathDate: '',
  deathYear: '',
  deathYearOnly: false,
  deathPlace: '',
  notes: '',
};

const FIELDS = Object.keys(EMPTY_MEMBER_FORM) as MemberFormField[];

export const isMemberFormField = (value: string): value is MemberFormField =>
  (FIELDS as string[]).includes(value);

export function memberToFormValues(member: Member): MemberFormValues {
  return {
    firstName: member.firstName,
    lastName: member.lastName ?? '',
    maidenName: member.maidenName ?? '',
    gender: member.gender,
    birthDate: member.birthDate ?? '',
    birthYear: member.birthYear == null ? '' : String(member.birthYear),
    birthYearOnly: !member.birthDate && member.birthYear != null,
    birthPlace: member.birthPlace ?? '',
    isLiving: member.isLiving,
    deathDate: member.deathDate ?? '',
    deathYear: member.deathYear == null ? '' : String(member.deathYear),
    deathYearOnly: !member.deathDate && member.deathYear != null,
    deathPlace: member.deathPlace ?? '',
    notes: member.notes ?? '',
  };
}

const orNull = (value: string) => (value.trim() === '' ? null : value.trim());

/** Digits only; anything else becomes NaN so that validation reports it instead of dropping it. */
const yearOrNull = (value: string) => {
  const text = value.trim();
  if (text === '') return null;
  return /^\d+$/.test(text) ? Number(text) : Number.NaN;
};

/**
 * What is sent to the API: trimmed text, empty strings as null, no death details for the living.
 * A birth or death is sent either as a full date or as a year, never both.
 */
export function toMemberPayload(values: MemberFormValues) {
  return {
    firstName: values.firstName.trim(),
    lastName: orNull(values.lastName),
    maidenName: orNull(values.maidenName),
    gender: values.gender,
    birthDate: values.birthYearOnly ? null : orNull(values.birthDate),
    birthYear: values.birthYearOnly ? yearOrNull(values.birthYear) : null,
    birthPlace: orNull(values.birthPlace),
    isLiving: values.isLiving,
    deathDate: values.isLiving || values.deathYearOnly ? null : orNull(values.deathDate),
    deathYear: values.isLiving || !values.deathYearOnly ? null : yearOrNull(values.deathYear),
    deathPlace: values.isLiving ? null : orNull(values.deathPlace),
    notes: orNull(values.notes),
  };
}

export type MemberFormResult =
  { ok: true; payload: MemberFieldsInput } | { ok: false; errors: MemberFormErrors };

export function validateMemberForm(values: MemberFormValues): MemberFormResult {
  const parsed = memberFieldsSchema.safeParse(toMemberPayload(values));
  if (parsed.success) return { ok: true, payload: parsed.data };

  const errors: MemberFormErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (typeof field === 'string' && isMemberFormField(field) && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  if (Object.keys(errors).length === 0) errors.firstName = 'Please check the highlighted fields';
  return { ok: false, errors };
}

/** Field errors reported by the API (`details[].path`), limited to fields of the member form. */
export function memberErrorsFromApi(error: unknown, prefix = ''): MemberFormErrors {
  const errors: MemberFormErrors = {};
  for (const [field, message] of Object.entries(fieldErrorsFromApiError(error, prefix).fields)) {
    if (isMemberFormField(field)) errors[field] = message;
  }
  return errors;
}
