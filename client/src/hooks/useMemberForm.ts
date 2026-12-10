import { useState } from 'react';
import type { MemberFieldsInput } from '@familytree/shared';
import {
  EMPTY_MEMBER_FORM,
  validateMemberForm,
  type MemberFormErrors,
  type MemberFormValues,
} from '../lib/memberForm';

export function useMemberForm(initial: MemberFormValues = EMPTY_MEMBER_FORM) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<MemberFormErrors>({});

  const update = (patch: Partial<MemberFormValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch) as (keyof MemberFormValues)[]) delete next[key];
      if ('isLiving' in patch || 'deathYearOnly' in patch) {
        delete next.deathDate;
        delete next.deathYear;
      }
      if ('birthYearOnly' in patch) {
        delete next.birthDate;
        delete next.birthYear;
      }
      return next;
    });
  };

  /** Returns the payload for the API, or null after marking the invalid fields. */
  const validate = (): MemberFieldsInput | null => {
    const result = validateMemberForm(values);
    if (result.ok) {
      setErrors({});
      return result.payload;
    }
    setErrors(result.errors);
    return null;
  };

  return { values, errors, update, validate, setErrors };
}

export type MemberFormState = ReturnType<typeof useMemberForm>;
