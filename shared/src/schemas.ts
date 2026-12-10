import { z } from 'zod';
import { EXPORT_FORMATS, GENDERS, PARENTAL_TYPES, PARTNER_STATUSES } from './enums';

export const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

/** Calendar date as `YYYY-MM-DD`. */
export const isoDateSchema = z.iso.date();

const optionalDate = isoDateSchema.nullable().optional();

const YEAR_MESSAGE = 'Enter a year between 1000 and 9999';

/** A four-digit year, for people whose full date is not known. */
const optionalYear = z
  .number({ error: YEAR_MESSAGE })
  .int(YEAR_MESSAGE)
  .min(1000, YEAR_MESSAGE)
  .max(9999, YEAR_MESSAGE)
  .nullable()
  .optional();

/** Trimmed text; empty strings are stored as `null`. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();

/**
 * Birth and death are each recorded as a full date or, when that is all that is known, as a year.
 */
export interface LifeEvents {
  birthDate?: string | null;
  birthYear?: number | null;
  deathDate?: string | null;
  deathYear?: number | null;
  isLiving?: boolean;
}

const yearOf = (date: string | null | undefined, year: number | null | undefined) =>
  date ? Number(date.slice(0, 4)) : (year ?? null);

/**
 * Returns a human-readable problem with the combination of life-event fields, or `null` when they
 * are consistent. Used on create (inside the schema) and on update (after merging with stored data).
 */
export function checkMemberConsistency(
  member: LifeEvents,
): { field: 'birthYear' | 'deathDate' | 'deathYear' | 'isLiving'; message: string } | null {
  if (member.birthDate && member.birthYear != null) {
    return { field: 'birthYear', message: 'Give either a birth date or a birth year, not both' };
  }
  if (member.deathDate && member.deathYear != null) {
    return { field: 'deathYear', message: 'Give either a death date or a death year, not both' };
  }
  if ((member.deathDate || member.deathYear != null) && member.isLiving === true) {
    return {
      field: 'isLiving',
      message: 'A member with a death date or year cannot be marked as living',
    };
  }
  if (member.birthDate && member.deathDate) {
    return member.deathDate < member.birthDate
      ? { field: 'deathDate', message: 'Death date cannot be before birth date' }
      : null;
  }
  const born = yearOf(member.birthDate, member.birthYear);
  const died = yearOf(member.deathDate, member.deathYear);
  if (born !== null && died !== null && died < born) {
    return {
      field: member.deathDate ? 'deathDate' : 'deathYear',
      message: 'Death year cannot be before birth year',
    };
  }
  return null;
}

const memberShape = {
  firstName: z.string().trim().min(1, 'First name is required').max(100),
  lastName: optionalText(100),
  maidenName: optionalText(100),
  gender: z.enum(GENDERS).optional(),
  birthDate: optionalDate,
  birthYear: optionalYear,
  birthPlace: optionalText(200),
  deathDate: optionalDate,
  deathYear: optionalYear,
  deathPlace: optionalText(200),
  isLiving: z.boolean().optional(),
  notes: optionalText(5000),
};

function refineMemberConsistency(member: LifeEvents, ctx: z.core.$RefinementCtx) {
  const problem = checkMemberConsistency(member);
  if (problem) {
    ctx.addIssue({ code: 'custom', message: problem.message, path: [problem.field] });
  }
}

export const memberFieldsSchema = z.strictObject(memberShape).superRefine(refineMemberConsistency);

const parentalType = z.enum(PARENTAL_TYPES).optional();
const partnerStatus = z.enum(PARTNER_STATUSES).optional();

/** How a newly created member relates to an existing member (the "+" menu on a member card). */
export const addRelationSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('child'),
    toMemberId: uuidSchema,
    /** The child's other parent, when known (usually a partner of `toMemberId`). */
    otherParentId: uuidSchema.optional(),
    parentalType,
  }),
  z.strictObject({
    type: z.literal('parent'),
    toMemberId: uuidSchema,
    parentalType,
    /** Also record a partnership with the child's existing parent, if exactly one is on record. */
    partnerWithOtherParent: z.boolean().optional(),
  }),
  z.strictObject({
    type: z.literal('spouse'),
    toMemberId: uuidSchema,
    partnerStatus,
    startDate: optionalDate,
    endDate: optionalDate,
  }),
  /** Shares all parents of `toMemberId`; a placeholder parent is created if there are none. */
  z.strictObject({ type: z.literal('sibling'), toMemberId: uuidSchema }),
]);
export type AddRelationInput = z.infer<typeof addRelationSchema>;

export const createMemberSchema = z
  .strictObject({ ...memberShape, relation: addRelationSchema.optional() })
  .superRefine(refineMemberConsistency);
export type CreateMemberInput = z.infer<typeof createMemberSchema>;

export const updateMemberSchema = z
  .strictObject(memberShape)
  .partial()
  .superRefine((member, ctx) => {
    if (Object.keys(member).length === 0) {
      ctx.addIssue({ code: 'custom', message: 'At least one field is required', path: [] });
    }
    refineMemberConsistency(member, ctx);
  });
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;

export type MemberFieldsInput = z.infer<typeof memberFieldsSchema>;

export const createFamilySchema = z.strictObject({
  name: z.string().trim().min(1, 'Family name is required').max(200),
  description: optionalText(2000),
  foundingMember: memberFieldsSchema,
});
export type CreateFamilyInput = z.infer<typeof createFamilySchema>;

export const updateFamilySchema = z
  .strictObject({
    name: z.string().trim().min(1, 'Family name is required').max(200).optional(),
    description: optionalText(2000),
  })
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');
export type UpdateFamilyInput = z.infer<typeof updateFamilySchema>;

/** Links two existing members. */
export const createRelationshipSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('PARENT_CHILD'),
    parentId: uuidSchema,
    childId: uuidSchema,
    parentalType,
  }),
  z.strictObject({
    type: z.literal('PARTNERSHIP'),
    memberAId: uuidSchema,
    memberBId: uuidSchema,
    partnerStatus,
    startDate: optionalDate,
    endDate: optionalDate,
  }),
]);
export type CreateRelationshipInput = z.infer<typeof createRelationshipSchema>;

/** Only the details of a relationship can change; to change who is linked, delete and re-create it. */
export const updateRelationshipSchema = z
  .strictObject({
    parentalType,
    partnerStatus,
    startDate: optionalDate,
    endDate: optionalDate,
  })
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');
export type UpdateRelationshipInput = z.infer<typeof updateRelationshipSchema>;

export const familyParamsSchema = z.strictObject({ id: uuidSchema });
export const memberParamsSchema = z.strictObject({ id: uuidSchema, memberId: uuidSchema });
export const relationshipParamsSchema = z.strictObject({
  id: uuidSchema,
  relationshipId: uuidSchema,
});

/** Accepts `?generation=1&generation=2` as well as `?generation=1,2`. */
const generationList = z.preprocess(
  (value) =>
    value === undefined
      ? undefined
      : (Array.isArray(value) ? value : [value]).flatMap((item) => String(item).split(',')),
  z.array(z.coerce.number().int().min(1).max(1000)).max(100).optional(),
);

export const memberQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  generation: generationList,
  gender: z.enum(GENDERS).optional(),
  living: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});
export type MemberQuery = z.infer<typeof memberQuerySchema>;

export const exportQuerySchema = z.object({
  format: z.enum(EXPORT_FORMATS).default('json'),
});
