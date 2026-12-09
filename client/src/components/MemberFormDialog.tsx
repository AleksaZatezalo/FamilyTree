import { useId } from 'react';
import type { Member } from '@familytree/shared';
import { displayName } from '@familytree/shared';
import { useAddMember, useUpdateMember } from '../api/members';
import { MemberForm } from './MemberForm';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';
import { useToast } from './ui/Toast';

type MemberFormDialogProps = { familyId: string; onClose: () => void } & (
  | { mode: 'create'; onSaved: (member: Member) => void; member?: undefined }
  | { mode: 'edit'; member: Member; onSaved: (member: Member) => void }
);

/** Adds a member without a relation (the first one, or the start of a separate branch), or edits one. */
export function MemberFormDialog(props: MemberFormDialogProps) {
  const { familyId, onClose } = props;
  const formId = useId();
  const toast = useToast();
  const add = useAddMember(familyId);
  const update = useUpdateMember(familyId);
  const mutation = props.mode === 'create' ? add : update;
  const editing = props.mode === 'edit' ? props.member : null;

  return (
    <Modal
      title={editing ? `Edit ${displayName(editing)}` : 'Add a person'}
      size="lg"
      onClose={onClose}
      dismissible={!mutation.isPending}
      footer={
        <>
          <Button onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="primary" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving…' : editing ? 'Save changes' : 'Add person'}
          </Button>
        </>
      }
    >
      <MemberForm
        id={formId}
        initial={editing}
        hideActions
        pending={mutation.isPending}
        error={mutation.error}
        notice={
          editing?.isPlaceholder
            ? 'This is a placeholder for an unknown parent. Saving turns it into a regular member.'
            : undefined
        }
        onSubmit={(payload) => {
          if (props.mode === 'edit') {
            update.mutate(
              { memberId: props.member.id, input: payload },
              {
                onSuccess: (member) => {
                  toast.success(`Saved ${displayName(member)}`);
                  props.onSaved(member);
                },
              },
            );
          } else {
            add.mutate(payload, {
              onSuccess: ({ member }) => {
                toast.success(`Added ${displayName(member)}`);
                props.onSaved(member);
              },
            });
          }
        }}
      />
    </Modal>
  );
}
