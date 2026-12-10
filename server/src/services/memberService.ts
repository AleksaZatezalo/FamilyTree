import { randomUUID } from 'node:crypto';
import { PLACEHOLDER_FIRST_NAME, checkMemberConsistency } from '@familytree/shared';
import type {
  AddMemberResult,
  AddRelationInput,
  CreateMemberInput,
  FamilyMember,
  LinkedMember,
  Member,
  MemberProfile,
  MemberQuery,
  UpdateMemberInput,
} from '@familytree/shared';
import { searchMembers } from '../domain/search';
import type { Db } from '../db';
import type { Prisma } from '../generated/prisma/client';
import { badRequest, notFound } from '../http/errors';
import {
  assertBiologicalParentCapacity,
  assertDatesOrdered,
  loadFamilyData,
  lockFamily,
  parentLink,
  partnershipLink,
  removeOrphanPlaceholders,
  requireMember,
  withGenerations,
} from './familyData';
import type { FamilyData } from './familyData';
import { memberCreateData, memberUpdateData, normalizeLifeEvents } from './memberData';
import { toDateString, toMember, toRelationship } from './mappers';

interface RelationPlan {
  placeholders: Prisma.MemberUncheckedCreateInput[];
  links: Prisma.RelationshipUncheckedCreateInput[];
}

/** Works out which relationships (and placeholder parents) a new member needs. */
function planRelation(
  data: FamilyData,
  familyId: string,
  memberId: string,
  relation: AddRelationInput | undefined,
): RelationPlan {
  const plan: RelationPlan = { placeholders: [], links: [] };
  if (!relation) return plan;

  requireMember(data, relation.toMemberId);

  switch (relation.type) {
    case 'child': {
      const parentalType = relation.parentalType ?? 'BIOLOGICAL';
      const parentIds = [relation.toMemberId];
      if (relation.otherParentId !== undefined) {
        requireMember(data, relation.otherParentId);
        if (relation.otherParentId === relation.toMemberId) {
          throw badRequest('The other parent must be a different member');
        }
        parentIds.push(relation.otherParentId);
      }
      plan.links = parentIds.map((parentId) =>
        parentLink(familyId, parentId, memberId, parentalType),
      );
      return plan;
    }

    case 'parent': {
      const parentalType = relation.parentalType ?? 'BIOLOGICAL';
      if (parentalType === 'BIOLOGICAL') assertBiologicalParentCapacity(data, relation.toMemberId);
      plan.links.push(parentLink(familyId, memberId, relation.toMemberId, parentalType));
      const existingParents = data.graph.parentsOf(relation.toMemberId);
      if (relation.partnerWithOtherParent && existingParents.length === 1) {
        plan.links.push(partnershipLink(familyId, memberId, existingParents[0]!, 'PARTNERED'));
      }
      return plan;
    }

    case 'spouse': {
      assertDatesOrdered(relation.startDate, relation.endDate);
      plan.links.push(
        partnershipLink(
          familyId,
          memberId,
          relation.toMemberId,
          relation.partnerStatus ?? 'MARRIED',
          relation.startDate,
          relation.endDate,
        ),
      );
      return plan;
    }

    case 'sibling': {
      const sharedParents = data.relationships.filter(
        (link) =>
          link.type === 'PARENT_CHILD' &&
          link.toId === relation.toMemberId &&
          (link.parentalType === 'BIOLOGICAL' || link.parentalType === 'ADOPTIVE'),
      );
      if (sharedParents.length > 0) {
        plan.links = sharedParents.map((link) =>
          parentLink(familyId, link.fromId, memberId, link.parentalType!),
        );
        return plan;
      }
      const placeholderId = randomUUID();
      plan.placeholders.push({
        id: placeholderId,
        familyId,
        firstName: PLACEHOLDER_FIRST_NAME,
        isPlaceholder: true,
      });
      plan.links = [
        parentLink(familyId, placeholderId, relation.toMemberId, 'BIOLOGICAL'),
        parentLink(familyId, placeholderId, memberId, 'BIOLOGICAL'),
      ];
      return plan;
    }
  }
}

function buildProfile(data: FamilyData, memberId: string): MemberProfile {
  const byId = new Map(withGenerations(data.members, data.graph).map((m) => [m.id, m]));
  const member = byId.get(memberId)!;
  const relatives = data.graph.relativesOf(memberId);

  const members = (ids: string[]): FamilyMember[] =>
    ids.flatMap((id) => {
      const found = byId.get(id);
      return found ? [found] : [];
    });

  const linked = (
    ids: string[],
    isLink: (otherId: string, link: (typeof data.relationships)[number]) => boolean,
  ): LinkedMember[] =>
    ids.flatMap((id) => {
      const found = byId.get(id);
      const relationship = data.relationships.find((link) => isLink(id, link));
      return found && relationship ? [{ member: found, relationship }] : [];
    });

  return {
    member,
    relatives: {
      parents: linked(
        relatives.parents,
        (id, link) => link.type === 'PARENT_CHILD' && link.fromId === id && link.toId === memberId,
      ),
      children: linked(
        relatives.children,
        (id, link) => link.type === 'PARENT_CHILD' && link.fromId === memberId && link.toId === id,
      ),
      partners: linked(
        relatives.partners,
        (id, link) =>
          link.type === 'PARTNERSHIP' &&
          ((link.fromId === memberId && link.toId === id) ||
            (link.fromId === id && link.toId === memberId)),
      ),
      siblings: relatives.siblings.flatMap(({ id, half }) => {
        const found = byId.get(id);
        return found ? [{ member: found, half }] : [];
      }),
      grandparents: members(relatives.grandparents),
      grandchildren: members(relatives.grandchildren),
      auntsUncles: members(relatives.auntsUncles),
      niecesNephews: members(relatives.niecesNephews),
      cousins: members(relatives.cousins),
    },
  };
}

export function createMemberService(db: Db) {
  return {
    async search(familyId: string, query: MemberQuery): Promise<FamilyMember[]> {
      const data = await loadFamilyData(db, familyId);
      return searchMembers(withGenerations(data.members, data.graph), query);
    },

    async profile(familyId: string, memberId: string): Promise<MemberProfile> {
      const data = await loadFamilyData(db, familyId);
      if (!data.graph.has(memberId)) throw notFound('Member');
      return buildProfile(data, memberId);
    },

    async create(familyId: string, input: CreateMemberInput): Promise<AddMemberResult> {
      const { relation, ...fields } = input;
      return db.$transaction(async (tx) => {
        await lockFamily(tx, familyId);
        const data = await loadFamilyData(tx, familyId);
        const memberId = randomUUID();
        const plan = planRelation(data, familyId, memberId, relation);

        const member = await tx.member.create({
          data: { id: memberId, familyId, ...memberCreateData(fields) },
        });
        const placeholderMembers: Member[] = [];
        for (const placeholder of plan.placeholders) {
          placeholderMembers.push(toMember(await tx.member.create({ data: placeholder })));
        }
        const relationships = [];
        for (const link of plan.links) {
          relationships.push(toRelationship(await tx.relationship.create({ data: link })));
        }
        return { member: toMember(member), relationships, placeholderMembers };
      });
    },

    async update(
      familyId: string,
      memberId: string,
      requested: UpdateMemberInput,
    ): Promise<Member> {
      const input = normalizeLifeEvents(requested);
      return db.$transaction(async (tx) => {
        const existing = await tx.member.findFirst({ where: { id: memberId, familyId } });
        if (!existing) throw notFound('Member');

        const merged = {
          birthDate:
            input.birthDate !== undefined ? input.birthDate : toDateString(existing.birthDate),
          birthYear: input.birthYear !== undefined ? input.birthYear : existing.birthYear,
          deathDate:
            input.deathDate !== undefined ? input.deathDate : toDateString(existing.deathDate),
          deathYear: input.deathYear !== undefined ? input.deathYear : existing.deathYear,
          isLiving:
            input.isLiving ?? (input.deathDate || input.deathYear ? false : existing.isLiving),
        };
        const problem = checkMemberConsistency(merged);
        if (problem) throw badRequest(problem.message);

        const updated = await tx.member.update({
          where: { id: memberId },
          data: {
            ...memberUpdateData(input),
            isLiving: merged.isLiving,
            // Editing a placeholder means the user now knows who this is.
            ...(existing.isPlaceholder ? { isPlaceholder: false } : {}),
          },
        });
        return toMember(updated);
      });
    },

    async remove(familyId: string, memberId: string): Promise<void> {
      await db.$transaction(async (tx) => {
        await lockFamily(tx, familyId);
        const existing = await tx.member.findFirst({
          where: { id: memberId, familyId },
          select: { id: true },
        });
        if (!existing) throw notFound('Member');
        await tx.member.delete({ where: { id: memberId } });
        await removeOrphanPlaceholders(tx, familyId);
      });
    },
  };
}
