import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Member, MemberFieldsInput } from '@familytree/shared';
import { useMemberForm } from '../hooks/useMemberForm';
import { EMPTY_MEMBER_FORM, memberToFormValues } from '../lib/memberForm';
import { ErrorMessage } from './ErrorMessage';
import { MemberFields } from './MemberFields';
import { Button } from './ui/Button';

interface MemberFormProps {
  /** Lets buttons outside of the form (e.g. a dialog footer) submit it. */
  id?: string;
  initial?: Member | null;
  submitLabel?: string;
  onSubmit: (payload: MemberFieldsInput) => void;
  onCancel?: () => void;
  pending?: boolean;
  /** Anything the server answered, shown above the buttons. */
  error?: unknown;
  variant?: 'full' | 'compact';
  notice?: ReactNode;
  /** Hide the built-in buttons when the surrounding dialog provides its own. */
  hideActions?: boolean;
}

export function MemberForm({
  id,
  initial,
  submitLabel = 'Save',
  onSubmit,
  onCancel,
  pending = false,
  error,
  variant = 'full',
  notice,
  hideActions = false,
}: MemberFormProps) {
  const form = useMemberForm(initial ? memberToFormValues(initial) : EMPTY_MEMBER_FORM);
  const formRef = useRef<HTMLFormElement>(null);
  const [attempts, setAttempts] = useState(0);

  useEffect(() => {
    if (attempts === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [attempts]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const payload = form.validate();
    if (payload) onSubmit(payload);
    else setAttempts((count) => count + 1);
  };

  return (
    <form ref={formRef} id={id} noValidate onSubmit={handleSubmit} className="space-y-4">
      {notice && (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">{notice}</p>
      )}
      <MemberFields form={form} variant={variant} disabled={pending} />
      <ErrorMessage error={error} />
      {!hideActions && (
        <div className="flex justify-end gap-2">
          {onCancel && (
            <Button onClick={onCancel} disabled={pending}>
              Cancel
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? 'Saving…' : submitLabel}
          </Button>
        </div>
      )}
    </form>
  );
}
