import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { CreateRelationshipInput } from '@familytree/shared';
import { apiErrorSchema, relationshipSchema } from '../src/openapi/responseSchemas';
import {
  addMember,
  api,
  createFamily,
  founderOf,
  getFamily,
  parseWith,
  testContext,
} from './helpers';

/** A family with three unconnected members. */
async function setup() {
  const family = await createFamily({ foundingMember: { firstName: 'A' } });
  const a = founderOf(family);
  const b = (await addMember(family.id, { firstName: 'B' })).member;
  const c = (await addMember(family.id, { firstName: 'C' })).member;
  return { family, a, b, c };
}

const link = (familyId: string, body: CreateRelationshipInput | object) =>
  api().post(`/api/families/${familyId}/relationships`).send(body);

const parentLink = (parentId: string, childId: string, parentalType?: string) => ({
  type: 'PARENT_CHILD',
  parentId,
  childId,
  ...(parentalType ? { parentalType } : {}),
});

const partnerLink = (memberAId: string, memberBId: string, extra: object = {}) => ({
  type: 'PARTNERSHIP',
  memberAId,
  memberBId,
  ...extra,
});

const errorCode = (response: { body: unknown }) =>
  parseWith(apiErrorSchema, response.body).error.code;

describe('POST /api/families/:id/relationships', () => {
  describe('parent and child', () => {
    it('links two existing members and moves the child down a generation', async () => {
      const { family, a, b } = await setup();
      const response = await link(family.id, parentLink(a.id, b.id)).expect(201);
      expect(parseWith(relationshipSchema, response.body)).toMatchObject({
        type: 'PARENT_CHILD',
        fromId: a.id,
        toId: b.id,
        parentalType: 'BIOLOGICAL',
        partnerStatus: null,
        startDate: null,
      });

      const detail = await getFamily(family.id);
      expect(detail.members.find((m) => m.id === b.id)?.generation).toBe(2);
      expect(detail.relationships).toHaveLength(1);
    });

    it('rejects duplicates, self links and cycles', async () => {
      const { family, a, b, c } = await setup();
      await link(family.id, parentLink(a.id, b.id)).expect(201);
      await link(family.id, parentLink(b.id, c.id)).expect(201);

      expect(errorCode(await link(family.id, parentLink(a.id, b.id)).expect(409))).toBe('CONFLICT');
      expect(errorCode(await link(family.id, parentLink(b.id, a.id)).expect(409))).toBe('CONFLICT');
      expect(errorCode(await link(family.id, parentLink(c.id, a.id)).expect(409))).toBe('CONFLICT');
      expect(errorCode(await link(family.id, parentLink(a.id, a.id)).expect(400))).toBe(
        'BAD_REQUEST',
      );
      expect((await getFamily(family.id)).relationships).toHaveLength(2);
    });

    it('allows two biological parents but not a third; other parent types are not limited', async () => {
      const family = await createFamily({ foundingMember: { firstName: 'Child' } });
      const child = founderOf(family);
      const parents = [];
      for (const firstName of ['P1', 'P2', 'P3', 'P4']) {
        parents.push((await addMember(family.id, { firstName })).member);
      }

      await link(family.id, parentLink(parents[0]!.id, child.id)).expect(201);
      await link(family.id, parentLink(parents[1]!.id, child.id)).expect(201);
      await link(family.id, parentLink(parents[2]!.id, child.id)).expect(409);
      await link(family.id, parentLink(parents[2]!.id, child.id, 'ADOPTIVE')).expect(201);
      await link(family.id, parentLink(parents[3]!.id, child.id, 'FOSTER')).expect(201);
    });

    it('refuses to make a partner the parent of their partner', async () => {
      const { family, a, b } = await setup();
      await link(family.id, partnerLink(a.id, b.id)).expect(201);
      expect(errorCode(await link(family.id, parentLink(a.id, b.id)).expect(409))).toBe('CONFLICT');
    });
  });

  describe('partnerships', () => {
    it('stores the pair in a fixed order whichever way round it was sent', async () => {
      const { family, a, b } = await setup();
      const response = await link(
        family.id,
        partnerLink(a.id > b.id ? a.id : b.id, a.id > b.id ? b.id : a.id, {
          partnerStatus: 'DIVORCED',
          startDate: '1990-05-01',
          endDate: '1999-01-01',
        }),
      ).expect(201);
      const relationship = parseWith(relationshipSchema, response.body);
      expect(relationship.fromId < relationship.toId).toBe(true);
      expect(relationship).toMatchObject({
        type: 'PARTNERSHIP',
        partnerStatus: 'DIVORCED',
        startDate: '1990-05-01',
        endDate: '1999-01-01',
        parentalType: null,
      });
    });

    it('defaults to married and rejects the same pair in either order', async () => {
      const { family, a, b } = await setup();
      const created = await link(family.id, partnerLink(a.id, b.id)).expect(201);
      expect(created.body.partnerStatus).toBe('MARRIED');
      await link(family.id, partnerLink(a.id, b.id)).expect(409);
      await link(family.id, partnerLink(b.id, a.id)).expect(409);
    });

    it('rejects self partnerships, partnering a parent with their child and bad dates', async () => {
      const { family, a, b } = await setup();
      await link(family.id, partnerLink(a.id, a.id)).expect(400);
      await link(family.id, parentLink(a.id, b.id)).expect(201);
      await link(family.id, partnerLink(a.id, b.id)).expect(409);
      await link(family.id, partnerLink(b.id, a.id)).expect(409);

      const { family: other, a: x, b: y } = await setup();
      await link(
        other.id,
        partnerLink(x.id, y.id, { startDate: '2000-01-01', endDate: '1990-01-01' }),
      ).expect(400);
    });
  });

  it('validates the request and keeps families apart', async () => {
    const { family, a, b } = await setup();
    const { family: other, a: stranger } = await setup();

    for (const body of [
      {},
      { type: 'SIBLING', memberAId: a.id, memberBId: b.id },
      { type: 'PARENT_CHILD', parentId: a.id },
      { type: 'PARENT_CHILD', parentId: 'nope', childId: b.id },
      { type: 'PARTNERSHIP', memberAId: a.id, memberBId: b.id, parentalType: 'BIOLOGICAL' },
      { type: 'PARENT_CHILD', parentId: a.id, childId: b.id, partnerStatus: 'MARRIED' },
      { ...parentLink(a.id, b.id), familyId: other.id },
    ]) {
      expect(errorCode(await link(family.id, body).expect(400))).toBe('VALIDATION_ERROR');
    }

    await link(family.id, parentLink(a.id, stranger.id)).expect(404);
    await link(family.id, partnerLink(stranger.id, b.id)).expect(404);
    await link(family.id, parentLink(a.id, randomUUID())).expect(404);
    await link(randomUUID(), parentLink(a.id, b.id)).expect(404);
    expect((await getFamily(family.id)).relationships).toEqual([]);
    expect((await getFamily(other.id)).relationships).toEqual([]);
  });
});

describe('PUT /api/families/:id/relationships/:relationshipId', () => {
  const update = (familyId: string, relationshipId: string, body: object) =>
    api().put(`/api/families/${familyId}/relationships/${relationshipId}`).send(body);

  it('changes the details of a partnership', async () => {
    const { family, a, b } = await setup();
    const created = (await link(family.id, partnerLink(a.id, b.id)).expect(201)).body;

    const response = await update(family.id, created.id, {
      partnerStatus: 'SEPARATED',
      startDate: '1980-01-01',
      endDate: '1985-06-30',
    }).expect(200);
    expect(parseWith(relationshipSchema, response.body)).toMatchObject({
      partnerStatus: 'SEPARATED',
      startDate: '1980-01-01',
      endDate: '1985-06-30',
      fromId: created.fromId,
      toId: created.toId,
    });

    const cleared = await update(family.id, created.id, { endDate: null }).expect(200);
    expect(cleared.body).toMatchObject({ endDate: null, startDate: '1980-01-01' });
  });

  it('checks the dates against the stored ones', async () => {
    const { family, a, b } = await setup();
    const created = (
      await link(family.id, partnerLink(a.id, b.id, { startDate: '1980-01-01' })).expect(201)
    ).body;
    await update(family.id, created.id, { endDate: '1970-01-01' }).expect(400);
  });

  it('changes the parental type, still limiting biological parents to two', async () => {
    const family = await createFamily({ foundingMember: { firstName: 'Child' } });
    const child = founderOf(family);
    const ids: string[] = [];
    for (const firstName of ['P1', 'P2', 'P3']) {
      const parent = (await addMember(family.id, { firstName })).member;
      const created = await link(
        family.id,
        parentLink(parent.id, child.id, firstName === 'P3' ? 'ADOPTIVE' : undefined),
      ).expect(201);
      ids.push(created.body.id);
    }

    const changed = await update(family.id, ids[0]!, { parentalType: 'STEP' }).expect(200);
    expect(changed.body.parentalType).toBe('STEP');
    // P1 is no longer biological, so P3 may become the second one; a third is refused.
    await update(family.id, ids[2]!, { parentalType: 'BIOLOGICAL' }).expect(200);
    await update(family.id, ids[0]!, { parentalType: 'BIOLOGICAL' }).expect(409);
  });

  it('rejects details that do not belong to the relationship type', async () => {
    const { family, a, b, c } = await setup();
    const parent = (await link(family.id, parentLink(a.id, b.id)).expect(201)).body;
    const partners = (await link(family.id, partnerLink(b.id, c.id)).expect(201)).body;

    await update(family.id, parent.id, { partnerStatus: 'DIVORCED' }).expect(400);
    await update(family.id, parent.id, { startDate: '2000-01-01' }).expect(400);
    await update(family.id, partners.id, { parentalType: 'ADOPTIVE' }).expect(400);
    await update(family.id, partners.id, {}).expect(400);
    await update(family.id, partners.id, { fromId: a.id }).expect(400);
  });

  it('answers 404 for unknown relationships and relationships of other families', async () => {
    const { family, a, b } = await setup();
    const { family: other } = await setup();
    const created = (await link(family.id, partnerLink(a.id, b.id)).expect(201)).body;
    await update(family.id, randomUUID(), { partnerStatus: 'DIVORCED' }).expect(404);
    await update(other.id, created.id, { partnerStatus: 'DIVORCED' }).expect(404);
  });
});

describe('DELETE /api/families/:id/relationships/:relationshipId', () => {
  const remove = (familyId: string, relationshipId: string) =>
    api().delete(`/api/families/${familyId}/relationships/${relationshipId}`);

  it('removes the relationship but not the members', async () => {
    const { family, a, b } = await setup();
    const created = (await link(family.id, parentLink(a.id, b.id)).expect(201)).body;

    await remove(family.id, created.id).expect(204);
    const detail = await getFamily(family.id);
    expect(detail.relationships).toEqual([]);
    expect(detail.memberCount).toBe(3);
    expect(detail.members.find((m) => m.id === b.id)?.generation).toBe(1);
    await remove(family.id, created.id).expect(404);
  });

  it('cleans up a placeholder parent that no longer connects anyone', async () => {
    const family = await createFamily();
    const me = founderOf(family);
    await addMember(family.id, {
      firstName: 'Sis',
      relation: { type: 'sibling', toMemberId: me.id },
    });

    const before = await getFamily(family.id);
    const placeholder = before.members.find((m) => m.isPlaceholder)!;
    const links = before.relationships.filter(
      (relationship) => relationship.fromId === placeholder.id,
    );
    expect(links).toHaveLength(2);

    await remove(family.id, links[0]!.id).expect(204);
    expect((await getFamily(family.id)).members.some((m) => m.isPlaceholder)).toBe(true);
    await remove(family.id, links[1]!.id).expect(204);
    expect((await getFamily(family.id)).members.some((m) => m.isPlaceholder)).toBe(false);
  });

  it('does not touch relationships of other families', async () => {
    const { family, a, b } = await setup();
    const { family: other } = await setup();
    const created = (await link(family.id, partnerLink(a.id, b.id)).expect(201)).body;
    await remove(other.id, created.id).expect(404);
    expect((await getFamily(family.id)).relationships).toHaveLength(1);
  });
});

describe('database constraints', () => {
  it('refuse relationships the API would never create', async () => {
    const { family, a, b } = await setup();
    const { db } = testContext();
    const [low, high] = [a.id, b.id].sort() as [string, string];
    const base = { familyId: family.id, fromId: low, toId: high };

    const invalid = [
      { ...base, type: 'PARENT_CHILD', toId: low, parentalType: 'BIOLOGICAL' },
      { ...base, type: 'PARTNERSHIP', fromId: high, toId: low, partnerStatus: 'MARRIED' },
      { ...base, type: 'PARENT_CHILD', partnerStatus: 'MARRIED', parentalType: 'BIOLOGICAL' },
      { ...base, type: 'PARENT_CHILD' },
      { ...base, type: 'PARTNERSHIP' },
      { ...base, type: 'PARTNERSHIP', partnerStatus: 'MARRIED', parentalType: 'BIOLOGICAL' },
      {
        ...base,
        type: 'PARTNERSHIP',
        partnerStatus: 'MARRIED',
        startDate: new Date('2000-01-01'),
        endDate: new Date('1990-01-01'),
      },
    ] as const;
    for (const data of invalid) {
      await expect(db.relationship.create({ data })).rejects.toThrow();
    }
    expect(await db.relationship.count()).toBe(0);

    await db.relationship.create({
      data: { ...base, type: 'PARTNERSHIP', partnerStatus: 'MARRIED' },
    });
    await expect(
      db.relationship.create({
        data: { ...base, type: 'PARTNERSHIP', partnerStatus: 'PARTNERED' },
      }),
    ).rejects.toThrow();
  });
});
