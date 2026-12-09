import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { createFamilySchema } from '@familytree/shared';
import type { FamilyDetail } from '@familytree/shared';
import { useCreateFamily } from '../../api/families';
import { useMemberForm } from '../../hooks/useMemberForm';
import { ErrorMessage } from '../ErrorMessage';
import { MemberFields } from '../MemberFields';
import { Button } from '../ui/Button';
import { TextAreaField, TextField } from '../ui/fields';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';

interface NewFamilyDialogProps {
  onClose: () => void;
  onCreated: (family: FamilyDetail) => void;
}

/** Creates a family together with its founding member. */
export function NewFamilyDialog({ onClose, onCreated }: NewFamilyDialogProps) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const toast = useToast();
  const create = useCreateFamily();
  const founder = useMemberForm();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<{ name?: string; description?: string }>({});
  const [attempts, setAttempts] = useState(0);

  useEffect(() => {
    if (attempts === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [attempts]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const nameResult = createFamilySchema.shape.name.safeParse(name);
    const descriptionResult = createFamilySchema.shape.description.safeParse(description);
    const foundingMember = founder.validate();

    setErrors({
      name: nameResult.success ? undefined : nameResult.error.issues[0]?.message,
      description: descriptionResult.success
        ? undefined
        : descriptionResult.error.issues[0]?.message,
    });
    if (!nameResult.success || !descriptionResult.success || !foundingMember) {
      setAttempts((count) => count + 1);
      return;
    }

    create.mutate(
      { name: nameResult.data, description: descriptionResult.data ?? null, foundingMember },
      {
        onSuccess: (family) => {
          toast.success(`Created ${family.name}`);
          onCreated(family);
        },
      },
    );
  };

  return (
    <Modal
      title="New family"
      description="Name the family and add its first person. Everyone else can be added from the tree."
      size="lg"
      onClose={onClose}
      dismissible={!create.isPending}
      footer={
        <>
          <Button onClick={onClose} disabled={create.isPending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="primary" disabled={create.isPending}>
            {create.isPending ? 'Creating…' : 'Create'}
          </Button>
        </>
      }
    >
      <form ref={formRef} id={formId} noValidate onSubmit={submit} className="space-y-5">
        <div className="space-y-3">
          <TextField
            label="Family name"
            required
            maxLength={200}
            autoComplete="off"
            data-autofocus
            value={name}
            error={errors.name}
            disabled={create.isPending}
            onChange={(event) => {
              setName(event.target.value);
              setErrors((current) => ({ ...current, name: undefined }));
            }}
          />
          <TextAreaField
            label="Description"
            rows={2}
            maxLength={2000}
            value={description}
            error={errors.description}
            disabled={create.isPending}
            onChange={(event) => {
              setDescription(event.target.value);
              setErrors((current) => ({ ...current, description: undefined }));
            }}
          />
        </div>
        <fieldset className="rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-sm font-semibold text-slate-700">Founding member</legend>
          <MemberFields form={founder} variant="compact" disabled={create.isPending} />
        </fieldset>
        <ErrorMessage error={create.error} />
      </form>
    </Modal>
  );
}
