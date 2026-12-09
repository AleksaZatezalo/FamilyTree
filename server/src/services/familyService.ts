import type {
  CreateFamilyInput,
  FamilyDetail,
  FamilySummary,
  UpdateFamilyInput,
} from '@familytree/shared';
import type { Db } from '../db';
import type { Family as FamilyRow } from '../generated/prisma/client';
import { loadFamilyData, withGenerations } from './familyData';
import { memberCreateData } from './memberData';

type FamilyWithCount = FamilyRow & { _count: { members: number } };

const toSummary = (family: FamilyWithCount): FamilySummary => ({
  id: family.id,
  name: family.name,
  description: family.description,
  memberCount: family._count.members,
  createdAt: family.createdAt.toISOString(),
  updatedAt: family.updatedAt.toISOString(),
});

const withMemberCount = { _count: { select: { members: true } } } as const;

export function createFamilyService(db: Db) {
  async function get(id: string): Promise<FamilyDetail> {
    const data = await loadFamilyData(db, id);
    const members = withGenerations(data.members, data.graph);
    return {
      id: data.family.id,
      name: data.family.name,
      description: data.family.description,
      memberCount: members.length,
      createdAt: data.family.createdAt.toISOString(),
      updatedAt: data.family.updatedAt.toISOString(),
      members,
      relationships: data.relationships,
      generationCount: members.reduce((highest, member) => Math.max(highest, member.generation), 0),
    };
  }

  return {
    async list(): Promise<FamilySummary[]> {
      const families = await db.family.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        include: withMemberCount,
      });
      return families.map(toSummary);
    },

    async create(input: CreateFamilyInput): Promise<FamilyDetail> {
      const familyId = await db.$transaction(async (tx) => {
        const family = await tx.family.create({
          data: { name: input.name, description: input.description ?? null },
        });
        await tx.member.create({
          data: { familyId: family.id, isFounder: true, ...memberCreateData(input.foundingMember) },
        });
        return family.id;
      });
      return get(familyId);
    },

    get,

    async update(id: string, input: UpdateFamilyInput): Promise<FamilySummary> {
      const family = await db.family.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
        },
        include: withMemberCount,
      });
      return toSummary(family);
    },

    async remove(id: string): Promise<void> {
      await db.family.delete({ where: { id } });
    },
  };
}
