import { z } from 'zod';
import { GENDERS, PARENTAL_TYPES, PARTNER_STATUSES, RELATIONSHIP_TYPES } from '@familytree/shared';
import type {
  AddMemberResult,
  ApiErrorBody,
  FamilyDetail,
  FamilyExportJson,
  FamilyMember,
  FamilySummary,
  HealthStatus,
  Member,
  MemberProfile,
  Relationship,
} from '@familytree/shared';

/**
 * Shapes of the API responses. They document the API (see openapi/document.ts), and the
 * integration tests parse real responses with them. `satisfies` ties each one to the shared types.
 */
const date = z.iso.date();
const timestamp = z.iso.datetime();

const memberShape = {
  id: z.uuid(),
  familyId: z.uuid(),
  firstName: z.string(),
  lastName: z.string().nullable(),
  maidenName: z.string().nullable(),
  gender: z.enum(GENDERS),
  birthDate: date.nullable(),
  birthYear: z.number().int().min(1000).max(9999).nullable(),
  birthPlace: z.string().nullable(),
  deathDate: date.nullable(),
  deathYear: z.number().int().min(1000).max(9999).nullable(),
  deathPlace: z.string().nullable(),
  isLiving: z.boolean(),
  notes: z.string().nullable(),
  isFounder: z.boolean(),
  isPlaceholder: z.boolean(),
  createdAt: timestamp,
  updatedAt: timestamp,
};

export const memberSchema = z.object(memberShape).meta({
  id: 'Member',
  description: 'A person in a family.',
}) satisfies z.ZodType<Member>;

export const familyMemberSchema = z.object({ ...memberShape, generation: z.int().min(1) }).meta({
  id: 'FamilyMember',
  description:
    "A member with its computed generation (1 = top-most ancestors; spouses share their partner's generation).",
}) satisfies z.ZodType<FamilyMember>;

export const relationshipSchema = z
  .object({
    id: z.uuid(),
    familyId: z.uuid(),
    type: z.enum(RELATIONSHIP_TYPES),
    fromId: z.uuid(),
    toId: z.uuid(),
    parentalType: z.enum(PARENTAL_TYPES).nullable(),
    partnerStatus: z.enum(PARTNER_STATUSES).nullable(),
    startDate: date.nullable(),
    endDate: date.nullable(),
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  .meta({
    id: 'Relationship',
    description:
      'PARENT_CHILD: fromId is the parent and toId the child. PARTNERSHIP: an unordered pair stored with fromId < toId.',
  }) satisfies z.ZodType<Relationship>;

const familySummaryShape = {
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  memberCount: z.int().min(0),
  createdAt: timestamp,
  updatedAt: timestamp,
};

export const familySummarySchema = z
  .object(familySummaryShape)
  .meta({ id: 'FamilySummary' }) satisfies z.ZodType<FamilySummary>;

export const familyDetailSchema = z
  .object({
    ...familySummaryShape,
    members: z.array(familyMemberSchema),
    relationships: z.array(relationshipSchema),
    generationCount: z.int().min(0),
  })
  .meta({ id: 'FamilyDetail' }) satisfies z.ZodType<FamilyDetail>;

const linkedMemberSchema = z.object({
  member: familyMemberSchema,
  relationship: relationshipSchema,
});

export const memberProfileSchema = z
  .object({
    member: familyMemberSchema,
    relatives: z.object({
      parents: z.array(linkedMemberSchema),
      children: z.array(linkedMemberSchema),
      partners: z.array(linkedMemberSchema),
      siblings: z.array(z.object({ member: familyMemberSchema, half: z.boolean() })),
      grandparents: z.array(familyMemberSchema),
      grandchildren: z.array(familyMemberSchema),
      auntsUncles: z.array(familyMemberSchema),
      niecesNephews: z.array(familyMemberSchema),
      cousins: z.array(familyMemberSchema),
    }),
  })
  .meta({
    id: 'MemberProfile',
    description: 'A member and everyone related to them. Siblings and extended family are derived.',
  }) satisfies z.ZodType<MemberProfile>;

export const addMemberResultSchema = z
  .object({
    member: memberSchema,
    relationships: z.array(relationshipSchema),
    placeholderMembers: z.array(memberSchema),
  })
  .meta({ id: 'AddMemberResult' }) satisfies z.ZodType<AddMemberResult>;

export const familyExportSchema = z
  .object({
    format: z.literal('familytree-export'),
    version: z.literal(1),
    exportedAt: timestamp,
    family: z.object({
      id: z.uuid(),
      name: z.string(),
      description: z.string().nullable(),
      createdAt: timestamp,
      updatedAt: timestamp,
    }),
    members: z.array(memberSchema),
    relationships: z.array(relationshipSchema),
  })
  .meta({ id: 'FamilyExport' }) satisfies z.ZodType<FamilyExportJson>;

export const healthSchema = z
  .object({
    status: z.enum(['ok', 'degraded']),
    database: z.enum(['up', 'down']),
    uptimeSeconds: z.number(),
  })
  .meta({ id: 'HealthStatus' }) satisfies z.ZodType<HealthStatus>;

export const apiErrorSchema = z
  .object({
    error: z.object({
      code: z.string(),
      message: z.string(),
      details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
    }),
  })
  .meta({ id: 'ApiError' }) satisfies z.ZodType<ApiErrorBody>;
