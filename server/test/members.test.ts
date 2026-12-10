import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { AddRelationInput, FamilyMember } from '@familytree/shared';
import {
  addMemberResultSchema,
  apiErrorSchema,
  familyMemberSchema,
  memberProfileSchema,
  memberSchema,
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

const names = (members: { firstName: string }[]) =>
  members.map((member) => member.firstName).sort();

describe('POST /api/families/:id/members', () => {
  describe('without a relation', () => {
    it('adds a member with defaults applied', async () => {
      const family = await createFamily();
      const result = parseWith(
        addMemberResultSchema,
        await addMember(family.id, { firstName: '  Eva  ', lastName: '' }),
      );
      expect(result.member).toMatchObject({
        firstName: 'Eva',
        lastName: null,
        gender: 'UNKNOWN',
        isLiving: true,
        isFounder: false,
        isPlaceholder: false,
      });
      expect(result.relationships).toEqual([]);
      expect(result.placeholderMembers).toEqual([]);
    });

    it('stores a birth year and a death year when only the years are known', async () => {
      const family = await createFamily();
      const result = parseWith(
        addMemberResultSchema,
        await addMember(family.id, { firstName: 'Eva', birthYear: 1923, deathYear: 1999 }),
      );
      expect(result.member).toMatchObject({
        birthDate: null,
        birthYear: 1923,
        deathDate: null,
        deathYear: 1999,
        isLiving: false,
      });
      const stored = (await getFamily(family.id)).members.find(
        (member) => member.id === result.member.id,
      );
      expect(stored).toMatchObject({ birthYear: 1923, deathYear: 1999, isLiving: false });
    });

    it('rejects a date together with a year, years that are not four digits and a death year before the birth year', async () => {
      const family = await createFamily();
      for (const body of [
        { firstName: 'A', birthDate: '1950-03-12', birthYear: 1950 },
        { firstName: 'A', deathDate: '1950-03-12', deathYear: 1950 },
        { firstName: 'A', birthYear: 999 },
        { firstName: 'A', birthYear: 10000 },
        { firstName: 'A', birthYear: 1950.5 },
        { firstName: 'A', birthYear: '1950' },
        { firstName: 'A', birthYear: 1990, deathYear: 1980 },
        { firstName: 'A', isLiving: true, deathYear: 1980 },
      ]) {
        await api().post(`/api/families/${family.id}/members`).send(body).expect(400);
      }
    });

    it('answers 404 for an unknown family and 400 for invalid data', async () => {
      await api()
        .post(`/api/families/${randomUUID()}/members`)
        .send({ firstName: 'A' })
        .expect(404);
      const family = await createFamily();
      for (const body of [
        {},
        { firstName: '' },
        { firstName: 'A', gender: 'ROBOT' },
        { firstName: 'A', isFounder: true },
        { firstName: 'A', familyId: randomUUID() },
        { firstName: 'A', relation: { type: 'cousin', toMemberId: randomUUID() } },
        { firstName: 'A', relation: { type: 'child' } },
      ]) {
        const response = await api()
          .post(`/api/families/${family.id}/members`)
          .send(body)
          .expect(400);
        expect(parseWith(apiErrorSchema, response.body).error.code).toBe('VALIDATION_ERROR');
      }
    });
  });

  describe('as a child', () => {
    it('links the child to one parent', async () => {
      const family = await createFamily();
      const dad = founderOf(family);
      const result = parseWith(
        addMemberResultSchema,
        await addMember(family.id, {
          firstName: 'Ivan',
          relation: { type: 'child', toMemberId: dad.id },
        }),
      );
      expect(result.relationships).toMatchObject([
        {
          type: 'PARENT_CHILD',
          fromId: dad.id,
          toId: result.member.id,
          parentalType: 'BIOLOGICAL',
        },
      ]);
    });

    it('links the child to both parents', async () => {
      const family = await createFamily();
      const dad = founderOf(family);
      const mum = (
        await addMember(family.id, {
          firstName: 'Marija',
          relation: { type: 'spouse', toMemberId: dad.id },
        })
      ).member;
      const child = await addMember(family.id, {
        firstName: 'Ivan',
        relation: {
          type: 'child',
          toMemberId: dad.id,
          otherParentId: mum.id,
          parentalType: 'ADOPTIVE',
        },
      });
      expect(child.relationships.map((link) => [link.fromId, link.parentalType]).sort()).toEqual(
        [
          [dad.id, 'ADOPTIVE'],
          [mum.id, 'ADOPTIVE'],
        ].sort(),
      );

      const detail = await getFamily(family.id);
      const generations = Object.fromEntries(
        detail.members.map((m) => [m.firstName, m.generation]),
      );
      expect(generations).toEqual({ Anton: 1, Marija: 1, Ivan: 2 });
    });

    it('rejects an unknown parent, the same parent twice and parents from another family', async () => {
      const family = await createFamily();
      const other = await createFamily({ name: 'Other' });
      const dad = founderOf(family);
      const body = (relation: AddRelationInput) => ({ firstName: 'Kid', relation });

      await addMember(family.id, body({ type: 'child', toMemberId: randomUUID() }), 404);
      await addMember(
        family.id,
        body({ type: 'child', toMemberId: dad.id, otherParentId: dad.id }),
        400,
      );
      await addMember(family.id, body({ type: 'child', toMemberId: founderOf(other).id }), 404);
      await addMember(
        family.id,
        body({ type: 'child', toMemberId: dad.id, otherParentId: founderOf(other).id }),
        404,
      );
      expect((await getFamily(family.id)).memberCount).toBe(1);
    });
  });

  describe('as a parent', () => {
    it('makes the new member a parent and moves the child down a generation', async () => {
      const family = await createFamily();
      const child = founderOf(family);
      const parent = await addMember(family.id, {
        firstName: 'Father',
        relation: { type: 'parent', toMemberId: child.id },
      });
      expect(parent.relationships).toMatchObject([
        { type: 'PARENT_CHILD', fromId: parent.member.id, toId: child.id },
      ]);

      const detail = await getFamily(family.id);
      expect(detail.members.find((m) => m.id === child.id)?.generation).toBe(2);
      expect(detail.members.find((m) => m.id === parent.member.id)?.generation).toBe(1);
    });

    it('can record the two parents as partners', async () => {
      const family = await createFamily();
      const child = founderOf(family);
      const father = await addMember(family.id, {
        firstName: 'Father',
        relation: { type: 'parent', toMemberId: child.id },
      });
      const mother = await addMember(family.id, {
        firstName: 'Mother',
        relation: { type: 'parent', toMemberId: child.id, partnerWithOtherParent: true },
      });

      expect(mother.relationships).toHaveLength(2);
      const partnership = mother.relationships.find((link) => link.type === 'PARTNERSHIP')!;
      expect(partnership.partnerStatus).toBe('PARTNERED');
      expect([partnership.fromId, partnership.toId].sort()).toEqual(
        [father.member.id, mother.member.id].sort(),
      );
    });

    it('allows two biological parents but not a third, and rolls the new member back', async () => {
      const family = await createFamily();
      const child = founderOf(family);
      for (const firstName of ['Father', 'Mother']) {
        await addMember(family.id, {
          firstName,
          relation: { type: 'parent', toMemberId: child.id },
        });
      }
      const response = await api()
        .post(`/api/families/${family.id}/members`)
        .send({ firstName: 'Third', relation: { type: 'parent', toMemberId: child.id } })
        .expect(409);
      expect(parseWith(apiErrorSchema, response.body).error.code).toBe('CONFLICT');
      expect((await getFamily(family.id)).memberCount).toBe(3);

      await addMember(family.id, {
        firstName: 'Adoptive',
        relation: { type: 'parent', toMemberId: child.id, parentalType: 'ADOPTIVE' },
      });
      expect((await getFamily(family.id)).memberCount).toBe(4);
    });
  });

  describe('as a spouse', () => {
    it('creates a marriage with the pair stored in a fixed order', async () => {
      const family = await createFamily();
      const partner = founderOf(family);
      const result = await addMember(family.id, {
        firstName: 'Marija',
        relation: { type: 'spouse', toMemberId: partner.id, startDate: '1975-06-20' },
      });
      const [link] = result.relationships;
      expect(link).toMatchObject({
        type: 'PARTNERSHIP',
        partnerStatus: 'MARRIED',
        startDate: '1975-06-20',
        endDate: null,
        parentalType: null,
      });
      expect(link!.fromId < link!.toId).toBe(true);
      expect([link!.fromId, link!.toId].sort()).toEqual([partner.id, result.member.id].sort());
    });

    it('records the status and keeps the spouse in the same generation', async () => {
      const family = await createFamily();
      const first = await addMember(family.id, {
        firstName: 'Ex',
        relation: {
          type: 'spouse',
          toMemberId: founderOf(family).id,
          partnerStatus: 'DIVORCED',
          startDate: '1970-01-01',
          endDate: '1974-01-01',
        },
      });
      expect(first.relationships[0]).toMatchObject({
        partnerStatus: 'DIVORCED',
        endDate: '1974-01-01',
      });
      const detail = await getFamily(family.id);
      expect(new Set(detail.members.map((m) => m.generation))).toEqual(new Set([1]));
    });

    it('rejects an end date before the start date', async () => {
      const family = await createFamily();
      await addMember(
        family.id,
        {
          firstName: 'X',
          relation: {
            type: 'spouse',
            toMemberId: founderOf(family).id,
            startDate: '1990-01-01',
            endDate: '1980-01-01',
          },
        },
        400,
      );
    });
  });

  describe('as a sibling', () => {
    it('shares the parents of the existing member', async () => {
      const family = await createFamily();
      const dad = founderOf(family);
      const mum = (
        await addMember(family.id, {
          firstName: 'Mum',
          relation: { type: 'spouse', toMemberId: dad.id },
        })
      ).member;
      const me = (
        await addMember(family.id, {
          firstName: 'Me',
          relation: { type: 'child', toMemberId: dad.id, otherParentId: mum.id },
        })
      ).member;

      const sibling = await addMember(family.id, {
        firstName: 'Sis',
        relation: { type: 'sibling', toMemberId: me.id },
      });
      expect(sibling.placeholderMembers).toEqual([]);
      expect(sibling.relationships.map((link) => link.fromId).sort()).toEqual(
        [dad.id, mum.id].sort(),
      );
      expect(sibling.relationships.every((link) => link.toId === sibling.member.id)).toBe(true);
    });

    it('creates one placeholder parent when there are no parents, and reuses it', async () => {
      const family = await createFamily();
      const me = founderOf(family);

      const first = parseWith(
        addMemberResultSchema,
        await addMember(family.id, {
          firstName: 'Sis',
          relation: { type: 'sibling', toMemberId: me.id },
        }),
      );
      expect(first.placeholderMembers).toHaveLength(1);
      expect(first.placeholderMembers[0]).toMatchObject({
        firstName: 'Unknown',
        isPlaceholder: true,
        gender: 'UNKNOWN',
      });
      expect(first.relationships.map((link) => link.toId).sort()).toEqual(
        [me.id, first.member.id].sort(),
      );

      const second = await addMember(family.id, {
        firstName: 'Bro',
        relation: { type: 'sibling', toMemberId: me.id },
      });
      expect(second.placeholderMembers).toEqual([]);
      expect(second.relationships).toMatchObject([
        { fromId: first.placeholderMembers[0]!.id, toId: second.member.id },
      ]);

      const detail = await getFamily(family.id);
      expect(detail.memberCount).toBe(4);
      expect(new Map(detail.members.map((m) => [m.firstName, m.generation]))).toEqual(
        new Map([
          ['Unknown', 1],
          ['Anton', 2],
          ['Sis', 2],
          ['Bro', 2],
        ]),
      );
    });

    it('does not copy step parents', async () => {
      const family = await createFamily();
      const child = founderOf(family);
      await addMember(family.id, {
        firstName: 'Step',
        relation: { type: 'parent', toMemberId: child.id, parentalType: 'STEP' },
      });
      const sibling = await addMember(family.id, {
        firstName: 'Sib',
        relation: { type: 'sibling', toMemberId: child.id },
      });
      expect(sibling.placeholderMembers).toHaveLength(1);
      expect(sibling.relationships).toHaveLength(2);
    });
  });
});

describe('placeholders', () => {
  it('turn into regular members when edited', async () => {
    const family = await createFamily();
    const result = await addMember(family.id, {
      firstName: 'Sis',
      relation: { type: 'sibling', toMemberId: founderOf(family).id },
    });
    const placeholder = result.placeholderMembers[0]!;

    const response = await api()
      .put(`/api/families/${family.id}/members/${placeholder.id}`)
      .send({ firstName: 'Josip', gender: 'MALE' })
      .expect(200);
    expect(parseWith(memberSchema, response.body)).toMatchObject({
      firstName: 'Josip',
      isPlaceholder: false,
    });
  });
});

describe('GET /api/families/:id/members (search)', () => {
  async function seed() {
    const family = await createFamily({
      foundingMember: {
        firstName: 'José',
        lastName: 'García',
        gender: 'MALE',
        birthDate: '1920-05-01',
        birthPlace: 'Sevilla',
        deathDate: '1990-01-01',
      },
    });
    const jose = founderOf(family);
    const ana = (
      await addMember(family.id, {
        firstName: 'Ana',
        lastName: 'García',
        maidenName: 'Horvat',
        gender: 'FEMALE',
        birthDate: '1950-03-12',
        notes: 'Moved to Zagreb',
        relation: { type: 'child', toMemberId: jose.id },
      })
    ).member;
    await addMember(family.id, {
      firstName: 'Lena',
      lastName: 'Novak',
      gender: 'FEMALE',
      relation: { type: 'child', toMemberId: ana.id },
    });
    return family;
  }

  const search = async (
    familyId: string,
    query: Record<string, string>,
  ): Promise<FamilyMember[]> => {
    const response = await api().get(`/api/families/${familyId}/members`).query(query).expect(200);
    return (response.body as unknown[]).map((item) => parseWith(familyMemberSchema, item));
  };

  it('returns everyone by generation when no filter is given', async () => {
    const family = await seed();
    const members = await search(family.id, {});
    expect(members.map((m) => [m.firstName, m.generation])).toEqual([
      ['José', 1],
      ['Ana', 2],
      ['Lena', 3],
    ]);
  });

  it('matches names ignoring case and accents, then places, notes and years', async () => {
    const family = await seed();
    expect(names(await search(family.id, { q: 'JOSE garcia' }))).toEqual(['José']);
    expect(names(await search(family.id, { q: 'horvat' }))).toEqual(['Ana']);
    expect(names(await search(family.id, { q: 'sevilla' }))).toEqual(['José']);
    expect(names(await search(family.id, { q: 'zagreb' }))).toEqual(['Ana']);
    expect(names(await search(family.id, { q: '1950' }))).toEqual(['Ana']);
    expect(names(await search(family.id, { q: 'garcia' }))).toEqual(['Ana', 'José']);
  });

  it('finds members by a year that is all that is known about them', async () => {
    const family = await createFamily({
      foundingMember: { firstName: 'Old', birthYear: 1871, deathYear: 1944 },
    });
    await addMember(family.id, { firstName: 'Young', birthYear: 1990 });
    expect(names(await search(family.id, { q: '1871' }))).toEqual(['Old']);
    expect(names(await search(family.id, { q: '1944' }))).toEqual(['Old']);
    expect(names(await search(family.id, { q: '1990' }))).toEqual(['Young']);
  });

  it('filters by generation (repeated or comma separated), gender and living status', async () => {
    const family = await seed();
    expect(names(await search(family.id, { generation: '2,3' }))).toEqual(['Ana', 'Lena']);
    const repeated = await api()
      .get(`/api/families/${family.id}/members?generation=1&generation=3`)
      .expect(200);
    expect(names(repeated.body as { firstName: string }[])).toEqual(['José', 'Lena']);
    expect(names(await search(family.id, { gender: 'FEMALE' }))).toEqual(['Ana', 'Lena']);
    expect(names(await search(family.id, { living: 'false' }))).toEqual(['José']);
    expect(
      names(await search(family.id, { q: 'garcia', gender: 'FEMALE', living: 'true' })),
    ).toEqual(['Ana']);
  });

  it('rejects invalid filters and unknown families', async () => {
    const family = await seed();
    await api().get(`/api/families/${family.id}/members`).query({ generation: 'abc' }).expect(400);
    await api().get(`/api/families/${family.id}/members`).query({ gender: 'robot' }).expect(400);
    await api().get(`/api/families/${randomUUID()}/members`).expect(404);
  });
});

describe('GET /api/families/:id/members/:memberId (profile)', () => {
  it('groups the direct and extended family', async () => {
    const family = await createFamily({ foundingMember: { firstName: 'Grandpa' } });
    const grandpa = founderOf(family);
    const childOf = (firstName: string, parent: string, otherParentId?: string) =>
      addMember(family.id, {
        firstName,
        relation: {
          type: 'child',
          toMemberId: parent,
          ...(otherParentId ? { otherParentId } : {}),
        },
      }).then((result) => result.member);

    const dad = await childOf('Dad', grandpa.id);
    const aunt = await childOf('Aunt', grandpa.id);
    const mum = (
      await addMember(family.id, {
        firstName: 'Mum',
        relation: { type: 'spouse', toMemberId: dad.id },
      })
    ).member;
    const me = await childOf('Me', dad.id, mum.id);
    await addMember(family.id, {
      firstName: 'Sis',
      relation: { type: 'sibling', toMemberId: me.id },
    });
    await childOf('Cousin', aunt.id);
    const kid = await childOf('Kid', me.id);
    await childOf('Grandkid', kid.id);

    const response = await api().get(`/api/families/${family.id}/members/${me.id}`).expect(200);
    const profile = parseWith(memberProfileSchema, response.body);

    expect(profile.member).toMatchObject({ firstName: 'Me', generation: 3 });
    expect(names(profile.relatives.parents.map((link) => link.member))).toEqual(['Dad', 'Mum']);
    expect(
      profile.relatives.parents.every((link) => link.relationship.type === 'PARENT_CHILD'),
    ).toBe(true);
    expect(names(profile.relatives.children.map((link) => link.member))).toEqual(['Kid']);
    expect(profile.relatives.siblings.map((s) => [s.member.firstName, s.half])).toEqual([
      ['Sis', false],
    ]);
    expect(names(profile.relatives.grandparents)).toEqual(['Grandpa']);
    expect(names(profile.relatives.grandchildren)).toEqual(['Grandkid']);
    expect(names(profile.relatives.auntsUncles)).toEqual(['Aunt']);
    expect(names(profile.relatives.cousins)).toEqual(['Cousin']);
    expect(profile.relatives.partners).toEqual([]);

    const dadProfile = parseWith(
      memberProfileSchema,
      (await api().get(`/api/families/${family.id}/members/${dad.id}`).expect(200)).body,
    );
    expect(dadProfile.relatives.partners.map((link) => link.member.firstName)).toEqual(['Mum']);
    expect(dadProfile.relatives.partners[0]!.relationship.type).toBe('PARTNERSHIP');
    expect(names(dadProfile.relatives.niecesNephews)).toEqual(['Cousin']);
  });

  it('marks half siblings', async () => {
    const family = await createFamily();
    const dad = founderOf(family);
    const first = (
      await addMember(family.id, {
        firstName: 'A',
        relation: { type: 'child', toMemberId: dad.id },
      })
    ).member;
    const stepMum = (
      await addMember(family.id, {
        firstName: 'Second wife',
        relation: { type: 'spouse', toMemberId: dad.id },
      })
    ).member;
    await addMember(family.id, {
      firstName: 'B',
      relation: { type: 'child', toMemberId: dad.id, otherParentId: stepMum.id },
    });

    const profile = parseWith(
      memberProfileSchema,
      (await api().get(`/api/families/${family.id}/members/${first.id}`).expect(200)).body,
    );
    expect(profile.relatives.siblings.map((s) => [s.member.firstName, s.half])).toEqual([
      ['B', true],
    ]);
  });

  it('answers 404 for members of other families', async () => {
    const family = await createFamily();
    const other = await createFamily({ name: 'Other' });
    await api()
      .get(`/api/families/${family.id}/members/${founderOf(other).id}`)
      .expect(404);
    await api().get(`/api/families/${family.id}/members/${randomUUID()}`).expect(404);
  });
});

describe('PUT /api/families/:id/members/:memberId', () => {
  const update = (familyId: string, memberId: string, body: object) =>
    api().put(`/api/families/${familyId}/members/${memberId}`).send(body);

  it('changes only the fields that were sent', async () => {
    const family = await createFamily({
      foundingMember: { firstName: 'Anton', lastName: 'Novak', birthPlace: 'Zagreb' },
    });
    const response = await update(family.id, founderOf(family).id, {
      lastName: 'Horvat',
      birthDate: '1950-03-12',
    }).expect(200);
    expect(parseWith(memberSchema, response.body)).toMatchObject({
      firstName: 'Anton',
      lastName: 'Horvat',
      birthPlace: 'Zagreb',
      birthDate: '1950-03-12',
    });
  });

  it('clears fields with null or an empty string', async () => {
    const family = await createFamily({
      foundingMember: { firstName: 'Anton', lastName: 'Novak', birthPlace: 'Zagreb' },
    });
    const response = await update(family.id, founderOf(family).id, {
      lastName: null,
      birthPlace: '',
    }).expect(200);
    expect(response.body).toMatchObject({ lastName: null, birthPlace: null });
  });

  it('marks a member deceased when a death date is added', async () => {
    const family = await createFamily();
    const response = await update(family.id, founderOf(family).id, {
      deathDate: '2001-02-03',
    }).expect(200);
    expect(response.body).toMatchObject({ isLiving: false, deathDate: '2001-02-03' });
  });

  it('rejects contradictory life events', async () => {
    const family = await createFamily({
      foundingMember: { firstName: 'Old', birthDate: '1900-01-01', deathDate: '1980-01-01' },
    });
    const id = founderOf(family).id;
    await update(family.id, id, { isLiving: true }).expect(400);
    await update(family.id, id, { birthDate: '1990-01-01' }).expect(400);
    await update(family.id, id, { deathDate: '1890-01-01' }).expect(400);
    // Clearing the death date and marking the member living in one request is fine.
    await update(family.id, id, { deathDate: null, isLiving: true }).expect(200);
  });

  it('saves a birth year and a death year and marks the member deceased', async () => {
    const family = await createFamily();
    const id = founderOf(family).id;
    const response = await update(family.id, id, { birthYear: 1950, deathYear: 2020 }).expect(200);
    expect(parseWith(memberSchema, response.body)).toMatchObject({
      birthDate: null,
      birthYear: 1950,
      deathDate: null,
      deathYear: 2020,
      isLiving: false,
    });
    expect(founderOf(await getFamily(family.id))).toMatchObject({
      birthYear: 1950,
      deathYear: 2020,
      isLiving: false,
    });
  });

  it('lets a year replace a full date and a full date replace a year', async () => {
    const family = await createFamily({
      foundingMember: { firstName: 'A', birthDate: '1950-03-12' },
    });
    const id = founderOf(family).id;
    const asYear = await update(family.id, id, { birthYear: 1951 }).expect(200);
    expect(asYear.body).toMatchObject({ birthDate: null, birthYear: 1951 });
    const asDate = await update(family.id, id, { birthDate: '1952-02-02' }).expect(200);
    expect(asDate.body).toMatchObject({ birthDate: '1952-02-02', birthYear: null });
    const cleared = await update(family.id, id, { birthDate: null, birthYear: null }).expect(200);
    expect(cleared.body).toMatchObject({ birthDate: null, birthYear: null });
  });

  it('rejects a date and a year for the same event in one request', async () => {
    const family = await createFamily();
    const id = founderOf(family).id;
    await update(family.id, id, { birthDate: '1950-03-12', birthYear: 1950 }).expect(400);
    await update(family.id, id, { deathDate: '2000-03-12', deathYear: 2000 }).expect(400);
  });

  it('rejects contradictory years, also when one side is a full date', async () => {
    const family = await createFamily({
      foundingMember: { firstName: 'Old', birthYear: 1900, deathYear: 1980 },
    });
    const id = founderOf(family).id;
    await update(family.id, id, { isLiving: true }).expect(400);
    await update(family.id, id, { birthYear: 1990 }).expect(400);
    await update(family.id, id, { deathYear: 1890 }).expect(400);
    await update(family.id, id, { deathDate: '1890-05-05' }).expect(400);
    await update(family.id, id, { birthDate: '1990-01-01' }).expect(400);
    // The same year is fine, whatever the precision, and so is clearing the death.
    await update(family.id, id, { deathDate: '1900-06-01' }).expect(200);
    await update(family.id, id, { deathDate: null, deathYear: null, isLiving: true }).expect(200);
  });

  it('rejects empty updates and fields that must not be changed', async () => {
    const family = await createFamily();
    const id = founderOf(family).id;
    await update(family.id, id, {}).expect(400);
    for (const body of [
      { isFounder: false },
      { isPlaceholder: true },
      { familyId: randomUUID() },
      { id: randomUUID() },
      { firstName: '' },
    ]) {
      await update(family.id, id, body).expect(400);
    }
    expect(founderOf(await getFamily(family.id)).isFounder).toBe(true);
  });

  it('answers 404 for unknown members and members of other families', async () => {
    const family = await createFamily();
    const other = await createFamily({ name: 'Other' });
    await update(family.id, randomUUID(), { firstName: 'X' }).expect(404);
    await update(family.id, founderOf(other).id, { firstName: 'Hijacked' }).expect(404);
    expect(founderOf(await getFamily(other.id)).firstName).toBe('Anton');
  });
});

describe('DELETE /api/families/:id/members/:memberId', () => {
  it('removes the member and their relationships but keeps everyone else', async () => {
    const family = await createFamily();
    const dad = founderOf(family);
    const child = (
      await addMember(family.id, {
        firstName: 'Kid',
        relation: { type: 'child', toMemberId: dad.id },
      })
    ).member;
    await addMember(family.id, {
      firstName: 'Mum',
      relation: { type: 'spouse', toMemberId: dad.id },
    });

    await api().delete(`/api/families/${family.id}/members/${child.id}`).expect(204);
    const detail = await getFamily(family.id);
    expect(names(detail.members)).toEqual(['Anton', 'Mum']);
    expect(detail.relationships).toHaveLength(1);
    expect(detail.relationships[0]!.type).toBe('PARTNERSHIP');
    await api().delete(`/api/families/${family.id}/members/${child.id}`).expect(404);
  });

  it('allows deleting the founder', async () => {
    const family = await createFamily();
    await addMember(family.id, { firstName: 'Other' });
    await api()
      .delete(`/api/families/${family.id}/members/${founderOf(family).id}`)
      .expect(204);
    const detail = await getFamily(family.id);
    expect(detail.memberCount).toBe(1);
    expect(detail.members[0]!.isFounder).toBe(false);
  });

  it('removes a placeholder parent once it connects nobody', async () => {
    const family = await createFamily();
    const me = founderOf(family);
    const sibling = (
      await addMember(family.id, {
        firstName: 'Sis',
        relation: { type: 'sibling', toMemberId: me.id },
      })
    ).member;

    await api().delete(`/api/families/${family.id}/members/${sibling.id}`).expect(204);
    expect(names((await getFamily(family.id)).members)).toEqual(['Anton', 'Unknown']);

    await api().delete(`/api/families/${family.id}/members/${me.id}`).expect(204);
    expect((await getFamily(family.id)).members).toEqual([]);
  });

  it('answers 404 for members of other families without deleting them', async () => {
    const family = await createFamily();
    const other = await createFamily({ name: 'Other' });
    await api()
      .delete(`/api/families/${family.id}/members/${founderOf(other).id}`)
      .expect(404);
    expect((await getFamily(other.id)).memberCount).toBe(1);
  });
});

describe('database constraints', () => {
  it('refuse a living member with a death date and a death before the birth', async () => {
    const family = await createFamily();
    const data = { familyId: family.id, firstName: 'X' };
    const { db } = testContext();
    await expect(
      db.member.create({ data: { ...data, isLiving: true, deathDate: new Date('2000-01-01') } }),
    ).rejects.toThrow();
    await expect(
      db.member.create({
        data: {
          ...data,
          isLiving: false,
          birthDate: new Date('2000-01-01'),
          deathDate: new Date('1999-01-01'),
        },
      }),
    ).rejects.toThrow();
  });

  it('refuse a date together with a year, a living member with a death year and a death year before the birth, whatever the precision', async () => {
    const family = await createFamily();
    const data = { familyId: family.id, firstName: 'X' };
    const { db } = testContext();
    const dead = { isLiving: false };
    for (const extra of [
      { birthDate: new Date('1950-01-01'), birthYear: 1950 },
      { ...dead, deathDate: new Date('2000-01-01'), deathYear: 2000 },
      { isLiving: true, deathYear: 2000 },
      { ...dead, birthYear: 2000, deathYear: 1999 },
      { ...dead, birthYear: 2000, deathDate: new Date('1999-12-31') },
      { ...dead, birthDate: new Date('2000-01-01'), deathYear: 1999 },
      { birthYear: 999 },
      { ...dead, deathYear: 10000 },
    ]) {
      await expect(db.member.create({ data: { ...data, ...extra } })).rejects.toThrow();
    }
    // The same year, in any mix of precisions, is allowed.
    for (const extra of [
      { ...dead, birthYear: 1950, deathYear: 1950 },
      { ...dead, birthYear: 1950, deathDate: new Date('1950-06-01') },
      { ...dead, birthDate: new Date('1950-06-01'), deathYear: 1950 },
    ]) {
      await expect(db.member.create({ data: { ...data, ...extra } })).resolves.toBeTruthy();
    }
  });
});
