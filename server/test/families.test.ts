import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  apiErrorSchema,
  familyDetailSchema,
  familySummarySchema,
} from '../src/openapi/responseSchemas';
import {
  addMember,
  api,
  createFamily,
  founderOf,
  getFamily,
  parseWith,
  testContext,
} from './helpers';

describe('POST /api/families', () => {
  it('creates a family together with its founding member', async () => {
    const response = await api()
      .post('/api/families')
      .send({
        name: '  The Novaks ',
        description: 'From Zagreb',
        foundingMember: {
          firstName: 'Anton',
          lastName: 'Novak',
          gender: 'MALE',
          birthDate: '1950-03-12',
          birthPlace: 'Zagreb',
        },
      })
      .expect(201);

    const family = parseWith(familyDetailSchema, response.body);
    expect(response.headers.location).toBe(`/api/families/${family.id}`);
    expect(family).toMatchObject({
      name: 'The Novaks',
      description: 'From Zagreb',
      memberCount: 1,
      generationCount: 1,
      relationships: [],
    });
    expect(founderOf(family)).toMatchObject({
      firstName: 'Anton',
      lastName: 'Novak',
      isFounder: true,
      isLiving: true,
      isPlaceholder: false,
      generation: 1,
      birthDate: '1950-03-12',
      birthPlace: 'Zagreb',
    });
  });

  it('stores a deceased founding member as not living', async () => {
    const family = await createFamily({
      foundingMember: { firstName: 'Old', deathDate: '1999-01-01' },
    });
    expect(founderOf(family)).toMatchObject({ isLiving: false, deathDate: '1999-01-01' });
  });

  it('stores the years of a founding member when the full dates are unknown', async () => {
    const family = await createFamily({
      foundingMember: { firstName: 'Old', birthYear: 1901, deathYear: 1977 },
    });
    expect(founderOf(family)).toMatchObject({
      birthDate: null,
      birthYear: 1901,
      deathDate: null,
      deathYear: 1977,
      isLiving: false,
    });
  });

  it.each([
    ['a missing name', { foundingMember: { firstName: 'A' } }, 'name'],
    ['a blank name', { name: '   ', foundingMember: { firstName: 'A' } }, 'name'],
    ['a missing founding member', { name: 'X' }, 'foundingMember'],
    [
      'a blank first name',
      { name: 'X', foundingMember: { firstName: ' ' } },
      'foundingMember.firstName',
    ],
    [
      'an invalid date',
      { name: 'X', foundingMember: { firstName: 'A', birthDate: '1950-02-31' } },
      'foundingMember.birthDate',
    ],
    [
      'a death date before the birth date',
      {
        name: 'X',
        foundingMember: { firstName: 'A', birthDate: '1950-01-01', deathDate: '1940-01-01' },
      },
      'foundingMember.deathDate',
    ],
    [
      'a living member with a death date',
      { name: 'X', foundingMember: { firstName: 'A', deathDate: '1940-01-01', isLiving: true } },
      'foundingMember.isLiving',
    ],
    ['unknown fields', { name: 'X', foundingMember: { firstName: 'A' }, isAdmin: true }, ''],
  ])('rejects %s', async (_label, body, path) => {
    const response = await api().post('/api/families').send(body).expect(400);
    const error = parseWith(apiErrorSchema, response.body).error;
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.details?.map((detail) => detail.path)).toContain(path);
  });
});

describe('GET /api/families', () => {
  it('lists families newest first with their member counts', async () => {
    const older = await createFamily({ name: 'Older' });
    const newer = await createFamily({ name: 'Newer' });
    await addMember(older.id, { firstName: 'Second' });

    const response = await api().get('/api/families').expect(200);
    const families = (response.body as unknown[]).map((item) =>
      parseWith(familySummarySchema, item),
    );
    expect(families.map((family) => [family.name, family.memberCount])).toEqual([
      ['Newer', 1],
      ['Older', 2],
    ]);
    expect(families[0]!.id).toBe(newer.id);
  });

  it('returns an empty list when there are no families', async () => {
    const response = await api().get('/api/families').expect(200);
    expect(response.body).toEqual([]);
  });
});

describe('GET /api/families/:id', () => {
  it('returns members with generations and relationships', async () => {
    const family = await createFamily();
    const child = await addMember(family.id, {
      firstName: 'Ivan',
      relation: { type: 'child', toMemberId: founderOf(family).id },
    });

    const detail = await getFamily(family.id);
    expect(detail.generationCount).toBe(2);
    expect(detail.members.find((member) => member.id === child.member.id)?.generation).toBe(2);
    expect(detail.relationships).toHaveLength(1);
  });

  it('answers 404 for an unknown family and 400 for a malformed id', async () => {
    const missing = await api().get(`/api/families/${randomUUID()}`).expect(404);
    expect(parseWith(apiErrorSchema, missing.body).error.code).toBe('NOT_FOUND');

    const malformed = await api().get('/api/families/not-a-uuid').expect(400);
    expect(parseWith(apiErrorSchema, malformed.body).error.code).toBe('VALIDATION_ERROR');
  });
});

describe('PUT /api/families/:id', () => {
  it('renames a family and changes its description', async () => {
    const family = await createFamily();
    const response = await api()
      .put(`/api/families/${family.id}`)
      .send({ name: 'Renamed', description: '' })
      .expect(200);
    expect(parseWith(familySummarySchema, response.body)).toMatchObject({
      name: 'Renamed',
      description: null,
      memberCount: 1,
    });
  });

  it('rejects an empty update and unknown families', async () => {
    const family = await createFamily();
    await api().put(`/api/families/${family.id}`).send({}).expect(400);
    await api().put(`/api/families/${randomUUID()}`).send({ name: 'X' }).expect(404);
  });
});

describe('DELETE /api/families/:id', () => {
  it('deletes the family with all its members and relationships', async () => {
    const family = await createFamily();
    await addMember(family.id, {
      firstName: 'Ivan',
      relation: { type: 'child', toMemberId: founderOf(family).id },
    });

    await api().delete(`/api/families/${family.id}`).expect(204);
    await api().get(`/api/families/${family.id}`).expect(404);
    await api().delete(`/api/families/${family.id}`).expect(404);

    const { db } = testContext();
    expect(await db.member.count()).toBe(0);
    expect(await db.relationship.count()).toBe(0);
  });

  it('leaves other families alone', async () => {
    const keep = await createFamily({ name: 'Keep' });
    const drop = await createFamily({ name: 'Drop' });
    await api().delete(`/api/families/${drop.id}`).expect(204);
    expect((await getFamily(keep.id)).memberCount).toBe(1);
  });
});
