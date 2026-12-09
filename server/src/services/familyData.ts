import { MAX_BIOLOGICAL_PARENTS } from '@familytree/shared';
import type {
  FamilyMember,
  Member,
  ParentalType,
  PartnerStatus,
  Relationship,
} from '@familytree/shared';
import { FamilyGraph } from '../domain/graph';
import type { Family as FamilyRow, Prisma } from '../generated/prisma/client';
import type { Db } from '../db';
import { badRequest, conflict, notFound } from '../http/errors';
import { toDateValue, toMember, toRelationship } from './mappers';

export type Tx = Prisma.TransactionClient;
export type DbClient = Db | Tx;

export interface FamilyData {
  family: FamilyRow;
  members: Member[];
  relationships: Relationship[];
  graph: FamilyGraph;
}

export async function loadFamilyData(client: DbClient, familyId: string): Promise<FamilyData> {
  const family = await client.family.findUnique({
    where: { id: familyId },
    include: {
      members: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
      relationships: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
    },
  });
  if (!family) throw notFound('Family');

  const { members: memberRows, relationships: relationshipRows, ...familyRow } = family;
  const members = memberRows.map(toMember);
  const relationships = relationshipRows.map(toRelationship);
  return {
    family: familyRow,
    members,
    relationships,
    graph: new FamilyGraph(members, relationships),
  };
}

export function withGenerations(members: Member[], graph: FamilyGraph): FamilyMember[] {
  const generations = graph.generations();
  return members.map((member) => ({ ...member, generation: generations.get(member.id) ?? 1 }));
}

/** Serialises writes to one family so validation and insertion see the same data. */
export async function lockFamily(tx: Tx, familyId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${familyId}))) AS lock`;
}

export function requireMember(data: FamilyData, id: string): void {
  if (!data.graph.has(id)) throw notFound(`Member ${id}`);
}

export function biologicalParentCount(
  data: FamilyData,
  childId: string,
  exceptId?: string,
): number {
  return data.relationships.filter(
    (relationship) =>
      relationship.type === 'PARENT_CHILD' &&
      relationship.toId === childId &&
      relationship.parentalType === 'BIOLOGICAL' &&
      relationship.id !== exceptId,
  ).length;
}

export function assertBiologicalParentCapacity(
  data: FamilyData,
  childId: string,
  exceptId?: string,
) {
  if (biologicalParentCount(data, childId, exceptId) >= MAX_BIOLOGICAL_PARENTS) {
    throw conflict(`A member can have at most ${MAX_BIOLOGICAL_PARENTS} biological parents`);
  }
}

export function assertDatesOrdered(startDate?: string | null, endDate?: string | null) {
  if (startDate && endDate && endDate < startDate) {
    throw badRequest('End date cannot be before start date');
  }
}

export const orderedPair = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);

export function parentLink(
  familyId: string,
  parentId: string,
  childId: string,
  parentalType: ParentalType,
): Prisma.RelationshipUncheckedCreateInput {
  return {
    familyId,
    type: 'PARENT_CHILD',
    fromId: parentId,
    toId: childId,
    parentalType,
    partnerStatus: null,
    startDate: null,
    endDate: null,
  };
}

export function partnershipLink(
  familyId: string,
  memberA: string,
  memberB: string,
  partnerStatus: PartnerStatus,
  startDate?: string | null,
  endDate?: string | null,
): Prisma.RelationshipUncheckedCreateInput {
  const [fromId, toId] = orderedPair(memberA, memberB);
  return {
    familyId,
    type: 'PARTNERSHIP',
    fromId,
    toId,
    parentalType: null,
    partnerStatus,
    startDate: toDateValue(startDate) ?? null,
    endDate: toDateValue(endDate) ?? null,
  };
}

/** Placeholder parents that no longer connect to anyone are of no use. */
export async function removeOrphanPlaceholders(tx: Tx, familyId: string): Promise<void> {
  await tx.member.deleteMany({
    where: {
      familyId,
      isPlaceholder: true,
      relationshipsFrom: { none: {} },
      relationshipsTo: { none: {} },
    },
  });
}
