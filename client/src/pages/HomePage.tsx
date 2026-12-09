import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { FamilySummary } from '@familytree/shared';
import { describeError } from '../api/client';
import { useDeleteFamily, useFamilies } from '../api/families';
import { FamilyCard } from '../components/families/FamilyCard';
import { NewFamilyDialog } from '../components/families/NewFamilyDialog';
import { RenameFamilyDialog } from '../components/families/RenameFamilyDialog';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState, ErrorState, Spinner } from '../components/ui/Feedback';
import { PlusIcon } from '../components/ui/icons';
import { useToast } from '../components/ui/Toast';

export function HomePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const families = useFamilies();
  const remove = useDeleteFamily();
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<FamilySummary | null>(null);
  const [deleting, setDeleting] = useState<FamilySummary | null>(null);

  useEffect(() => {
    document.title = 'FamilyTree';
  }, []);

  const closeDelete = () => {
    setDeleting(null);
    remove.reset();
  };

  const newFamilyButton = (
    <Button variant="primary" onClick={() => setCreating(true)}>
      <PlusIcon className="size-4" />
      New Family
    </Button>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link
            to="/"
            className="flex items-center gap-2 rounded-lg text-lg font-semibold text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <span aria-hidden="true">🌳</span>
            FamilyTree
          </Link>
          {newFamilyButton}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900">Your families</h1>
          <p className="mt-1 text-sm text-slate-500">
            Open a family to explore its tree, or start a new one.
          </p>
        </div>

        {families.isPending && <Spinner label="Loading families" />}

        {families.isError && (
          <ErrorState
            title="Could not load your families"
            message={describeError(families.error).message}
            onRetry={() => void families.refetch()}
          />
        )}

        {families.isSuccess && families.data.length === 0 && (
          <EmptyState
            icon="🌳"
            title="No families yet"
            description="Create your first family to start adding people and relationships."
            action={
              <Button variant="primary" onClick={() => setCreating(true)}>
                <PlusIcon className="size-4" />
                Create your first family
              </Button>
            }
          />
        )}

        {families.isSuccess && families.data.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {families.data.map((family) => (
              <FamilyCard
                key={family.id}
                family={family}
                onRename={setRenaming}
                onDelete={setDeleting}
              />
            ))}
          </ul>
        )}
      </main>

      {creating && (
        <NewFamilyDialog
          onClose={() => setCreating(false)}
          onCreated={(family) => void navigate(`/families/${family.id}`)}
        />
      )}

      {renaming && <RenameFamilyDialog family={renaming} onClose={() => setRenaming(null)} />}

      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          message={
            <>
              <p>
                This permanently deletes the family, its {deleting.memberCount}{' '}
                {deleting.memberCount === 1 ? 'member' : 'members'} and all their relationships.
              </p>
              <p>This cannot be undone. Consider exporting a backup first.</p>
            </>
          }
          confirmLabel="Delete family"
          pending={remove.isPending}
          error={remove.isError ? describeError(remove.error).message : null}
          onCancel={closeDelete}
          onConfirm={() =>
            remove.mutate(deleting.id, {
              onSuccess: () => {
                toast.success(`Deleted ${deleting.name}`);
                closeDelete();
              },
            })
          }
        />
      )}
    </div>
  );
}
