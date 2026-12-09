import type {
  AddRelationInput,
  AddRelationType,
  CreateRelationshipInput,
  FamilyMember,
  ParentalType,
  PartnerStatus,
  Relationship,
} from '@familytree/shared';
import { ENDED_PARTNER_STATUSES } from './labels';

export function parentsOf(memberId: string, relationships: readonly Relationship[]): string[] {
  return relationships
    .filter((rel) => rel.type === 'PARENT_CHILD' && rel.toId === memberId)
    .map((rel) => rel.fromId);
}

export function childrenOf(memberId: string, relationships: readonly Relationship[]): string[] {
  return relationships
    .filter((rel) => rel.type === 'PARENT_CHILD' && rel.fromId === memberId)
    .map((rel) => rel.toId);
}

export function partnersOf(memberId: string, relationships: readonly Relationship[]): string[] {
  return relationships
    .filter(
      (rel) => rel.type === 'PARTNERSHIP' && (rel.fromId === memberId || rel.toId === memberId),
    )
    .map((rel) => (rel.fromId === memberId ? rel.toId : rel.fromId));
}

function reachable(start: string, next: (id: string) => string[]): Set<string> {
  const seen = new Set<string>();
  const stack = [start];
  while (stack.length > 0) {
    for (const id of next(stack.pop()!)) {
      if (!seen.has(id)) {
        seen.add(id);
        stack.push(id);
      }
    }
  }
  return seen;
}

/**
 * People that can be linked to `member` as the given kind of relative without the server having
 * to refuse: nobody twice, and no loops (a descendant as parent, an ancestor as child).
 */
export function linkableMembers(
  type: AddRelationType,
  member: FamilyMember,
  members: readonly FamilyMember[],
  relationships: readonly Relationship[],
): FamilyMember[] {
  if (type === 'sibling') return [];
  const parents = parentsOf(member.id, relationships);
  const children = childrenOf(member.id, relationships);
  const excluded = new Set([member.id]);

  if (type === 'parent') {
    for (const id of parents) excluded.add(id);
    for (const id of reachable(member.id, (current) => childrenOf(current, relationships))) {
      excluded.add(id);
    }
  } else if (type === 'child') {
    for (const id of children) excluded.add(id);
    for (const id of reachable(member.id, (current) => parentsOf(current, relationships))) {
      excluded.add(id);
    }
  } else {
    for (const id of [...partnersOf(member.id, relationships), ...parents, ...children]) {
      excluded.add(id);
    }
  }
  return members.filter((candidate) => !excluded.has(candidate.id));
}

export interface RelationOptions {
  otherParentId: string;
  /** Only offered when the member has exactly one parent on record. */
  partnerWithOtherParent: boolean | null;
  parentalType: ParentalType;
  partnerStatus: PartnerStatus;
  startDate: string;
  endDate: string;
}

const isEnded = (status: PartnerStatus) => ENDED_PARTNER_STATUSES.includes(status);

/** The `relation` of a new member; keys the API does not know for that kind are never sent. */
export function buildRelation(
  type: AddRelationType,
  memberId: string,
  options: RelationOptions,
): AddRelationInput {
  switch (type) {
    case 'child':
      return {
        type,
        toMemberId: memberId,
        parentalType: options.parentalType,
        ...(options.otherParentId ? { otherParentId: options.otherParentId } : {}),
      };
    case 'parent':
      return {
        type,
        toMemberId: memberId,
        parentalType: options.parentalType,
        ...(options.partnerWithOtherParent === null
          ? {}
          : { partnerWithOtherParent: options.partnerWithOtherParent }),
      };
    case 'spouse':
      return {
        type,
        toMemberId: memberId,
        partnerStatus: options.partnerStatus,
        ...(options.startDate ? { startDate: options.startDate } : {}),
        ...(options.endDate && isEnded(options.partnerStatus) ? { endDate: options.endDate } : {}),
      };
    case 'sibling':
      return { type, toMemberId: memberId };
  }
}

/** The relationship between two existing members (a sibling link cannot be made this way). */
export function buildRelationship(
  type: Exclude<AddRelationType, 'sibling'>,
  memberId: string,
  otherId: string,
  options: RelationOptions,
): CreateRelationshipInput {
  switch (type) {
    case 'child':
      return {
        type: 'PARENT_CHILD',
        parentId: memberId,
        childId: otherId,
        parentalType: options.parentalType,
      };
    case 'parent':
      return {
        type: 'PARENT_CHILD',
        parentId: otherId,
        childId: memberId,
        parentalType: options.parentalType,
      };
    case 'spouse':
      return {
        type: 'PARTNERSHIP',
        memberAId: memberId,
        memberBId: otherId,
        partnerStatus: options.partnerStatus,
        ...(options.startDate ? { startDate: options.startDate } : {}),
        ...(options.endDate && isEnded(options.partnerStatus) ? { endDate: options.endDate } : {}),
      };
  }
}
