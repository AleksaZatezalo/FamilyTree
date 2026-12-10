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

interface DateOrYearFieldProps {
  /** "Birth" or "Death". */
  event: string;
  date: string;
  year: string;
  yearOnly: boolean;
  dateError?: string | undefined;
  yearError?: string | undefined;
  disabled?: boolean | undefined;
  onDateChange: (value: string) => void;
  onYearChange: (value: string) => void;
  onYearOnlyChange: (yearOnly: boolean) => void;
}

/** A full date, or just a year for people whose exact date is not known. */
function DateOrYearField({
  event,
  date,
  year,
  yearOnly,
  dateError,
  yearError,
  disabled,
  onDateChange,
  onYearChange,
  onYearOnlyChange,
}: DateOrYearFieldProps) {
  return (
    <div>
      {yearOnly ? (
        <TextField
          label={`${event} year`}
          inputMode="numeric"
          maxLength={4}
          placeholder="YYYY"
          autoComplete="off"
          value={year}
          error={yearError}
          disabled={disabled}
          onChange={(change) => onYearChange(change.target.value)}
        />
      ) : (
        <TextField
          label={`${event} date`}
          type="date"
          value={date}
          error={dateError}
          disabled={disabled}
          onChange={(change) => onDateChange(change.target.value)}
        />
      )}
      <CheckboxField
        label={`${event} year only`}
        wrapperClassName="mt-1.5"
        checked={yearOnly}
        disabled={disabled}
        onChange={(change) => onYearOnlyChange(change.target.checked)}
      />
    </div>
  );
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
      <DateOrYearField
        event="Birth"
        date={values.birthDate}
        year={values.birthYear}
        yearOnly={values.birthYearOnly}
        dateError={errors.birthDate}
        yearError={errors.birthYear}
        disabled={disabled}
        onDateChange={(birthDate) => update({ birthDate })}
        onYearChange={(birthYear) => update({ birthYear })}
        onYearOnlyChange={(birthYearOnly) =>
          update({
            birthYearOnly,
            // Keep the year of a date that was already entered.
            ...(birthYearOnly && !values.birthYear && values.birthDate
              ? { birthYear: values.birthDate.slice(0, 4) }
              : {}),
          })
        }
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
          <DateOrYearField
            event="Death"
            date={values.deathDate}
            year={values.deathYear}
            yearOnly={values.deathYearOnly}
            dateError={errors.deathDate}
            yearError={errors.deathYear}
            disabled={disabled}
            onDateChange={(deathDate) => update({ deathDate })}
            onYearChange={(deathYear) => update({ deathYear })}
            onYearOnlyChange={(deathYearOnly) =>
              update({
                deathYearOnly,
                ...(deathYearOnly && !values.deathYear && values.deathDate
                  ? { deathYear: values.deathDate.slice(0, 4) }
                  : {}),
              })
            }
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
