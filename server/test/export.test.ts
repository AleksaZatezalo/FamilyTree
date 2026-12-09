import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { apiErrorSchema, familyExportSchema } from '../src/openapi/responseSchemas';
import { addMember, api, createFamily, founderOf, getFamily, parseWith } from './helpers';

async function seed(name = 'The Novaks') {
  const family = await createFamily({
    name,
    foundingMember: {
      firstName: 'Anton',
      lastName: 'Novak',
      gender: 'MALE',
      birthDate: '1950-03-12',
    },
  });
  const anton = founderOf(family);
  const marija = (
    await addMember(family.id, {
      firstName: 'Marija',
      gender: 'FEMALE',
      relation: { type: 'spouse', toMemberId: anton.id, startDate: '1975-06-20' },
    })
  ).member;
  await addMember(family.id, {
    firstName: 'Ivan',
    gender: 'MALE',
    notes: 'First line\nSecond line with an @ sign',
    relation: { type: 'child', toMemberId: anton.id, otherParentId: marija.id },
  });
  return family;
}

const today = () => new Date().toISOString().slice(0, 10);

describe('GET /api/families/:id/export', () => {
  it('exports JSON by default, as a complete backup', async () => {
    const family = await seed();
    const response = await api().get(`/api/families/${family.id}/export`).expect(200);

    expect(response.headers['content-type']).toMatch(/^application\/json/);
    expect(response.headers['content-disposition']).toBe(
      `attachment; filename="the-novaks-${today()}.json"`,
    );
    expect(response.headers['cache-control']).toBe('no-store');

    const exported = parseWith(familyExportSchema, JSON.parse(response.text));
    const detail = await getFamily(family.id);
    expect(exported.family.id).toBe(family.id);
    expect(exported.members).toHaveLength(3);
    expect(exported.relationships).toHaveLength(3);
    expect(exported.members.map((m) => m.id).sort()).toEqual(
      detail.members.map((m) => m.id).sort(),
    );
    expect(exported.relationships).toEqual(detail.relationships);
  });

  it('exports GEDCOM 5.5.1', async () => {
    const family = await seed();
    const response = await api().get(`/api/families/${family.id}/export?format=gedcom`).expect(200);

    expect(response.headers['content-type']).toMatch(/^application\/x-gedcom/);
    expect(response.headers['content-disposition']).toBe(
      `attachment; filename="the-novaks-${today()}.ged"`,
    );
    const lines = response.text.split('\r\n');
    expect(lines[0]).toBe('0 HEAD');
    expect(lines).toContain('2 VERS 5.5.1');
    expect(lines.filter((line) => /^0 @I\d+@ INDI$/.test(line))).toHaveLength(3);
    expect(lines.filter((line) => /^0 @F\d+@ FAM$/.test(line))).toHaveLength(1);
    expect(lines).toContain('1 NAME Anton /Novak/');
    expect(lines).toContain('2 DATE 20 JUN 1975');
    expect(lines).toContain('2 CONT Second line with an @@ sign');
    expect(lines.at(-2)).toBe('0 TRLR');
  });

  it('explains that PDFs are rendered in the browser', async () => {
    const family = await seed();
    const response = await api().get(`/api/families/${family.id}/export?format=pdf`).expect(400);
    expect(parseWith(apiErrorSchema, response.body).error.message).toMatch(/browser/);
  });

  it('rejects unknown formats and unknown families', async () => {
    const family = await seed();
    await api().get(`/api/families/${family.id}/export?format=xml`).expect(400);
    await api().get(`/api/families/${randomUUID()}/export`).expect(404);
    await api().get(`/api/families/${randomUUID()}/export?format=gedcom`).expect(404);
  });

  it('builds safe download names from any family name', async () => {
    const hostile = await seed('Éva "Müller" /\\ ../../etc; rm -rf\r\nX-Injected: 1');
    const response = await api().get(`/api/families/${hostile.id}/export`).expect(200);
    const disposition = response.headers['content-disposition'] as string;
    expect(disposition).toMatch(/^attachment; filename="[a-z0-9-]+\.json"$/);
    expect(response.headers['x-injected']).toBeUndefined();

    const symbols = await seed('★★★');
    const fallback = await api().get(`/api/families/${symbols.id}/export`).expect(200);
    expect(fallback.headers['content-disposition']).toBe(
      `attachment; filename="family-${today()}.json"`,
    );
  });

  it('exports only the requested family', async () => {
    const family = await seed();
    await seed('Other family');
    const response = await api().get(`/api/families/${family.id}/export`).expect(200);
    expect(JSON.parse(response.text).members).toHaveLength(3);
  });
});
