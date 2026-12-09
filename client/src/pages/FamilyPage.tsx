import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { AddRelationType, FamilyDetail } from '@familytree/shared';
import { ApiError, errorMessage } from '../api/client';
import { useFamily } from '../api/families';
import { AddRelativeDialog } from '../components/AddRelativeDialog';
import { ExportMenu } from '../components/ExportMenu';
import { GenerationFilter } from '../components/GenerationFilter';
import { MemberFormDialog } from '../components/MemberFormDialog';
import { SearchBar } from '../components/SearchBar';
import { RenameFamilyDialog } from '../components/families/RenameFamilyDialog';
import { ProfilePanel } from '../components/profile/ProfilePanel';
import { TreeCanvas } from '../components/tree/TreeCanvas';
import type { FocusRequest } from '../components/tree/types';
import { Button, buttonClass } from '../components/ui/Button';
import { ErrorState, Spinner } from '../components/ui/Feedback';
import { ArrowLeftIcon, PencilIcon, PlusIcon } from '../components/ui/icons';
import {
  clampGenerations,
  filterByGenerations,
  showGeneration,
  type GenerationFilter as GenerationFilterValue,
} from '../lib/generations';
import { layoutTree, subsetLayout } from '../lib/layout';

type FamilyDialog =
  | { kind: 'add-relative'; memberId: string; type: AddRelationType }
  | { kind: 'add-person' }
  | { kind: 'rename' };

const memberPath = (familyId: string, memberId: string) =>
  `/families/${encodeURIComponent(familyId)}/members/${encodeURIComponent(memberId)}`;

export function FamilyPage() {
  const { familyId = '', memberId } = useParams();
  const family = useFamily(familyId);

  if (family.data)
    return <FamilyView key={family.data.id} family={family.data} memberId={memberId} />;

  const notFound = family.error instanceof ApiError && family.error.status === 404;
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
      {family.isError ? (
        <ErrorState
          title={notFound ? 'This family does not exist' : 'Could not load the family'}
          message={
            notFound
              ? 'It may have been deleted, or the link is wrong.'
              : errorMessage(family.error)
          }
          onRetry={notFound ? undefined : () => void family.refetch()}
          action={
            <Link to="/" className={buttonClass('secondary')}>
              Back to all families
            </Link>
          }
        />
      ) : (
        <Spinner label="Loading family" />
      )}
    </main>
  );
}

interface FamilyViewProps {
  family: FamilyDetail;
  memberId: string | undefined;
}

function FamilyView({ family, memberId }: FamilyViewProps) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<GenerationFilterValue>(null);
  const [wanted, setWanted] = useState<FocusRequest | null>(() =>
    memberId ? { memberId, nonce: 0 } : null,
  );
  const [dialog, setDialog] = useState<FamilyDialog | null>(null);
  const nextNonce = useRef(1);

  useEffect(() => {
    document.title = `${family.name} · FamilyTree`;
    return () => {
      document.title = 'FamilyTree';
    };
  }, [family.name]);

  const { generationCount } = family;
  const membersById = useMemo(
    () => new Map(family.members.map((member) => [member.id, member])),
    [family.members],
  );

  // The view is centred once the address names the member, i.e. after the profile panel has
  // taken its place and the canvas has its final size.
  const focus =
    wanted && wanted.memberId === memberId && membersById.has(wanted.memberId) ? wanted : null;

  // A member that is being brought into view must not stay hidden by the generation filter.
  const shown = useMemo(() => {
    const current = clampGenerations(filter, generationCount);
    const target = focus ? membersById.get(focus.memberId) : undefined;
    return target ? showGeneration(current, target.generation, generationCount) : current;
  }, [filter, focus, membersById, generationCount]);

  const visible = useMemo(
    () => filterByGenerations(family.members, family.relationships, shown),
    [family.members, family.relationships, shown],
  );

  // The tree is laid out once, whatever the filter: hiding generations never moves a card.
  const fullLayout = useMemo(
    () => layoutTree(family.members, family.relationships),
    [family.members, family.relationships],
  );
  const layout = useMemo(
    () =>
      shown === null
        ? fullLayout
        : subsetLayout(fullLayout, new Set(visible.members.map((member) => member.id))),
    [shown, fullLayout, visible.members],
  );

  const focusMember = (id: string) => {
    setWanted({ memberId: id, nonce: nextNonce.current++ });
    void navigate(memberPath(family.id, id));
  };

  const handleFocused = (request: FocusRequest) => {
    const member = membersById.get(request.memberId);
    if (member) {
      setFilter((current) =>
        showGeneration(
          clampGenerations(current, generationCount),
          member.generation,
          generationCount,
        ),
      );
    }
    setWanted((current) => (current?.nonce === request.nonce ? null : current));
  };

  const dialogMember =
    dialog?.kind === 'add-relative' ? membersById.get(dialog.memberId) : undefined;

  return (
    <div className="flex h-dvh flex-col bg-slate-50">
      <header className="relative z-20 border-b border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <ArrowLeftIcon className="size-4" />
            All families
          </Link>

          <div className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className="text-xl">
              🌳
            </span>
            <h1 className="truncate text-lg font-semibold text-slate-900">{family.name}</h1>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Rename family"
              onClick={() => setDialog({ kind: 'rename' })}
            >
              <PencilIcon className="size-4" />
              Rename
            </Button>
          </div>

          <div className="min-w-56 flex-1 sm:max-w-sm">
            <SearchBar familyId={family.id} onSelectMember={(member) => focusMember(member.id)} />
          </div>

          <GenerationFilter generationCount={generationCount} filter={shown} onChange={setFilter} />

          <div className="ml-auto flex items-center gap-2">
            <Button size="sm" onClick={() => setDialog({ kind: 'add-person' })}>
              <PlusIcon className="size-4" />
              Add person
            </Button>
            <ExportMenu
              familyId={family.id}
              familyName={family.name}
              members={visible.members}
              relationships={visible.relationships}
            />
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <main className="relative min-w-0 flex-1">
          <TreeCanvas
            layout={layout}
            members={membersById}
            selectedId={memberId ?? null}
            focusRequest={focus}
            onFocusHandled={handleFocused}
            fitKey={family.id}
            onSelect={(id) => void navigate(memberPath(family.id, id))}
            onAddRelative={(id, type) => setDialog({ kind: 'add-relative', memberId: id, type })}
            onAddFirstMember={() => setDialog({ kind: 'add-person' })}
          />
        </main>

        {memberId && (
          <ProfilePanel
            key={memberId}
            familyId={family.id}
            memberId={memberId}
            onClose={() => void navigate(`/families/${encodeURIComponent(family.id)}`)}
            onNavigate={focusMember}
            onDeleted={() => void navigate(`/families/${encodeURIComponent(family.id)}`)}
          />
        )}
      </div>

      {dialog?.kind === 'rename' && (
        <RenameFamilyDialog
          family={{ id: family.id, name: family.name, description: family.description }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'add-person' && (
        <MemberFormDialog
          mode="create"
          familyId={family.id}
          onClose={() => setDialog(null)}
          onSaved={(member) => {
            setDialog(null);
            focusMember(member.id);
          }}
        />
      )}
      {dialog?.kind === 'add-relative' && dialogMember && (
        <AddRelativeDialog
          familyId={family.id}
          member={dialogMember}
          initialType={dialog.type}
          members={family.members}
          relationships={family.relationships}
          onClose={() => setDialog(null)}
          onAdded={(newMemberId) => {
            if (newMemberId) focusMember(newMemberId);
          }}
        />
      )}
    </div>
  );
}
