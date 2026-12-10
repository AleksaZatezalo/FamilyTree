import type { FamilyMember, Relationship } from '@familytree/shared';
import {
  bakerFamily,
  makeFixture,
  makeMember,
  parentChild,
  partnership,
  type Fixture,
} from '../test/builders';
import {
  DEFAULT_LAYOUT_CONFIG,
  layoutTree,
  orderPartnerChain,
  subsetLayout,
  type PlacedCard,
  type TreeLayout,
} from './layout';

// Rendering and laying out a whole family can be slow on a busy machine.
vi.setConfig({ testTimeout: 20_000 });

const card = (layout: TreeLayout, id: string): PlacedCard => {
  const found = layout.cards.find((candidate) => candidate.memberId === id);
  if (!found) throw new Error(`no card for ${id}`);
  return found;
};
const centre = (placed: PlacedCard) => placed.x + placed.width / 2;
const overlaps = (a: PlacedCard, b: PlacedCard) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

function layoutOf({ members, relationships }: Fixture, options = {}) {
  return layoutTree(members, relationships, options);
}

function expectNoOverlaps(layout: TreeLayout) {
  for (const [index, a] of layout.cards.entries()) {
    for (const b of layout.cards.slice(index + 1)) {
      expect(overlaps(a, b), `${a.memberId} overlaps ${b.memberId}`).toBe(false);
    }
  }
}

/** A random but consistent family, or (messy) one whose links may contradict each other. */
function randomFamily(seed: number, size: number, messy = false): Fixture {
  let state = seed;
  const next = (limit: number) => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return Math.floor((state / 4294967296) * limit);
  };
  const ids = ['p0'];
  const relationships: Relationship[] = [];
  const parentCount = new Map<string, number>();
  const partnersOf = new Map<string, string[]>();
  const people: [string, Partial<FamilyMember>][] = [['p0', { birthDate: '1900-01-01' }]];

  while (ids.length < size) {
    const id = `p${ids.length}`;
    const anchor = ids[next(ids.length)]!;
    const kind = next(4);
    if (kind === 0 && (parentCount.get(anchor) ?? 0) < 2) {
      relationships.push(parentChild(id, anchor));
      parentCount.set(anchor, (parentCount.get(anchor) ?? 0) + 1);
    } else if (kind === 1) {
      relationships.push(partnership(anchor, id));
      partnersOf.set(anchor, [...(partnersOf.get(anchor) ?? []), id]);
      partnersOf.set(id, [anchor]);
    } else {
      const pool = messy ? ids : (partnersOf.get(anchor) ?? []);
      const other = pool.filter((candidate) => candidate !== anchor)[next(pool.length || 1)];
      relationships.push(parentChild(anchor, id));
      if (other && next(2) === 0) relationships.push(parentChild(other, id));
    }
    people.push([id, { birthDate: `${1900 + next(100)}-0${1 + next(9)}-15` }]);
    ids.push(id);
  }
  return makeFixture(people, relationships);
}

describe('layoutTree', () => {
  const baker = bakerFamily();

  it('returns an empty layout for an empty family', () => {
    const layout = layoutTree([], []);
    expect(layout.cards).toEqual([]);
    expect(layout.bounds).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });

  it('draws partners side by side in one row, joined by a short line', () => {
    const layout = layoutOf(baker);
    const partnerships = baker.relationships.filter((rel) => rel.type === 'PARTNERSHIP');
    expect(layout.partnerLinks).toHaveLength(partnerships.length);

    for (const rel of partnerships) {
      const [left, right] = [card(layout, rel.fromId), card(layout, rel.toId)].sort(
        (a, b) => a.x - b.x,
      ) as [PlacedCard, PlacedCard];
      expect(left.y).toBe(right.y);
      expect(right.x - (left.x + left.width)).toBe(DEFAULT_LAYOUT_CONFIG.partnerGap);

      const link = layout.partnerLinks.find((candidate) => candidate.id === rel.id)!;
      expect(link.adjacent).toBe(true);
      expect(link.points).toEqual([
        { x: left.x + left.width, y: left.y + left.height / 2 },
        { x: right.x, y: right.y + right.height / 2 },
      ]);
    }
  });

  it('centres the children below their parents', () => {
    const trio = makeFixture(
      ['mum', 'dad', 'a', 'b', 'c'],
      [
        partnership('mum', 'dad'),
        ...['a', 'b', 'c'].flatMap((child) => [
          parentChild('mum', child),
          parentChild('dad', child),
        ]),
      ],
    );
    const layout = layoutOf(trio);
    const coupleMiddle = (centre(card(layout, 'mum')) + centre(card(layout, 'dad'))) / 2;
    const children = ['a', 'b', 'c'].map((id) => centre(card(layout, id)));
    expect(coupleMiddle).toBeCloseTo((Math.min(...children) + Math.max(...children)) / 2, 5);
    expect(coupleMiddle).toBeCloseTo(children[1]!, 5);

    const junction = layout.parentLinks.find((link) => link.childId === 'a')!.points[0]!;
    expect(junction.x).toBeCloseTo(coupleMiddle, 5);

    const pair = makeFixture(
      ['mum', 'dad', 'a', 'b'],
      [
        partnership('mum', 'dad'),
        ...['a', 'b'].flatMap((child) => [parentChild('mum', child), parentChild('dad', child)]),
      ],
    );
    const twoChildren = layoutOf(pair);
    expect((centre(card(twoChildren, 'mum')) + centre(card(twoChildren, 'dad'))) / 2).toBeCloseTo(
      (centre(card(twoChildren, 'a')) + centre(card(twoChildren, 'b'))) / 2,
      5,
    );
  });

  it('centres a single parent above an only child', () => {
    const layout = layoutOf(makeFixture(['mum', 'kid'], [parentChild('mum', 'kid')]));
    expect(centre(card(layout, 'mum'))).toBeCloseTo(centre(card(layout, 'kid')), 5);
  });

  it('gives every generation its own row', () => {
    const layout = layoutOf(baker);
    const rowOfGeneration = new Map<number, number>();
    for (const placed of layout.cards) {
      const known = rowOfGeneration.get(placed.generation);
      if (known === undefined) rowOfGeneration.set(placed.generation, placed.y);
      expect(placed.y, `${placed.memberId} is in the row of its generation`).toBe(
        rowOfGeneration.get(placed.generation),
      );
    }
    const ys = [1, 2, 3, 4].map((generation) => rowOfGeneration.get(generation)!);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
    expect(new Set(ys).size).toBe(4);
    expect(ys[1]! - ys[0]!).toBe(DEFAULT_LAYOUT_CONFIG.cardHeight + DEFAULT_LAYOUT_CONFIG.rankSep);
  });

  it('never lets two cards overlap', () => {
    expectNoOverlaps(layoutOf(baker));
  });

  it('keeps siblings next to each other, oldest on the left', () => {
    const layout = layoutOf(baker);
    const order = ['charles', 'diana', 'edward'].map((id) => card(layout, id).x);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(centre(card(layout, 'gina'))).toBeLessThan(centre(card(layout, 'hugo')));
  });

  it('places a sibling known only by birth year among the others by that year', () => {
    const layout = layoutOf(
      makeFixture(
        [
          'mum',
          ['oldest', { birthDate: '1950-06-01' }],
          ['middle', { birthYear: 1955 }],
          ['youngest', { birthDate: '1960-01-01' }],
          ['unknown', {}],
        ],
        ['oldest', 'middle', 'youngest', 'unknown'].map((id) => parentChild('mum', id)),
      ),
    );
    const order = ['oldest', 'middle', 'youngest', 'unknown'].map((id) => card(layout, id).x);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('chains several partners with the earlier partnerships on the left', () => {
    const layout = layoutOf(baker);
    const [simon, diana, victor] = ['simon', 'diana', 'victor'].map((id) => card(layout, id)) as [
      PlacedCard,
      PlacedCard,
      PlacedCard,
    ];
    expect(simon.x).toBeLessThan(diana.x);
    expect(diana.x).toBeLessThan(victor.x);
    expect(diana.x - (simon.x + simon.width)).toBe(DEFAULT_LAYOUT_CONFIG.partnerGap);
    expect(victor.x - (diana.x + diana.width)).toBe(DEFAULT_LAYOUT_CONFIG.partnerGap);
    expect(new Set([simon.y, diana.y, victor.y]).size).toBe(1);
  });

  it('puts a person with three partners in a row and arcs the link that cannot be adjacent', () => {
    const fixture = makeFixture(
      ['hub', 'p1', 'p2', 'p3'],
      [
        partnership('hub', 'p1', 'DIVORCED', { startDate: '1990-01-01', endDate: '1995-01-01' }),
        partnership('hub', 'p2', 'DIVORCED', { startDate: '1996-01-01', endDate: '2000-01-01' }),
        partnership('hub', 'p3', 'MARRIED', { startDate: '2001-01-01' }),
      ],
    );
    const layout = layoutOf(fixture);
    expect(layout.cards).toHaveLength(4);
    expect(new Set(layout.cards.map((placed) => placed.y)).size).toBe(1);
    expectNoOverlaps(layout);
    expect(layout.partnerLinks.filter((link) => !link.adjacent)).toHaveLength(1);
    const arc = layout.partnerLinks.find((link) => !link.adjacent)!;
    expect(arc.points).toHaveLength(4);
  });

  it('orders a chain of partners by when the partnerships ended and started', () => {
    const rank = new Map([
      ['hub', 0],
      ['current', 1],
      ['ex', 2],
    ]);
    const relationships: Relationship[] = [
      partnership('hub', 'current', 'MARRIED', { startDate: '2005-01-01' }),
      partnership('hub', 'ex', 'DIVORCED', { startDate: '1990-01-01', endDate: '2000-01-01' }),
    ];
    expect(orderPartnerChain(['hub', 'current', 'ex'], relationships, rank)).toEqual([
      'ex',
      'hub',
      'current',
    ]);
    expect(orderPartnerChain(['current', 'ex'], relationships.slice(0, 1), rank)).toEqual([
      'current',
      'ex',
    ]);
  });

  it('places disconnected groups side by side in the same rows', () => {
    const layout = layoutOf(baker);
    const mainIds = baker.members
      .filter((member) => member.id !== 'yara' && member.id !== 'zed')
      .map((member) => member.id);
    const mainRight = Math.max(...mainIds.map((id) => card(layout, id).x + card(layout, id).width));
    const [zed, yara] = [card(layout, 'zed'), card(layout, 'yara')] as [PlacedCard, PlacedCard];

    expect(Math.min(zed.x, yara.x)).toBeGreaterThanOrEqual(
      mainRight + DEFAULT_LAYOUT_CONFIG.componentGap,
    );
    expect(zed.y).toBe(card(layout, 'ivor').y);
    expect(zed.generation).toBe(1);
  });

  it('keeps separate groups in the order given by the hints', () => {
    const fixture = makeFixture(
      [['big', { isFounder: true }], 'big2', 'big3', 'small'],
      [parentChild('big', 'big2'), parentChild('big', 'big3')],
    );
    const natural = layoutOf(fixture);
    expect(card(natural, 'big').x).toBeLessThan(card(natural, 'small').x);

    const hinted = layoutOf(fixture, {
      order: new Map([
        ['small', 0],
        ['big', 100],
      ]),
    });
    expect(card(hinted, 'small').x).toBeLessThan(card(hinted, 'big').x);
  });

  it('draws single parents and half siblings from the right place', () => {
    const layout = layoutOf(baker);
    const kim = layout.parentLinks.find((link) => link.childId === 'kim')!;
    const edward = card(layout, 'edward');
    expect(kim.viaJunction).toBe(false);
    expect(kim.parentIds).toEqual(['edward']);
    expect(kim.points[0]).toEqual({ x: centre(edward), y: edward.y + edward.height });

    const ivy = layout.parentLinks.find((link) => link.childId === 'ivy')!;
    const jack = layout.parentLinks.find((link) => link.childId === 'jack')!;
    expect(ivy.viaJunction && jack.viaJunction).toBe(true);
    expect(ivy.parentIds.sort()).toEqual(['diana', 'simon']);
    expect(jack.parentIds.sort()).toEqual(['diana', 'victor']);
    expect(ivy.points[0]!.x).toBeLessThan(jack.points[0]!.x);
  });

  it('starts the lines of a couple between the partners and ends them on top of the child', () => {
    const layout = layoutOf(baker);
    for (const link of layout.parentLinks) {
      const child = card(layout, link.childId);
      expect(link.points.at(-1)).toEqual({ x: centre(child), y: child.y });
      if (link.viaJunction) {
        const [first, second] = link.parentIds.map((id) => card(layout, id)) as [
          PlacedCard,
          PlacedCard,
        ];
        expect(link.points[0]!.x).toBe((first.x + first.width + second.x) / 2);
        expect(link.points[0]!.y).toBe(first.y + first.height / 2);
      }
      for (let index = 1; index < link.points.length; index++) {
        const [a, b] = [link.points[index - 1]!, link.points[index]!];
        expect(a.x === b.x || a.y === b.y, `${link.id} is orthogonal`).toBe(true);
      }
    }
  });

  it('keeps a married-in spouse with parents and grandparents on the side of those parents', () => {
    const layout = layoutOf(baker);
    expect(card(layout, 'gordon').y).toBe(card(layout, 'arthur').y);
    expect(card(layout, 'ivor').y).toBeLessThan(card(layout, 'gordon').y);

    const eleanorsParents = (centre(card(layout, 'gordon')) + centre(card(layout, 'hilda'))) / 2;
    const charlesParents = (centre(card(layout, 'arthur')) + centre(card(layout, 'beatrice'))) / 2;
    expect(eleanorsParents).toBeLessThan(charlesParents);
    expect(card(layout, 'eleanor').x).toBeLessThan(card(layout, 'charles').x);

    const eleanor = layout.parentLinks.find((link) => link.childId === 'eleanor')!;
    expect(eleanor.parentIds.sort()).toEqual(['gordon', 'hilda']);
  });

  it('treats a placeholder parent like any other member', () => {
    const layout = layoutOf(baker);
    const unknown = card(layout, 'unknown');
    expect(unknown.generation).toBe(2);
    expect(layout.parentLinks.filter((link) => link.parentIds.includes('unknown'))).toHaveLength(2);
  });

  it('draws non-biological parents with their own line', () => {
    const fixture = makeFixture(
      ['mum', 'dad', 'kid'],
      [
        partnership('mum', 'dad'),
        parentChild('mum', 'kid', 'BIOLOGICAL'),
        parentChild('dad', 'kid', 'STEP'),
      ],
    );
    const links = layoutOf(fixture).parentLinks;
    expect(links).toHaveLength(2);
    expect(links.every((link) => !link.viaJunction)).toBe(true);
    expect(links.map((link) => link.parentalType).sort()).toEqual(['BIOLOGICAL', 'STEP']);
  });

  it('is deterministic and does not depend on the order of the input', () => {
    const first = layoutOf(baker);
    expect(layoutOf(baker)).toEqual(first);

    const shuffled = layoutTree(
      [...baker.members].reverse(),
      [...baker.relationships].sort((a, b) => (a.id < b.id ? 1 : -1)),
    );
    expect(shuffled).toEqual(first);
  });

  it('compacts the rows when a generation is missing', () => {
    const skipped: FamilyMember[] = baker.members.filter(
      (member) => member.generation === 1 || member.generation === 3,
    );
    const layout = layoutTree(skipped, baker.relationships);
    expect(new Set(layout.cards.map((placed) => placed.row))).toEqual(new Set([0, 1]));
    expect(layout.parentLinks).toHaveLength(0);
    expectNoOverlaps(layout);
  });

  it('ignores relationships that point at members which are not shown', () => {
    const layout = layoutTree(
      baker.members.filter((member) => member.id !== 'arthur'),
      baker.relationships,
    );
    expect(layout.cards).toHaveLength(baker.members.length - 1);
    expect(layout.parentLinks.every((link) => !link.parentIds.includes('arthur'))).toBe(true);
    const charles = layout.parentLinks.find((link) => link.childId === 'charles')!;
    expect(charles.parentIds).toEqual(['beatrice']);
  });

  it('survives contradicting data without overlapping cards', () => {
    const a = makeMember({ id: 'a', generation: 1, isFounder: true });
    const b = makeMember({ id: 'b', generation: 1 });
    const c = makeMember({ id: 'c', generation: 2 });
    const d = makeMember({ id: 'd', generation: 2 });
    const layout = layoutTree(
      [a, b, c, d],
      [
        parentChild('a', 'b'),
        parentChild('b', 'a'),
        parentChild('b', 'c'),
        parentChild('c', 'd'),
        parentChild('d', 'c'),
        partnership('a', 'c'),
        partnership('c', 'c'),
        parentChild('a', 'a'),
      ],
    );
    expect(layout.cards).toHaveLength(4);
    expectNoOverlaps(layout);
    for (const point of layout.parentLinks.flatMap((link) => link.points)) {
      expect(Number.isFinite(point.x) && Number.isFinite(point.y)).toBe(true);
    }
  });

  it('keeps every card inside the reported bounds', () => {
    const layout = layoutOf(baker);
    expect(layout.bounds.x).toBe(0);
    expect(layout.bounds.y).toBe(0);
    for (const placed of layout.cards) {
      expect(placed.x).toBeGreaterThanOrEqual(layout.bounds.x);
      expect(placed.x + placed.width).toBeLessThanOrEqual(layout.bounds.x + layout.bounds.width);
      expect(placed.y + placed.height).toBeLessThanOrEqual(layout.bounds.y + layout.bounds.height);
    }
  });

  it('keeps its guarantees on random families', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const fixture = randomFamily(seed, 6 + (seed % 5) * 7);
      const layout = layoutOf(fixture);
      expect(layout.cards, `seed ${seed}`).toHaveLength(fixture.members.length);
      expectNoOverlaps(layout);

      const rows = new Map<number, number>();
      for (const placed of layout.cards) {
        expect(rows.get(placed.generation) ?? placed.y, `seed ${seed}`).toBe(placed.y);
        rows.set(placed.generation, placed.y);
      }
      for (const rel of fixture.relationships.filter((link) => link.type === 'PARTNERSHIP')) {
        expect(card(layout, rel.fromId).y, `seed ${seed}`).toBe(card(layout, rel.toId).y);
      }
      expect(layoutOf(fixture), `seed ${seed}`).toEqual(layout);
    }
  });

  it('copes with random families whose links contradict each other', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const fixture = randomFamily(seed, 8 + (seed % 5) * 6, true);
      const layout = layoutOf(fixture);
      expect(layout.cards, `seed ${seed}`).toHaveLength(fixture.members.length);
      expectNoOverlaps(layout);
      for (const link of [...layout.parentLinks, ...layout.partnerLinks]) {
        for (const point of link.points) {
          expect(Number.isFinite(point.x) && Number.isFinite(point.y), `seed ${seed}`).toBe(true);
        }
      }
    }
  });

  it('honours custom sizes', () => {
    const layout = layoutOf(baker, { cardWidth: 100, cardHeight: 40, partnerGap: 10 });
    expect(layout.cards.every((placed) => placed.width === 100 && placed.height === 40)).toBe(true);
    expectNoOverlaps(layout);
  });
});

describe('subsetLayout', () => {
  const { members, relationships } = bakerFamily();
  const layout = layoutTree(members, relationships);

  it('keeps the cards that stay exactly where they are', () => {
    const ids = new Set(
      members.filter((member) => member.generation >= 3).map((member) => member.id),
    );
    const subset = subsetLayout(layout, ids);

    expect(subset.cards.length).toBe(ids.size);
    for (const placed of subset.cards) {
      expect(placed).toEqual(card(layout, placed.memberId));
    }
  });

  it('drops the links that lose an end', () => {
    const ids = new Set(
      members.filter((member) => member.generation >= 3).map((member) => member.id),
    );
    const subset = subsetLayout(layout, ids);

    expect(subset.parentLinks.every((link) => ids.has(link.childId))).toBe(true);
    expect(subset.parentLinks.every((link) => link.parentIds.every((id) => ids.has(id)))).toBe(
      true,
    );
    expect(subset.parentLinks.length).toBeGreaterThan(0);
    expect(subset.parentLinks.length).toBeLessThan(layout.parentLinks.length);
    expect(subset.partnerLinks.every((link) => link.memberIds.every((id) => ids.has(id)))).toBe(
      true,
    );
    expect(subsetLayout(layout, new Set(['arthur'])).parentLinks).toEqual([]);
  });

  it('is empty for nobody and complete for everybody', () => {
    expect(subsetLayout(layout, new Set()).cards).toEqual([]);
    expect(subsetLayout(layout, new Set()).bounds).toEqual({ x: 0, y: 0, width: 0, height: 0 });
    expect(subsetLayout(layout, new Set(members.map((member) => member.id)))).toEqual(layout);
  });
});
