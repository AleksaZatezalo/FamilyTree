import { describe, expect, it } from 'vitest';
import {
  FamilyGraph,
  type GraphMemberInput,
  type GraphRelationshipInput,
} from './graph';

let counter = 0;
const member = (id: string, extra: Partial<GraphMemberInput> = {}): GraphMemberInput => ({
  id,
  isFounder: false,
  createdAt: new Date(2026, 0, 1, 0, 0, counter++),
  ...extra,
});
const parent = (
  from: string,
  to: string,
  parentalType: GraphRelationshipInput['parentalType'] = 'BIOLOGICAL',
): GraphRelationshipInput => ({ type: 'PARENT_CHILD', fromId: from, toId: to, parentalType });
const partners = (a: string, b: string): GraphRelationshipInput => ({
  type: 'PARTNERSHIP',
  fromId: a < b ? a : b,
  toId: a < b ? b : a,
  parentalType: null,
});

const build = (ids: string[], relationships: GraphRelationshipInput[], founder?: string) =>
  new FamilyGraph(
    ids.map((id) => member(id, { isFounder: id === founder })),
    relationships,
  );

describe('FamilyGraph.generations', () => {
  it('returns an empty map for an empty family', () => {
    expect(build([], []).generations().size).toBe(0);
  });

  it('puts a lone member in generation 1', () => {
    expect(build(['a'], []).generations().get('a')).toBe(1);
  });

  it('numbers generations from the top-most ancestor and keeps spouses level with their partner', () => {
    const graph = build(
      ['grandpa', 'grandma', 'dad', 'mum', 'kid'],
      [
        partners('grandpa', 'grandma'),
        parent('grandpa', 'dad'),
        parent('grandma', 'dad'),
        partners('dad', 'mum'),
        parent('dad', 'kid'),
        parent('mum', 'kid'),
      ],
      'dad',
    );
    const generations = graph.generations();
    expect(Object.fromEntries(generations)).toEqual({
      grandpa: 1,
      grandma: 1,
      dad: 2,
      mum: 2,
      kid: 3,
    });
  });

  it('lines the two sides up when one spouse has more known ancestors', () => {
    // founder (parents known) is married to someone whose family goes back three generations.
    const graph = build(
      ['founder', 'fParent', 'spouse', 'sParent', 'sGrandparent'],
      [
        parent('fParent', 'founder'),
        partners('founder', 'spouse'),
        parent('sParent', 'spouse'),
        parent('sGrandparent', 'sParent'),
      ],
      'founder',
    );
    const generations = graph.generations();
    expect(generations.get('sGrandparent')).toBe(1);
    expect(generations.get('sParent')).toBe(2);
    expect(generations.get('fParent')).toBe(2);
    expect(generations.get('founder')).toBe(3);
    expect(generations.get('spouse')).toBe(3);
  });

  it('starts every disconnected group at generation 1', () => {
    const graph = build(
      ['a', 'b', 'x', 'y', 'z'],
      [parent('a', 'b'), parent('x', 'y'), parent('y', 'z')],
      'a',
    );
    const generations = graph.generations();
    expect([generations.get('a'), generations.get('b')]).toEqual([1, 2]);
    expect([generations.get('x'), generations.get('y'), generations.get('z')]).toEqual([1, 2, 3]);
  });

  it('lets step and foster links count towards generations', () => {
    const graph = build(['step', 'kid'], [parent('step', 'kid', 'STEP')]);
    expect(Object.fromEntries(graph.generations())).toEqual({ step: 1, kid: 2 });
  });

  it('terminates and covers every member even when the data contradicts itself', () => {
    // A person partnered with their own child.
    const graph = build(['p', 'c'], [parent('p', 'c'), partners('p', 'c')]);
    const generations = graph.generations();
    expect(generations.size).toBe(2);
    expect(generations.get('p')).toBeGreaterThanOrEqual(1);
  });

  it('ignores relationships that point at unknown members', () => {
    const graph = build(['a'], [parent('a', 'ghost'), partners('a', 'ghost')]);
    expect(graph.generations().size).toBe(1);
    expect(graph.childrenOf('a')).toEqual([]);
  });
});

describe('FamilyGraph cycle detection', () => {
  const graph = build(
    ['gp', 'p', 'c'],
    [parent('gp', 'p'), parent('p', 'c')],
  );

  it('detects direct and indirect ancestors', () => {
    expect(graph.isAncestorOf('gp', 'c')).toBe(true);
    expect(graph.isAncestorOf('c', 'gp')).toBe(false);
  });

  it('rejects links that would make someone their own ancestor', () => {
    expect(graph.wouldCreateCycle('c', 'gp')).toBe(true);
    expect(graph.wouldCreateCycle('p', 'p')).toBe(true);
    expect(graph.wouldCreateCycle('gp', 'c')).toBe(false);
  });
});

describe('FamilyGraph.siblingsOf', () => {
  const graph = build(
    ['mum', 'dad', 'stepdad', 'full', 'me', 'half', 'stepSibling'],
    [
      parent('mum', 'me'),
      parent('dad', 'me'),
      parent('mum', 'full'),
      parent('dad', 'full'),
      parent('mum', 'half'),
      parent('stepdad', 'half'),
      parent('stepdad', 'me', 'STEP'),
      parent('stepdad', 'stepSibling'),
    ],
  );

  it('separates full siblings from half siblings', () => {
    expect(graph.siblingsOf('me')).toEqual([
      { id: 'full', half: false },
      { id: 'half', half: true },
    ].sort((a, b) => (a.id < b.id ? -1 : 1)));
  });

  it('does not treat step-parents as a source of siblings', () => {
    const ids = graph.siblingsOf('me').map((sibling) => sibling.id);
    expect(ids).not.toContain('stepSibling');
    expect(graph.parentsOf('me')).toContain('stepdad');
  });
});

describe('FamilyGraph.relativesOf', () => {
  // grandparents → (dad, uncle) ; dad+mum → me, sis ; uncle → cousin ; sis → nephew ; me → kid → grandkid
  const graph = build(
    ['gma', 'gpa', 'dad', 'mum', 'uncle', 'me', 'sis', 'cousin', 'nephew', 'kid', 'grandkid'],
    [
      parent('gma', 'dad'),
      parent('gpa', 'dad'),
      parent('gma', 'uncle'),
      parent('gpa', 'uncle'),
      parent('dad', 'me'),
      parent('mum', 'me'),
      parent('dad', 'sis'),
      parent('mum', 'sis'),
      parent('uncle', 'cousin'),
      parent('sis', 'nephew'),
      parent('me', 'kid'),
      parent('kid', 'grandkid'),
      partners('dad', 'mum'),
    ],
  );
  const relatives = graph.relativesOf('me');

  it('finds the direct family', () => {
    expect(relatives.parents).toEqual(['dad', 'mum']);
    expect(relatives.children).toEqual(['kid']);
    expect(relatives.siblings).toEqual([{ id: 'sis', half: false }]);
    expect(graph.relativesOf('dad').partners).toEqual(['mum']);
  });

  it('derives the extended family', () => {
    expect(relatives.grandparents.sort()).toEqual(['gma', 'gpa']);
    expect(relatives.grandchildren).toEqual(['grandkid']);
    expect(relatives.auntsUncles).toEqual(['uncle']);
    expect(relatives.niecesNephews).toEqual(['nephew']);
    expect(relatives.cousins).toEqual(['cousin']);
  });

  it('never lists a member as their own relative', () => {
    for (const list of Object.values({
      ...relatives,
      siblings: relatives.siblings.map((sibling) => sibling.id),
    })) {
      expect(list).not.toContain('me');
    }
  });
});
