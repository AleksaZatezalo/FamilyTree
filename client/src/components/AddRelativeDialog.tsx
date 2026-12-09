import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import {
  PARENTAL_TYPES,
  PARTNER_STATUSES,
  displayName,
  lifespanLabel,
  normalizeSearchText,
} from '@familytree/shared';
import type {
  AddRelationType,
  FamilyMember,
  ParentalType,
  PartnerStatus,
  Relationship,
} from '@familytree/shared';
import { useAddMember } from '../api/members';
import { useCreateRelationship } from '../api/relationships';
import { useMemberForm } from '../hooks/useMemberForm';
import {
  PARENTAL_TYPE_LABELS,
  PARTNER_STATUS_LABELS,
  RELATION_LABELS,
  RELATION_MENU_ORDER,
  ENDED_PARTNER_STATUSES,
} from '../lib/labels';
import {
  buildRelation,
  buildRelationship,
  linkableMembers,
  parentsOf,
  partnersOf,
  type RelationOptions,
} from '../lib/relatives';
import { ErrorMessage } from './ErrorMessage';
import { MemberFields } from './MemberFields';
import { Button } from './ui/Button';
import { CheckboxField, SelectField, TextField } from './ui/fields';
import { Modal } from './ui/Modal';
import { useToast } from './ui/Toast';

type Mode = 'new' | 'existing';

interface AddRelativeDialogProps {
  familyId: string;
  member: FamilyMember;
  initialType: AddRelationType;
  members: readonly FamilyMember[];
  relationships: readonly Relationship[];
  onClose: () => void;
  /** Called with the id of a newly created member, when there is one. */
  onAdded: (newMemberId?: string) => void;
}

const optionLabel = (candidate: FamilyMember) => {
  const span = lifespanLabel(candidate);
  return `${displayName(candidate)}${span ? ` (${span})` : ''} · Gen ${candidate.generation}`;
};

export function AddRelativeDialog({
  familyId,
  member,
  initialType,
  members,
  relationships,
  onClose,
  onAdded,
}: AddRelativeDialogProps) {
  const formId = useId();
  const toast = useToast();
  const addMember = useAddMember(familyId);
  const createRelationship = useCreateRelationship(familyId);
  const form = useMemberForm();

  const byId = new Map(members.map((candidate) => [candidate.id, candidate]));
  const partners = partnersOf(member.id, relationships).flatMap((id) => byId.get(id) ?? []);
  const parents = parentsOf(member.id, relationships).flatMap((id) => byId.get(id) ?? []);
  const soleParent = parents.length === 1 ? parents[0]! : null;

  const [type, setType] = useState(initialType);
  const [chosenMode, setMode] = useState<Mode>('new');
  const [otherParentId, setOtherParentId] = useState(partners.length === 1 ? partners[0]!.id : '');
  const [partnerWithParent, setPartnerWithParent] = useState(true);
  const [parentalType, setParentalType] = useState<ParentalType>('BIOLOGICAL');
  const [partnerStatus, setPartnerStatus] = useState<PartnerStatus>('MARRIED');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [existingId, setExistingId] = useState('');
  const [filter, setFilter] = useState('');
  const [existingError, setExistingError] = useState<string | null>(null);

  const mode: Mode = type === 'sibling' ? 'new' : chosenMode;
  const pending = addMember.isPending || createRelationship.isPending;
  const error = addMember.error ?? createRelationship.error;

  const candidates = linkableMembers(type, member, members, relationships).filter(
    (candidate) =>
      filter.trim() === '' ||
      normalizeSearchText(`${displayName(candidate)} ${lifespanLabel(candidate)}`).includes(
        normalizeSearchText(filter.trim()),
      ),
  );

  const options: RelationOptions = {
    otherParentId,
    partnerWithOtherParent:
      type === 'parent' && mode === 'new' && soleParent ? partnerWithParent : null,
    parentalType,
    partnerStatus,
    startDate,
    endDate,
  };

  const finish = (message: string, newMemberId?: string) => {
    toast.success(message);
    onAdded(newMemberId);
    onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    addMember.reset();
    createRelationship.reset();

    if (mode === 'new') {
      const payload = form.validate();
      if (!payload) return;
      addMember.mutate(
        { ...payload, relation: buildRelation(type, member.id, options) },
        {
          onSuccess: (result) =>
            finish(
              `Added ${displayName(result.member)} as ${RELATION_LABELS[type].toLowerCase()} of ${displayName(member)}`,
              result.member.id,
            ),
        },
      );
      return;
    }

    const other = byId.get(existingId);
    if (!other || type === 'sibling') {
      setExistingError('Choose a person from the list');
      return;
    }
    setExistingError(null);
    createRelationship.mutate(buildRelationship(type, member.id, other.id, options), {
      onSuccess: () =>
        finish(
          `Linked ${displayName(other)} as ${RELATION_LABELS[type].toLowerCase()} of ${displayName(member)}`,
        ),
    });
  };

  return (
    <Modal
      title={`Add relative to ${displayName(member)}`}
      size="lg"
      onClose={onClose}
      dismissible={!pending}
      footer={
        <>
          <Button onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="primary" disabled={pending}>
            {pending ? 'Saving…' : `Add ${RELATION_LABELS[type].toLowerCase()}`}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="space-y-4">
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-slate-700">Relationship</legend>
          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5">
            {RELATION_MENU_ORDER.map((candidate) => (
              <label
                key={candidate}
                className="cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 has-[:checked]:bg-white has-[:checked]:text-emerald-700 has-[:checked]:shadow-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-emerald-600"
              >
                <input
                  type="radio"
                  name={`${formId}-type`}
                  className="sr-only"
                  checked={type === candidate}
                  disabled={pending}
                  onChange={() => setType(candidate)}
                />
                {RELATION_LABELS[candidate]}
              </label>
            ))}
          </div>
        </fieldset>

        {type !== 'sibling' && (
          <div
            role="tablist"
            aria-label="Who to add"
            className="flex gap-1 border-b border-slate-200"
          >
            {(['new', 'existing'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={mode === tab}
                disabled={pending}
                onClick={() => setMode(tab)}
                className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-emerald-600 ${
                  mode === tab
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab === 'new' ? 'New person' : 'Existing person'}
              </button>
            ))}
          </div>
        )}

        {type === 'child' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {mode === 'new' && (
              <SelectField
                label="Other parent"
                value={otherParentId}
                disabled={pending}
                onChange={(event) => setOtherParentId(event.target.value)}
              >
                {partners.map((partner) => (
                  <option key={partner.id} value={partner.id}>
                    {displayName(partner)}
                  </option>
                ))}
                <option value="">None / unknown</option>
              </SelectField>
            )}
            <ParentalTypeSelect
              value={parentalType}
              onChange={setParentalType}
              disabled={pending}
            />
          </div>
        )}

        {type === 'parent' && (
          <div className="space-y-3">
            <ParentalTypeSelect
              value={parentalType}
              onChange={setParentalType}
              disabled={pending}
            />
            {mode === 'new' && soleParent && (
              <CheckboxField
                label={`Partner of ${displayName(soleParent)}`}
                checked={partnerWithParent}
                disabled={pending}
                onChange={(event) => setPartnerWithParent(event.target.checked)}
                hint={`Also records a partnership with ${displayName(soleParent)}, the parent already on record.`}
              />
            )}
          </div>
        )}

        {type === 'spouse' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SelectField
              label="Status"
              value={partnerStatus}
              disabled={pending}
              onChange={(event) => {
                const status = PARTNER_STATUSES.find((value) => value === event.target.value);
                if (status) setPartnerStatus(status);
              }}
            >
              {PARTNER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {PARTNER_STATUS_LABELS[status]}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Start date"
              type="date"
              value={startDate}
              disabled={pending}
              onChange={(event) => setStartDate(event.target.value)}
            />
            {ENDED_PARTNER_STATUSES.includes(partnerStatus) && (
              <TextField
                label="End date"
                type="date"
                value={endDate}
                disabled={pending}
                onChange={(event) => setEndDate(event.target.value)}
              />
            )}
          </div>
        )}

        {type === 'sibling' && (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            The new sibling gets the same parents as {displayName(member)}. If there are no parents
            on record yet, an “Unknown” parent is created so that both stay connected.
          </p>
        )}

        {mode === 'new' ? (
          <div role="tabpanel" aria-label="New person">
            <MemberFields form={form} disabled={pending} />
          </div>
        ) : (
          <div role="tabpanel" aria-label="Existing person" className="space-y-2">
            <TextField
              label="Find a person"
              value={filter}
              autoComplete="off"
              placeholder="Type a name"
              disabled={pending}
              onChange={(event) => setFilter(event.target.value)}
            />
            <SelectField
              label="Person"
              size={6}
              value={existingId}
              error={existingError ?? undefined}
              disabled={pending}
              onChange={(event) => {
                setExistingId(event.target.value);
                setExistingError(null);
              }}
            >
              {candidates.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {optionLabel(candidate)}
                </option>
              ))}
            </SelectField>
            {candidates.length === 0 && (
              <p className="text-sm text-slate-500">
                {filter.trim()
                  ? 'Nobody matches that name.'
                  : 'There is nobody else who can be linked this way.'}
              </p>
            )}
          </div>
        )}

        <ErrorMessage error={error} />
      </form>
    </Modal>
  );
}

function ParentalTypeSelect({
  value,
  onChange,
  disabled,
}: {
  value: ParentalType;
  onChange: (value: ParentalType) => void;
  disabled: boolean;
}) {
  return (
    <SelectField
      label="Kind of parent"
      value={value}
      disabled={disabled}
      onChange={(event) => {
        const next = PARENTAL_TYPES.find((candidate) => candidate === event.target.value);
        if (next) onChange(next);
      }}
    >
      {PARENTAL_TYPES.map((candidate) => (
        <option key={candidate} value={candidate}>
          {PARENTAL_TYPE_LABELS[candidate]}
        </option>
      ))}
    </SelectField>
  );
}
