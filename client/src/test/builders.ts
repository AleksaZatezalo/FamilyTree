import type {
  FamilyDetail,
  FamilyMember,
  FamilySummary,
  Gender,
  ParentalType,
  PartnerStatus,
  Relationship,
} from '@familytree/shared';

const TIMESTAMP = '2026-01-01T00:00:00.000Z';

type MemberInit = Partial<FamilyMember> & { id: string };

export function makeMember(init: MemberInit): FamilyMember {
  return {
    familyId: 'family-1',
    firstName: init.id.charAt(0).toUpperCase() + init.id.slice(1),
    lastName: null,
    maidenName: null,
    gender: 'UNKNOWN',
    birthDate: null,
    birthYear: null,
    birthPlace: null,
    deathDate: null,
    deathYear: null,
    deathPlace: null,
    isLiving: true,
    notes: null,
    isFounder: false,
    isPlaceholder: false,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
    generation: 1,
    ...init,
  };
}

export function parentChild(
  parentId: string,
  childId: string,
  parentalType: ParentalType | null = 'BIOLOGICAL',
): Relationship {
  return {
    id: `pc:${parentId}>${childId}`,
    familyId: 'family-1',
    type: 'PARENT_CHILD',
    fromId: parentId,
    toId: childId,
    parentalType,
    partnerStatus: null,
    startDate: null,
    endDate: null,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  };
}

export function partnership(
  a: string,
  b: string,
  partnerStatus: PartnerStatus | null = 'MARRIED',
  dates: { startDate?: string | null; endDate?: string | null } = {},
): Relationship {
  const [fromId, toId] = [a, b].sort();
  return {
    id: `pt:${fromId}+${toId}`,
    familyId: 'family-1',
    type: 'PARTNERSHIP',
    fromId: fromId!,
    toId: toId!,
    parentalType: null,
    partnerStatus,
    startDate: dates.startDate ?? null,
    endDate: dates.endDate ?? null,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  };
}

/**
 * Mirrors the server: a parent is one generation up, a child one down, a partner on the same
 * level; each connected group is shifted so that its top-most ancestor is generation 1.
 */
export function assignGenerations(
  members: FamilyMember[],
  relationships: Relationship[],
): FamilyMember[] {
  const level = new Map<string, number>();
  const generation = new Map<string, number>();
  const neighbours = new Map<string, [string, number][]>();
  for (const member of members) neighbours.set(member.id, []);
  for (const rel of relationships) {
    const delta = rel.type === 'PARENT_CHILD' ? 1 : 0;
    neighbours.get(rel.fromId)?.push([rel.toId, delta]);
    neighbours.get(rel.toId)?.push([rel.fromId, -delta]);
  }
  for (const start of members) {
    if (level.has(start.id)) continue;
    level.set(start.id, 0);
    const queue = [start.id];
    for (let index = 0; index < queue.length; index++) {
      const current = queue[index]!;
      for (const [next, delta] of neighbours.get(current) ?? []) {
        if (!level.has(next)) {
          level.set(next, level.get(current)! + delta);
          queue.push(next);
        }
      }
    }
    const lowest = Math.min(...queue.map((id) => level.get(id)!));
    for (const id of queue) generation.set(id, level.get(id)! - lowest + 1);
  }
  return members.map((member) => ({ ...member, generation: generation.get(member.id)! }));
}

export interface Fixture {
  members: FamilyMember[];
  relationships: Relationship[];
}

export function makeFixture(
  people: (string | [string, Partial<FamilyMember>])[],
  relationships: Relationship[],
): Fixture {
  const members = people.map((entry, index) => {
    const [id, extra] = typeof entry === 'string' ? [entry, {}] : entry;
    return makeMember({ id, isFounder: index === 0, ...extra });
  });
  return { members: assignGenerations(members, relationships), relationships };
}

function born(year: number, gender: Gender): Partial<FamilyMember> {
  return { birthDate: `${year}-06-15`, gender };
}

/** Four generations: every situation the tree layout has to cope with at once. */
export function bakerFamily(): Fixture {
  const people: [string, Partial<FamilyMember>][] = [
    ['arthur', born(1920, 'MALE')],
    ['beatrice', born(1922, 'FEMALE')],
    ['charles', born(1945, 'MALE')],
    ['diana', born(1948, 'FEMALE')],
    ['edward', born(1952, 'MALE')],
    ['eleanor', born(1946, 'FEMALE')],
    ['gordon', born(1918, 'MALE')],
    ['hilda', born(1920, 'FEMALE')],
    ['ivor', born(1890, 'MALE')],
    ['jane', born(1892, 'FEMALE')],
    ['gina', born(1972, 'FEMALE')],
    ['hugo', born(1975, 'MALE')],
    ['simon', born(1946, 'MALE')],
    ['victor', born(1950, 'MALE')],
    ['ivy', born(1974, 'FEMALE')],
    ['jack', born(1982, 'MALE')],
    ['kim', born(1980, 'OTHER')],
    ['unknown', { isPlaceholder: true, firstName: 'Unknown' }],
    ['wendy', born(1953, 'FEMALE')],
    ['yara', born(1960, 'FEMALE')],
    ['zed', born(1958, 'MALE')],
  ];
  const relationships = [
    partnership('arthur', 'beatrice'),
    parentChild('arthur', 'charles'),
    parentChild('beatrice', 'charles'),
    parentChild('arthur', 'diana'),
    parentChild('beatrice', 'diana'),
    parentChild('arthur', 'edward'),
    parentChild('beatrice', 'edward'),
    partnership('gordon', 'hilda'),
    parentChild('gordon', 'eleanor'),
    parentChild('hilda', 'eleanor'),
    partnership('ivor', 'jane'),
    parentChild('ivor', 'gordon'),
    parentChild('jane', 'gordon'),
    partnership('charles', 'eleanor'),
    parentChild('charles', 'gina'),
    parentChild('eleanor', 'gina'),
    parentChild('charles', 'hugo'),
    parentChild('eleanor', 'hugo'),
    partnership('simon', 'diana', 'DIVORCED', { startDate: '1970-01-01', endDate: '1976-01-01' }),
    partnership('diana', 'victor', 'PARTNERED', { startDate: '1980-01-01' }),
    parentChild('simon', 'ivy'),
    parentChild('diana', 'ivy'),
    parentChild('diana', 'jack'),
    parentChild('victor', 'jack'),
    parentChild('edward', 'kim'),
    parentChild('unknown', 'victor'),
    parentChild('unknown', 'wendy'),
    partnership('yara', 'zed'),
  ];
  return makeFixture(people, relationships);
}

export function makeFamilySummary(init: Partial<FamilySummary> = {}): FamilySummary {
  return {
    id: 'family-1',
    name: 'The Bakers',
    description: null,
    memberCount: 0,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
    ...init,
  };
}

export function makeFamilyDetail(
  fixture: Fixture,
  init: Partial<FamilySummary> = {},
): FamilyDetail {
  return {
    ...makeFamilySummary({ memberCount: fixture.members.length, ...init }),
    members: fixture.members,
    relationships: fixture.relationships,
    generationCount: Math.max(0, ...fixture.members.map((member) => member.generation)),
  };
}
