import { GENDERS } from '@familytree/shared';
import type { MemberFormState } from '../hooks/useMemberForm';
import { GENDER_LABELS } from '../lib/labels';
import { CheckboxField, SelectField, TextAreaField, TextField } from './ui/fields';

interface MemberFieldsProps {
  form: Pick<MemberFormState, 'values' | 'errors' | 'update'>;
  /** The compact variant leaves out maiden name, birth place and notes. */
  variant?: 'full' | 'compact';
  disabled?: boolean;
}

export function MemberFields({ form, variant = 'full', disabled }: MemberFieldsProps) {
  const { values, errors, update } = form;
  const full = variant === 'full';

  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
      <TextField
        label="First name"
        required
        maxLength={100}
        autoComplete="off"
        data-autofocus
        value={values.firstName}
        error={errors.firstName}
        disabled={disabled}
        onChange={(event) => update({ firstName: event.target.value })}
      />
      <TextField
        label="Last name"
        maxLength={100}
        autoComplete="off"
        value={values.lastName}
        error={errors.lastName}
        disabled={disabled}
        onChange={(event) => update({ lastName: event.target.value })}
      />
      {full && (
        <TextField
          label="Maiden name"
          maxLength={100}
          autoComplete="off"
          value={values.maidenName}
          error={errors.maidenName}
          disabled={disabled}
          onChange={(event) => update({ maidenName: event.target.value })}
        />
      )}
      <SelectField
        label="Gender"
        value={values.gender}
        error={errors.gender}
        disabled={disabled}
        onChange={(event) => {
          const gender = GENDERS.find((candidate) => candidate === event.target.value);
          if (gender) update({ gender });
        }}
      >
        {GENDERS.map((gender) => (
          <option key={gender} value={gender}>
            {GENDER_LABELS[gender]}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Birth date"
        type="date"
        value={values.birthDate}
        error={errors.birthDate}
        disabled={disabled}
        onChange={(event) => update({ birthDate: event.target.value })}
      />
      {full && (
        <TextField
          label="Birth place"
          maxLength={200}
          autoComplete="off"
          value={values.birthPlace}
          error={errors.birthPlace}
          disabled={disabled}
          onChange={(event) => update({ birthPlace: event.target.value })}
        />
      )}
      <CheckboxField
        label="Living"
        wrapperClassName="sm:col-span-2"
        checked={values.isLiving}
        disabled={disabled}
        onChange={(event) => update({ isLiving: event.target.checked })}
      />
      {!values.isLiving && (
        <>
          <TextField
            label="Death date"
            type="date"
            value={values.deathDate}
            error={errors.deathDate}
            disabled={disabled}
            onChange={(event) => update({ deathDate: event.target.value })}
          />
          <TextField
            label="Death place"
            maxLength={200}
            autoComplete="off"
            value={values.deathPlace}
            error={errors.deathPlace}
            disabled={disabled}
            onChange={(event) => update({ deathPlace: event.target.value })}
          />
        </>
      )}
      {full && (
        <TextAreaField
          label="Notes"
          rows={3}
          maxLength={5000}
          wrapperClassName="sm:col-span-2"
          value={values.notes}
          error={errors.notes}
          disabled={disabled}
          onChange={(event) => update({ notes: event.target.value })}
        />
      )}
    </div>
  );
}
