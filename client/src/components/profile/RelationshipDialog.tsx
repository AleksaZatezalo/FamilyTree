import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { PARENTAL_TYPES, PARTNER_STATUSES } from '@familytree/shared';
import type { ParentalType, PartnerStatus, Relationship } from '@familytree/shared';
import { useUpdateRelationship } from '../../api/relationships';
import { PARENTAL_TYPE_LABELS, PARTNER_STATUS_LABELS } from '../../lib/labels';
import { ErrorMessage } from '../ErrorMessage';
import { Button } from '../ui/Button';
import { SelectField, TextField } from '../ui/fields';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';

interface RelationshipDialogProps {
  familyId: string;
  relationship: Relationship;
  /** Who the relationship is between, e.g. "Diana and Victor". */
  subject: string;
  onClose: () => void;
}

/** Edits the details of a relationship: partners get status and dates, parents the kind of parent. */
export function RelationshipDialog({
  familyId,
  relationship,
  subject,
  onClose,
}: RelationshipDialogProps) {
  const formId = useId();
  const toast = useToast();
  const update = useUpdateRelationship(familyId);
  const partnership = relationship.type === 'PARTNERSHIP';

  const [status, setStatus] = useState<PartnerStatus>(relationship.partnerStatus ?? 'MARRIED');
  const [startDate, setStartDate] = useState(relationship.startDate ?? '');
  const [endDate, setEndDate] = useState(relationship.endDate ?? '');
  const [parentalType, setParentalType] = useState<ParentalType>(
    relationship.parentalType ?? 'BIOLOGICAL',
  );
  const [dateError, setDateError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (partnership && startDate && endDate && endDate < startDate) {
      setDateError('The end date cannot be before the start date');
      return;
    }
    setDateError(null);
    update.mutate(
      {
        relationshipId: relationship.id,
        input: partnership
          ? { partnerStatus: status, startDate: startDate || null, endDate: endDate || null }
          : { parentalType },
      },
      {
        onSuccess: () => {
          toast.success(`Updated the relationship of ${subject}`);
          onClose();
        },
      },
    );
  };

  return (
    <Modal
      title={partnership ? 'Edit partnership' : 'Edit parent link'}
      description={subject}
      size="sm"
      onClose={onClose}
      dismissible={!update.isPending}
      footer={
        <>
          <Button onClick={onClose} disabled={update.isPending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="primary" disabled={update.isPending}>
            {update.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="space-y-3">
        {partnership ? (
          <>
            <SelectField
              label="Status"
              value={status}
              data-autofocus
              disabled={update.isPending}
              onChange={(event) => {
                const next = PARTNER_STATUSES.find((value) => value === event.target.value);
                if (next) setStatus(next);
              }}
            >
              {PARTNER_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {PARTNER_STATUS_LABELS[value]}
                </option>
              ))}
            </SelectField>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField
                label="Start date"
                type="date"
                value={startDate}
                disabled={update.isPending}
                onChange={(event) => setStartDate(event.target.value)}
              />
              <TextField
                label="End date"
                type="date"
                value={endDate}
                error={dateError ?? undefined}
                disabled={update.isPending}
                onChange={(event) => {
                  setEndDate(event.target.value);
                  setDateError(null);
                }}
              />
            </div>
          </>
        ) : (
          <SelectField
            label="Kind of parent"
            value={parentalType}
            data-autofocus
            disabled={update.isPending}
            onChange={(event) => {
              const next = PARENTAL_TYPES.find((value) => value === event.target.value);
              if (next) setParentalType(next);
            }}
          >
            {PARENTAL_TYPES.map((value) => (
              <option key={value} value={value}>
                {PARENTAL_TYPE_LABELS[value]}
              </option>
            ))}
          </SelectField>
        )}
        <ErrorMessage error={update.error} />
      </form>
    </Modal>
  );
}
