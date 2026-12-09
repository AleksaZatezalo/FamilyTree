import type {
  CreateRelationshipInput,
  Relationship,
  UpdateRelationshipInput,
} from '@familytree/shared';
import type { Db } from '../db';
import type { Prisma } from '../generated/prisma/client';
import { badRequest, conflict, notFound } from '../http/errors';
import {
  assertBiologicalParentCapacity,
  assertDatesOrdered,
  loadFamilyData,
  lockFamily,
  parentLink,
  partnershipLink,
  removeOrphanPlaceholders,
  requireMember,
} from './familyData';
import type { FamilyData } from './familyData';
import { toDateValue, toRelationship } from './mappers';

function planNewLink(data: FamilyData, familyId: string, input: CreateRelationshipInput) {
  if (input.type === 'PARENT_CHILD') {
    const { parentId, childId } = input;
    requireMember(data, parentId);
    requireMember(data, childId);
    if (parentId === childId) throw badRequest('A member cannot be their own parent');

    const parentalType = input.parentalType ?? 'BIOLOGICAL';
    if (data.graph.parentsOf(childId).includes(parentId)) {
      throw conflict('This parent link already exists');
    }
    if (data.graph.wouldCreateCycle(parentId, childId)) {
      throw conflict('This link would make a member their own ancestor');
    }
    if (data.graph.partnersOf(parentId).includes(childId)) {
      throw conflict('A parent cannot also be the partner of their own child');
    }
    if (parentalType === 'BIOLOGICAL') assertBiologicalParentCapacity(data, childId);
    return parentLink(familyId, parentId, childId, parentalType);
  }

  const { memberAId, memberBId } = input;
  requireMember(data, memberAId);
  requireMember(data, memberBId);
  if (memberAId === memberBId) throw badRequest('A member cannot be their own partner');
  if (data.graph.partnersOf(memberAId).includes(memberBId)) {
    throw conflict('These members are already partners');
  }
  if (
    data.graph.parentsOf(memberAId).includes(memberBId) ||
    data.graph.parentsOf(memberBId).includes(memberAId)
  ) {
    throw conflict('A parent cannot be the partner of their own child');
  }
  assertDatesOrdered(input.startDate, input.endDate);
  return partnershipLink(
    familyId,
    memberAId,
    memberBId,
    input.partnerStatus ?? 'MARRIED',
    input.startDate,
    input.endDate,
  );
}

export function createRelationshipService(db: Db) {
  return {
    async create(familyId: string, input: CreateRelationshipInput): Promise<Relationship> {
      return db.$transaction(async (tx) => {
        await lockFamily(tx, familyId);
        const data = await loadFamilyData(tx, familyId);
        const link = planNewLink(data, familyId, input);
        return toRelationship(await tx.relationship.create({ data: link }));
      });
    },

    async update(
      familyId: string,
      relationshipId: string,
      input: UpdateRelationshipInput,
    ): Promise<Relationship> {
      return db.$transaction(async (tx) => {
        await lockFamily(tx, familyId);
        const data = await loadFamilyData(tx, familyId);
        const existing = data.relationships.find(
          (relationship) => relationship.id === relationshipId,
        );
        if (!existing) throw notFound('Relationship');

        const changes: Prisma.RelationshipUncheckedUpdateInput = {};
        if (existing.type === 'PARENT_CHILD') {
          if (
            input.partnerStatus !== undefined ||
            input.startDate !== undefined ||
            input.endDate !== undefined
          ) {
            throw badRequest('Status and dates only apply to partnerships');
          }
          if (input.parentalType === 'BIOLOGICAL') {
            assertBiologicalParentCapacity(data, existing.toId, existing.id);
          }
          if (input.parentalType !== undefined) changes.parentalType = input.parentalType;
        } else {
          if (input.parentalType !== undefined) {
            throw badRequest('Parental type only applies to parent links');
          }
          const startDate = input.startDate !== undefined ? input.startDate : existing.startDate;
          const endDate = input.endDate !== undefined ? input.endDate : existing.endDate;
          assertDatesOrdered(startDate, endDate);
          if (input.partnerStatus !== undefined) changes.partnerStatus = input.partnerStatus;
          if (input.startDate !== undefined) changes.startDate = toDateValue(input.startDate);
          if (input.endDate !== undefined) changes.endDate = toDateValue(input.endDate);
        }

        const updated = await tx.relationship.update({
          where: { id: relationshipId },
          data: changes,
        });
        return toRelationship(updated);
      });
    },

    async remove(familyId: string, relationshipId: string): Promise<void> {
      await db.$transaction(async (tx) => {
        await lockFamily(tx, familyId);
        const existing = await tx.relationship.findFirst({
          where: { id: relationshipId, familyId },
          select: { id: true },
        });
        if (!existing) throw notFound('Relationship');
        await tx.relationship.delete({ where: { id: relationshipId } });
        await removeOrphanPlaceholders(tx, familyId);
      });
    },
  };
}
