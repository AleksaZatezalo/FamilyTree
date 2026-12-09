import type { ReactNode } from 'react';
import { displayName, lifespanLabel } from '@familytree/shared';
import type { FamilyMember, MemberProfile, Relationship } from '@familytree/shared';
import { formatYearRange } from '../../lib/dates';
import { PARENTAL_TYPE_LABELS, PARTNER_STATUS_LABELS } from '../../lib/labels';
import { Chip } from '../ui/Feedback';
import { PencilIcon, TrashIcon } from '../ui/icons';
import { MemberAvatar } from './MemberAvatar';

export type DirectKind = 'parent' | 'partner' | 'child';

interface Entry {
  member: FamilyMember;
  chips?: ReactNode;
  detail?: string;
  /** Set for parents, partners and children: those links can be edited and removed. */
  relationship?: Relationship;
  kind?: DirectKind;
}

interface Group {
  key: string;
  title: string;
  entries: Entry[];
}

function groupsOf(relatives: MemberProfile['relatives']): Group[] {
  const plain = (members: FamilyMember[]): Entry[] => members.map((member) => ({ member }));
  const parental =
    (kind: 'parent' | 'child') =>
    (link: { member: FamilyMember; relationship: Relationship }): Entry => ({
      member: link.member,
      relationship: link.relationship,
      kind,
      chips: link.relationship.parentalType ? (
        <Chip>{PARENTAL_TYPE_LABELS[link.relationship.parentalType]}</Chip>
      ) : null,
    });

  const groups: Group[] = [
    { key: 'parents', title: 'Parents', entries: relatives.parents.map(parental('parent')) },
    {
      key: 'partners',
      title: 'Partners',
      entries: relatives.partners.map((link) => ({
        member: link.member,
        relationship: link.relationship,
        kind: 'partner',
        detail: formatYearRange(link.relationship.startDate, link.relationship.endDate),
        chips: link.relationship.partnerStatus ? (
          <Chip tone={link.relationship.partnerStatus === 'MARRIED' ? 'emerald' : 'slate'}>
            {PARTNER_STATUS_LABELS[link.relationship.partnerStatus]}
          </Chip>
        ) : null,
      })),
    },
    { key: 'children', title: 'Children', entries: relatives.children.map(parental('child')) },
    {
      key: 'siblings',
      title: 'Siblings',
      entries: relatives.siblings.map(({ member, half }) => ({
        member,
        chips: half ? <Chip tone="amber">Half</Chip> : null,
      })),
    },
    { key: 'grandparents', title: 'Grandparents', entries: plain(relatives.grandparents) },
    { key: 'grandchildren', title: 'Grandchildren', entries: plain(relatives.grandchildren) },
    { key: 'aunts-uncles', title: 'Aunts & uncles', entries: plain(relatives.auntsUncles) },
    { key: 'nieces-nephews', title: 'Nieces & nephews', entries: plain(relatives.niecesNephews) },
    { key: 'cousins', title: 'Cousins', entries: plain(relatives.cousins) },
  ];
  return groups.filter((group) => group.entries.length > 0);
}

interface RelativeGroupsProps {
  profile: MemberProfile;
  onNavigate: (memberId: string) => void;
  onEdit: (entry: { relationship: Relationship; kind: DirectKind; member: FamilyMember }) => void;
  onRemove: (entry: { relationship: Relationship; kind: DirectKind; member: FamilyMember }) => void;
}

export function RelativeGroups({ profile, onNavigate, onEdit, onRemove }: RelativeGroupsProps) {
  const groups = groupsOf(profile.relatives);
  if (groups.length === 0) {
    return <p className="text-sm text-slate-500">No relatives are recorded for this person yet.</p>;
  }

  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`relatives-${group.key}`}>
          <h3
            id={`relatives-${group.key}`}
            className="mb-1 flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-500 uppercase"
          >
            {group.title}
            <span className="rounded-full bg-slate-100 px-1.5 text-[10px] text-slate-500">
              {group.entries.length}
            </span>
          </h3>
          <ul className="space-y-0.5">
            {group.entries.map((entry) => {
              const name = displayName(entry.member);
              const subtitle = [lifespanLabel(entry.member), entry.detail]
                .filter(Boolean)
                .join(' · ');
              const { relationship, kind } = entry;
              return (
                <li
                  key={`${entry.member.id}:${relationship?.id ?? ''}`}
                  className="flex items-center gap-1 rounded-lg hover:bg-slate-50"
                >
                  <button
                    type="button"
                    onClick={() => onNavigate(entry.member.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left focus-visible:outline-2 focus-visible:outline-emerald-600"
                  >
                    <MemberAvatar member={entry.member} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-900">
                        {name}
                      </span>
                      {subtitle && (
                        <span className="block truncate text-xs text-slate-500">{subtitle}</span>
                      )}
                    </span>
                    {entry.chips}
                  </button>
                  {relationship && kind && (
                    <span className="flex shrink-0 pr-1">
                      <button
                        type="button"
                        aria-label={`Edit relationship with ${name}`}
                        onClick={() => onEdit({ relationship, kind, member: entry.member })}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-emerald-600"
                      >
                        <PencilIcon className="size-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove relationship with ${name}`}
                        onClick={() => onRemove({ relationship, kind, member: entry.member })}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-100 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-red-600"
                      >
                        <TrashIcon className="size-4" />
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
