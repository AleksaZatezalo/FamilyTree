import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { updateFamilySchema } from '@familytree/shared';
import { useUpdateFamily } from '../../api/families';
import { ErrorMessage } from '../ErrorMessage';
import { Button } from '../ui/Button';
import { TextAreaField, TextField } from '../ui/fields';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';

interface RenameFamilyDialogProps {
  family: { id: string; name: string; description: string | null };
  onClose: () => void;
}

export function RenameFamilyDialog({ family, onClose }: RenameFamilyDialogProps) {
  const formId = useId();
  const toast = useToast();
  const update = useUpdateFamily(family.id);
  const [name, setName] = useState(family.name);
  const [description, setDescription] = useState(family.description ?? '');
  const [errors, setErrors] = useState<{ name?: string; description?: string }>({});

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = updateFamilySchema.safeParse({ name, description });
    if (!parsed.success) {
      const next: { name?: string; description?: string } = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if ((field === 'name' || field === 'description') && !next[field]) {
          next[field] = issue.message;
        }
      }
      setErrors(next);
      return;
    }
    setErrors({});
    update.mutate(parsed.data, {
      onSuccess: () => {
        toast.success('Family updated');
        onClose();
      },
    });
  };

  return (
    <Modal
      title="Rename family"
      onClose={onClose}
      dismissible={!update.isPending}
      footer={
        <>
          <Button onClick={onClose} disabled={update.isPending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="primary" disabled={update.isPending}>
            {update.isPending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="space-y-3">
        <TextField
          label="Family name"
          required
          maxLength={200}
          autoComplete="off"
          data-autofocus
          value={name}
          error={errors.name}
          disabled={update.isPending}
          onChange={(event) => {
            setName(event.target.value);
            setErrors((current) => ({ ...current, name: undefined }));
          }}
        />
        <TextAreaField
          label="Description"
          rows={3}
          maxLength={2000}
          value={description}
          error={errors.description}
          disabled={update.isPending}
          onChange={(event) => {
            setDescription(event.target.value);
            setErrors((current) => ({ ...current, description: undefined }));
          }}
        />
        <ErrorMessage error={update.error} />
      </form>
    </Modal>
  );
}
