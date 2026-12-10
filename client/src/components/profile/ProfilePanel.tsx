import { useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { displayName, lifespanLabel } from '@familytree/shared';
import type { FamilyMember, MemberProfile, Relationship } from '@familytree/shared';
import { ApiError, errorMessage } from '../../api/client';
import { useDeleteMember, useMemberProfile } from '../../api/members';
import { useDeleteRelationship } from '../../api/relationships';
import { formatDateOrYear } from '../../lib/dates';
import { GENDER_LABELS } from '../../lib/labels';
import { MemberFormDialog } from '../MemberFormDialog';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Chip, ErrorState, Spinner } from '../ui/Feedback';
import { CloseIcon, PencilIcon, TrashIcon } from '../ui/icons';
import { useToast } from '../ui/Toast';
import { MemberAvatar } from './MemberAvatar';
import { RelationshipDialog } from './RelationshipDialog';
import { RelativeGroups, type DirectKind } from './RelativeGroups';

interface ProfilePanelProps {
  familyId: string;
  memberId: string;
  onClose: () => void;
  /** A relative was clicked. */
  onNavigate: (memberId: string) => void;
  /** The member was deleted; the panel has nothing left to show. */
  onDeleted: () => void;
}

type PanelDialog =
  | { kind: 'edit' }
  | { kind: 'delete' }
  | { kind: 'edit-relationship'; relationship: Relationship; subject: string }
  | {
      kind: 'remove-relationship';
      relationship: Relationship;
      direct: DirectKind;
      other: FamilyMember;
    };

function placeLine(date: string | null, year: number | null, place: string | null): string {
  return [formatDateOrYear(date, year), place].filter(Boolean).join(' · ');
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 text-slate-900">{children}</dd>
    </>
  );
}

function Details({ member }: { member: FamilyMember }) {
  const born = placeLine(member.birthDate, member.birthYear, member.birthPlace);
  const died = placeLine(member.deathDate, member.deathYear, member.deathPlace);
  return (
    <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2 text-sm">
      <Detail label="Gender">{GENDER_LABELS[member.gender]}</Detail>
      {member.maidenName && <Detail label="Maiden name">{member.maidenName}</Detail>}
      <Detail label="Born">{born || <span className="text-slate-400">Not recorded</span>}</Detail>
      <Detail label="Status">
        {member.isLiving ? 'Living' : <>Deceased{died ? ` · ${died}` : ''}</>}
      </Detail>
      {member.notes && (
        <Detail label="Notes">
          <span className="whitespace-pre-wrap">{member.notes}</span>
        </Detail>
      )}
    </dl>
  );
}

function directPhrase(kind: DirectKind, subject: string, other: string): string {
  switch (kind) {
    case 'parent':
      return `${other} as a parent of ${subject}`;
    case 'child':
      return `${other} as a child of ${subject}`;
    case 'partner':
      return `the partnership between ${subject} and ${other}`;
  }
}

/** The details of one member with their relatives; edits, deletes and unlinks them on request. */
export function ProfilePanel({
  familyId,
  memberId,
  onClose,
  onNavigate,
  onDeleted,
}: ProfilePanelProps) {
  const profile = useMemberProfile(familyId, memberId);
  const toast = useToast();
  const deleteMember = useDeleteMember(familyId);
  const removeRelationship = useDeleteRelationship(familyId);
  const [dialog, setDialog] = useState<PanelDialog | null>(null);

  const closeDialog = () => {
    deleteMember.reset();
    removeRelationship.reset();
    setDialog(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target;
    if (event.key === 'Escape' && target instanceof Node && event.currentTarget.contains(target)) {
      onClose();
    }
  };

  const body = (data: MemberProfile) => {
    const { member } = data;
    const name = displayName(member);
    const span = member.isPlaceholder ? '' : lifespanLabel(member);

    return (
      <>
        <div className="flex items-start gap-4 px-5 pt-5">
          <MemberAvatar member={member} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl leading-tight font-semibold break-words text-slate-900">
              {name}
            </h2>
            {span && <p className="text-sm text-slate-500">{span}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Chip tone="emerald">Generation {member.generation}</Chip>
              {member.isFounder && <Chip tone="sky">Founder</Chip>}
              {member.isPlaceholder && <Chip tone="amber">Placeholder</Chip>}
            </div>
          </div>
        </div>

        <div className="mt-4 flex gap-2 px-5">
          <Button size="sm" onClick={() => setDialog({ kind: 'edit' })}>
            <PencilIcon className="size-4" />
            Edit
          </Button>
          <Button size="sm" variant="danger" onClick={() => setDialog({ kind: 'delete' })}>
            <TrashIcon className="size-4" />
            Delete
          </Button>
        </div>

        <div className="mt-5 space-y-6 px-5 pb-8">
          <Details member={member} />
          <div>
            <h3 className="mb-3 border-b border-slate-200 pb-1 text-sm font-semibold text-slate-900">
              Relatives
            </h3>
            <RelativeGroups
              profile={data}
              onNavigate={onNavigate}
              onEdit={({ relationship, member: other }) =>
                setDialog({
                  kind: 'edit-relationship',
                  relationship,
                  subject: `${name} and ${displayName(other)}`,
                })
              }
              onRemove={({ relationship, kind, member: other }) =>
                setDialog({ kind: 'remove-relationship', relationship, direct: kind, other })
              }
            />
          </div>
        </div>

        {dialog?.kind === 'edit' && (
          <MemberFormDialog
            mode="edit"
            familyId={familyId}
            member={member}
            onClose={closeDialog}
            onSaved={closeDialog}
          />
        )}
        {dialog?.kind === 'delete' && (
          <ConfirmDialog
            title={`Delete ${name}?`}
            confirmLabel="Delete member"
            pending={deleteMember.isPending}
            error={deleteMember.error ? errorMessage(deleteMember.error) : null}
            onCancel={closeDialog}
            onConfirm={() =>
              deleteMember.mutate(member.id, {
                onSuccess: () => {
                  toast.success(`Deleted ${name}`);
                  onDeleted();
                },
              })
            }
            message={
              <>
                <p>
                  This permanently deletes <strong>{name}</strong> and removes every relationship
                  they are part of: their parent, child and partner links.
                </p>
                <p>
                  Their relatives are not deleted, but they may end up disconnected from the rest of
                  the tree.
                </p>
              </>
            }
          />
        )}
        {dialog?.kind === 'remove-relationship' && (
          <ConfirmDialog
            title="Remove this relationship?"
            confirmLabel="Remove relationship"
            pending={removeRelationship.isPending}
            error={removeRelationship.error ? errorMessage(removeRelationship.error) : null}
            onCancel={closeDialog}
            onConfirm={() =>
              removeRelationship.mutate(dialog.relationship.id, {
                onSuccess: () => {
                  toast.success('Relationship removed');
                  closeDialog();
                },
              })
            }
            message={
              <>
                <p>Remove {directPhrase(dialog.direct, name, displayName(dialog.other))}?</p>
                <p>Both people stay in the tree; only the link between them is removed.</p>
              </>
            }
          />
        )}
        {dialog?.kind === 'edit-relationship' && (
          <RelationshipDialog
            familyId={familyId}
            relationship={dialog.relationship}
            subject={dialog.subject}
            onClose={closeDialog}
          />
        )}
      </>
    );
  };

  const notFound = profile.error instanceof ApiError && profile.error.status === 404;

  return (
    <aside
      aria-label="Member profile"
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-40 flex flex-col bg-white shadow-xl lg:static lg:z-auto lg:w-[26rem] lg:shrink-0 lg:border-l lg:border-slate-200 lg:shadow-none"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Profile</p>
        <button
          type="button"
          aria-label="Close profile"
          onClick={onClose}
          className="-mr-1.5 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-emerald-600"
        >
          <CloseIcon className="size-5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {profile.isPending && (
          <div className="flex justify-center p-10">
            <Spinner label="Loading profile" />
          </div>
        )}
        {profile.isError && (
          <div className="p-5">
            <ErrorState
              title={
                notFound ? 'This person is not in the tree any more' : 'Could not load the profile'
              }
              message={notFound ? 'They may have been deleted.' : errorMessage(profile.error)}
              onRetry={notFound ? undefined : () => void profile.refetch()}
              action={notFound ? <Button onClick={onClose}>Close</Button> : undefined}
            />
          </div>
        )}
        {profile.data && body(profile.data)}
      </div>
    </aside>
  );
}
