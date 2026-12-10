import { describe, expect, it } from 'vitest';
import {
  addRelationSchema,
  checkMemberConsistency,
  createFamilySchema,
  createMemberSchema,
  createRelationshipSchema,
  exportQuerySchema,
  memberQuerySchema,
  updateFamilySchema,
  updateMemberSchema,
  updateRelationshipSchema,
  uuidSchema,
} from './schemas';

const id = '3f2b8c1e-5a47-4d9e-9c3b-0d1f2a3b4c5d';
const otherId = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

const issuePaths = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  result.error?.issues.map((issue) => issue.path.join('.')) ?? [];

describe('checkMemberConsistency', () => {
  it('accepts consistent combinations', () => {
    expect(checkMemberConsistency({})).toBeNull();
    expect(checkMemberConsistency({ isLiving: true, birthDate: '1950-01-01' })).toBeNull();
    expect(checkMemberConsistency({ isLiving: false })).toBeNull();
    expect(
      checkMemberConsistency({ birthDate: '1900-01-01', deathDate: '1900-01-01', isLiving: false }),
    ).toBeNull();
  });

  it('flags a death date on a living member and a death before the birth', () => {
    expect(checkMemberConsistency({ deathDate: '2000-01-01', isLiving: true })?.field).toBe(
      'isLiving',
    );
    expect(
      checkMemberConsistency({ birthDate: '2000-01-01', deathDate: '1999-12-31' })?.field,
    ).toBe('deathDate');
  });

  it('flags a death year on a living member and a death year before the birth year', () => {
    expect(checkMemberConsistency({ deathYear: 2000, isLiving: true })?.field).toBe('isLiving');
    expect(checkMemberConsistency({ birthYear: 2000, deathYear: 1999 })?.field).toBe('deathYear');
  });

  it('flags a full date together with a year for the same event', () => {
    expect(checkMemberConsistency({ birthDate: '1950-01-01', birthYear: 1950 })?.field).toBe(
      'birthYear',
    );
    expect(checkMemberConsistency({ deathDate: '2000-01-01', deathYear: 2000 })?.field).toBe(
      'deathYear',
    );
  });

  it('compares years when one side is only a year', () => {
    expect(checkMemberConsistency({ birthYear: 2000, deathDate: '1999-12-31' })?.field).toBe(
      'deathDate',
    );
    expect(checkMemberConsistency({ birthDate: '2000-01-01', deathYear: 1999 })?.field).toBe(
      'deathYear',
    );
    for (const member of [
      { birthYear: 1950, deathYear: 1950 },
      { birthYear: 1950, deathDate: '1950-06-01' },
      { birthDate: '1950-06-01', deathYear: 1950 },
    ]) {
      expect(checkMemberConsistency({ ...member, isLiving: false })).toBeNull();
    }
  });
});

describe('createMemberSchema', () => {
  it('trims text and turns empty text into null', () => {
    const parsed = createMemberSchema.parse({
      firstName: '  Anna ',
      lastName: '   ',
      birthPlace: ' Zagreb ',
      notes: '',
    });
    expect(parsed).toEqual({
      firstName: 'Anna',
      lastName: null,
      birthPlace: 'Zagreb',
      notes: null,
    });
  });

  it('requires a first name and limits lengths', () => {
    expect(issuePaths(createMemberSchema.safeParse({}))).toContain('firstName');
    expect(issuePaths(createMemberSchema.safeParse({ firstName: '   ' }))).toContain('firstName');
    expect(issuePaths(createMemberSchema.safeParse({ firstName: 'x'.repeat(101) }))).toContain(
      'firstName',
    );
    expect(createMemberSchema.safeParse({ firstName: 'x'.repeat(100) }).success).toBe(true);
    expect(
      issuePaths(createMemberSchema.safeParse({ firstName: 'A', notes: 'n'.repeat(5001) })),
    ).toEqual(['notes']);
  });

  it('only accepts real calendar dates', () => {
    expect(createMemberSchema.safeParse({ firstName: 'A', birthDate: '2024-02-29' }).success).toBe(
      true,
    );
    for (const birthDate of [
      '2023-02-29',
      '1950-13-01',
      '1950-1-1',
      '12/03/1950',
      '1950-03-12T00:00:00Z',
    ]) {
      expect(issuePaths(createMemberSchema.safeParse({ firstName: 'A', birthDate }))).toEqual([
        'birthDate',
      ]);
    }
  });

  it('accepts a birth or death year and only four-digit whole numbers', () => {
    expect(createMemberSchema.parse({ firstName: 'A', birthYear: 1950, deathYear: null })).toEqual({
      firstName: 'A',
      birthYear: 1950,
      deathYear: null,
    });
    for (const birthYear of [999, 10000, 1950.5, '1950', Number.NaN]) {
      const result = createMemberSchema.safeParse({ firstName: 'A', birthYear });
      expect(issuePaths(result)).toEqual(['birthYear']);
      expect(result.error?.issues[0]?.message).toBe('Enter a year between 1000 and 9999');
    }
  });

  it('rejects unknown keys so that internal fields cannot be set', () => {
    for (const extra of [{ isFounder: true }, { isPlaceholder: true }, { familyId: id }, { id }]) {
      expect(createMemberSchema.safeParse({ firstName: 'A', ...extra }).success).toBe(false);
    }
  });

  it('rejects contradictory life events', () => {
    expect(
      issuePaths(
        createMemberSchema.safeParse({ firstName: 'A', isLiving: true, deathDate: '2000-01-01' }),
      ),
    ).toEqual(['isLiving']);
    expect(
      issuePaths(
        createMemberSchema.safeParse({
          firstName: 'A',
          birthDate: '2000-01-01',
          deathDate: '1990-01-01',
        }),
      ),
    ).toEqual(['deathDate']);
  });

  it('accepts a relation and lower-cases the member id', () => {
    const parsed = createMemberSchema.parse({
      firstName: 'A',
      relation: { type: 'child', toMemberId: id.toUpperCase() },
    });
    expect(parsed.relation).toEqual({ type: 'child', toMemberId: id });
  });
});

describe('addRelationSchema', () => {
  it.each([
    [{ type: 'child', toMemberId: id, otherParentId: otherId, parentalType: 'ADOPTIVE' }],
    [{ type: 'parent', toMemberId: id, partnerWithOtherParent: true }],
    [
      {
        type: 'spouse',
        toMemberId: id,
        partnerStatus: 'DIVORCED',
        startDate: '1990-01-01',
        endDate: null,
      },
    ],
    [{ type: 'sibling', toMemberId: id }],
  ])('accepts %j', (relation) => {
    expect(addRelationSchema.safeParse(relation).success).toBe(true);
  });

  it.each([
    ['an unknown type', { type: 'cousin', toMemberId: id }],
    ['a missing target', { type: 'child' }],
    ['a malformed target', { type: 'child', toMemberId: 'nope' }],
    ['options of another type', { type: 'sibling', toMemberId: id, partnerStatus: 'MARRIED' }],
    ['an unknown parental type', { type: 'child', toMemberId: id, parentalType: 'GODPARENT' }],
  ])('rejects %s', (_label, relation) => {
    expect(addRelationSchema.safeParse(relation).success).toBe(false);
  });
});

describe('updateMemberSchema', () => {
  it('accepts partial updates, including null to clear', () => {
    expect(updateMemberSchema.parse({ lastName: null, birthDate: null })).toEqual({
      lastName: null,
      birthDate: null,
    });
    expect(updateMemberSchema.parse({ firstName: ' Ana ' })).toEqual({ firstName: 'Ana' });
  });

  it('requires at least one field and rejects unknown ones', () => {
    expect(updateMemberSchema.safeParse({}).success).toBe(false);
    expect(updateMemberSchema.safeParse({ isFounder: false }).success).toBe(false);
    expect(
      updateMemberSchema.safeParse({ relation: { type: 'sibling', toMemberId: id } }).success,
    ).toBe(false);
    expect(updateMemberSchema.safeParse({ firstName: '' }).success).toBe(false);
  });
});

describe('createFamilySchema and updateFamilySchema', () => {
  it('needs a name and a founding member', () => {
    expect(
      createFamilySchema.parse({ name: ' Novak ', foundingMember: { firstName: 'A' } }),
    ).toEqual({
      name: 'Novak',
      foundingMember: { firstName: 'A' },
    });
    expect(
      issuePaths(createFamilySchema.safeParse({ foundingMember: { firstName: 'A' } })),
    ).toEqual(['name']);
    expect(issuePaths(createFamilySchema.safeParse({ name: 'X' }))).toEqual(['foundingMember']);
  });

  it('validates the founding member like any other member', () => {
    expect(
      issuePaths(createFamilySchema.safeParse({ name: 'X', foundingMember: { firstName: '' } })),
    ).toEqual(['foundingMember.firstName']);
  });

  it('allows renaming and clearing the description but not an empty update', () => {
    expect(updateFamilySchema.parse({ description: '' })).toEqual({ description: null });
    expect(updateFamilySchema.safeParse({}).success).toBe(false);
    expect(updateFamilySchema.safeParse({ name: '  ' }).success).toBe(false);
  });
});

describe('relationship schemas', () => {
  it('accepts parent links and partnerships', () => {
    expect(
      createRelationshipSchema.safeParse({ type: 'PARENT_CHILD', parentId: id, childId: otherId })
        .success,
    ).toBe(true);
    expect(
      createRelationshipSchema.safeParse({
        type: 'PARTNERSHIP',
        memberAId: id,
        memberBId: otherId,
        partnerStatus: 'SEPARATED',
        startDate: '1980-01-01',
      }).success,
    ).toBe(true);
  });

  it('rejects mixed-up fields and unknown types', () => {
    for (const body of [
      { type: 'PARENT_CHILD', parentId: id },
      { type: 'PARENT_CHILD', parentId: id, childId: otherId, partnerStatus: 'MARRIED' },
      { type: 'PARTNERSHIP', memberAId: id, memberBId: otherId, parentalType: 'BIOLOGICAL' },
      { type: 'SIBLING', memberAId: id, memberBId: otherId },
    ]) {
      expect(createRelationshipSchema.safeParse(body).success).toBe(false);
    }
  });

  it('only allows detail changes on update', () => {
    expect(
      updateRelationshipSchema.safeParse({ partnerStatus: 'DIVORCED', endDate: null }).success,
    ).toBe(true);
    expect(updateRelationshipSchema.safeParse({}).success).toBe(false);
    expect(updateRelationshipSchema.safeParse({ fromId: id }).success).toBe(false);
    expect(updateRelationshipSchema.safeParse({ partnerStatus: null }).success).toBe(false);
  });
});

describe('query schemas', () => {
  it('reads generations from commas or repeated parameters', () => {
    expect(memberQuerySchema.parse({ generation: '1,2' }).generation).toEqual([1, 2]);
    expect(memberQuerySchema.parse({ generation: ['1', '3'] }).generation).toEqual([1, 3]);
    expect(memberQuerySchema.parse({ generation: ['1,2', '4'] }).generation).toEqual([1, 2, 4]);
    expect(memberQuerySchema.parse({}).generation).toBeUndefined();
  });

  it('rejects invalid generations, genders and living flags', () => {
    for (const query of [
      { generation: 'abc' },
      { generation: '0' },
      { generation: '1.5' },
      { gender: 'robot' },
      { living: 'maybe' },
    ]) {
      expect(memberQuerySchema.safeParse(query).success).toBe(false);
    }
  });

  it('converts the living flag and trims the search text', () => {
    expect(memberQuerySchema.parse({ living: 'false', q: '  novak ' })).toEqual({
      living: false,
      q: 'novak',
    });
  });

  it('defaults the export format to json and knows about pdf', () => {
    expect(exportQuerySchema.parse({}).format).toBe('json');
    expect(exportQuerySchema.parse({ format: 'pdf' }).format).toBe('pdf');
    expect(exportQuerySchema.safeParse({ format: 'xml' }).success).toBe(false);
  });
});

describe('uuidSchema', () => {
  it('lower-cases valid ids and rejects everything else', () => {
    expect(uuidSchema.parse(id.toUpperCase())).toBe(id);
    expect(uuidSchema.safeParse('not-a-uuid').success).toBe(false);
    expect(uuidSchema.safeParse('').success).toBe(false);
  });
});
