import { Graph, layout as dagreLayout } from '@dagrejs/dagre';
import type { EdgeLabel, GraphLabel, NodeLabel } from '@dagrejs/dagre';
import type { FamilyMember, ParentalType, PartnerStatus, Relationship } from '@familytree/shared';
import { simplifyPolyline, unionBounds, type Point, type Rect } from './geometry';

export interface LayoutConfig {
  cardWidth: number;
  cardHeight: number;
  /** Horizontal space between two partners of the same couple. */
  partnerGap: number;
  /** Horizontal space between two unrelated cards of the same row. */
  nodeSep: number;
  /** Vertical space between two rows. */
  rankSep: number;
  /** Horizontal space between disconnected groups. */
  componentGap: number;
}

export const DEFAULT_LAYOUT_CONFIG: LayoutConfig = {
  cardWidth: 220,
  cardHeight: 88,
  partnerGap: 32,
  nodeSep: 56,
  rankSep: 96,
  componentGap: 96,
};

export interface LayoutOptions extends Partial<LayoutConfig> {
  /** Reference x positions per member (e.g. of the unfiltered tree) that keep separate groups in a stable order. */
  order?: ReadonlyMap<string, number>;
}

export interface PlacedCard extends Rect {
  memberId: string;
  generation: number;
  /** Zero-based row; members of the same generation always share it. */
  row: number;
}

export interface PartnerLink {
  /** Id of the PARTNERSHIP relationship. */
  id: string;
  memberIds: [string, string];
  status: PartnerStatus | null;
  /** Partners that are next to each other are joined by a short horizontal line. */
  adjacent: boolean;
  points: Point[];
}

export interface ParentLink {
  id: string;
  childId: string;
  parentIds: string[];
  relationshipIds: string[];
  parentalType: ParentalType | null;
  /** True when the line starts between two partners instead of below a single parent. */
  viaJunction: boolean;
  points: Point[];
}

export interface TreeLayout {
  config: LayoutConfig;
  cards: PlacedCard[];
  partnerLinks: PartnerLink[];
  parentLinks: ParentLink[];
  bounds: Rect;
}

interface Unit {
  index: number;
  memberIds: string[];
  generation: number;
  width: number;
  left: number;
  component: number;
}

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Birth order: a bare year counts as the start of that year, an unknown birth comes last. */
const birthKey = (member: FamilyMember) =>
  member.birthDate ??
  (member.birthYear ? `${String(member.birthYear).padStart(4, '0')}-01-01` : '9999-99-99');

function compareMembers(a: FamilyMember, b: FamilyMember): number {
  return (
    compareText(birthKey(a), birthKey(b)) ||
    compareText(a.firstName.toLowerCase(), b.firstName.toLowerCase()) ||
    compareText((a.lastName ?? '').toLowerCase(), (b.lastName ?? '').toLowerCase()) ||
    compareText(a.id, b.id)
  );
}

class DisjointSet {
  private readonly parent = new Map<string, string>();

  find(item: string): string {
    let root = item;
    for (let next = this.parent.get(root); next !== undefined && next !== root;) {
      root = next;
      next = this.parent.get(root);
    }
    for (let current = item; current !== root;) {
      const next = this.parent.get(current)!;
      this.parent.set(current, root);
      current = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA !== rootB) this.parent.set(rootB, rootA);
  }
}

const isEnded = (rel: Relationship) =>
  rel.partnerStatus === 'DIVORCED' || rel.partnerStatus === 'SEPARATED' || rel.endDate !== null;

/** Ended partnerships first, then by start date: "ex – person – current". */
function comparePartnerships(a: Relationship, b: Relationship): number {
  return (
    Number(!isEnded(a)) - Number(!isEnded(b)) ||
    compareText(a.startDate ?? '9999-99-99', b.startDate ?? '9999-99-99') ||
    compareText(a.id, b.id)
  );
}

/**
 * Left-to-right order of the members of one connected group of partners. A chain is walked from
 * one end (earlier partnerships on the left); other shapes are walked greedily.
 */
export function orderPartnerChain(
  ids: readonly string[],
  partnerships: readonly Relationship[],
  rank: ReadonlyMap<string, number>,
): string[] {
  const byRank = (a: string, b: string) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0);
  if (ids.length <= 2) return [...ids].sort(byRank);

  const neighbours = new Map<string, { id: string; rel: Relationship }[]>();
  for (const id of ids) neighbours.set(id, []);
  for (const rel of partnerships) {
    neighbours.get(rel.fromId)?.push({ id: rel.toId, rel });
    neighbours.get(rel.toId)?.push({ id: rel.fromId, rel });
  }
  for (const list of neighbours.values()) {
    list.sort((a, b) => comparePartnerships(a.rel, b.rel) || byRank(a.id, b.id));
  }
  const degree = (id: string) => neighbours.get(id)!.length;

  const walk = (start: string, visited: Set<string>): string[] => {
    const order: string[] = [];
    for (let current: string | undefined = start; current !== undefined;) {
      visited.add(current);
      order.push(current);
      current = neighbours.get(current)!.find((next) => !visited.has(next.id))?.id;
    }
    return order;
  };

  const isChain = partnerships.length === ids.length - 1 && ids.every((id) => degree(id) <= 2);
  if (isChain) {
    const end = ids.filter((id) => degree(id) === 1).sort(byRank)[0]!;
    const forward = walk(end, new Set());
    const linkBetween = (a: string, b: string) =>
      neighbours.get(a)!.find((next) => next.id === b)!.rel;
    const first = linkBetween(forward[0]!, forward[1]!);
    const last = linkBetween(forward[forward.length - 2]!, forward[forward.length - 1]!);
    return comparePartnerships(first, last) <= 0 ? forward : forward.reverse();
  }

  const visited = new Set<string>();
  const order: string[] = [];
  const starts = [...ids].sort((a, b) => degree(a) - degree(b) || byRank(a, b));
  while (order.length < ids.length) {
    order.push(
      ...walk(
        starts.find((id) => !visited.has(id))!,
        visited,
      ),
    );
  }
  return order;
}

interface Prepared {
  members: FamilyMember[];
  byId: Map<string, FamilyMember>;
  rank: Map<string, number>;
  partnerships: Relationship[];
  parentsOf: Map<string, Relationship[]>;
  childrenOf: Map<string, Relationship[]>;
}

function prepare(
  members: readonly FamilyMember[],
  relationships: readonly Relationship[],
): Prepared {
  const sorted = [...members].sort(compareMembers);
  const byId = new Map<string, FamilyMember>();
  const rank = new Map<string, number>();
  for (const member of sorted) {
    if (byId.has(member.id)) continue;
    rank.set(member.id, byId.size);
    byId.set(member.id, member);
  }

  const partnerships: Relationship[] = [];
  const parentsOf = new Map<string, Relationship[]>();
  const childrenOf = new Map<string, Relationship[]>();
  const seen = new Set<string>();
  for (const rel of [...relationships].sort((a, b) => compareText(a.id, b.id))) {
    if (rel.fromId === rel.toId || !byId.has(rel.fromId) || !byId.has(rel.toId)) continue;
    const pair =
      rel.type === 'PARTNERSHIP' ? [rel.fromId, rel.toId].sort() : [rel.fromId, rel.toId];
    const key = `${rel.type}|${pair.join('|')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (rel.type === 'PARTNERSHIP') {
      partnerships.push(rel);
    } else {
      parentsOf.set(rel.toId, [...(parentsOf.get(rel.toId) ?? []), rel]);
      childrenOf.set(rel.fromId, [...(childrenOf.get(rel.fromId) ?? []), rel]);
    }
  }
  return { members: sorted, byId, rank, partnerships, parentsOf, childrenOf };
}

function buildUnits(prep: Prepared, config: LayoutConfig) {
  const sets = new DisjointSet();
  for (const rel of prep.partnerships) sets.union(rel.fromId, rel.toId);

  const groups = new Map<string, string[]>();
  for (const member of prep.members) {
    const root = sets.find(member.id);
    groups.set(root, [...(groups.get(root) ?? []), member.id]);
  }

  const units: Unit[] = [...groups.values()].map((ids) => {
    const own = new Set(ids);
    const chain = orderPartnerChain(
      ids,
      prep.partnerships.filter((rel) => own.has(rel.fromId)),
      prep.rank,
    );
    return {
      index: 0,
      memberIds: chain,
      generation: Math.min(...chain.map((id) => prep.byId.get(id)!.generation)),
      width: chain.length * config.cardWidth + (chain.length - 1) * config.partnerGap,
      left: 0,
      component: 0,
    };
  });
  const firstRank = (unit: Unit) => Math.min(...unit.memberIds.map((id) => prep.rank.get(id)!));
  units.sort((a, b) => a.generation - b.generation || firstRank(a) - firstRank(b));
  units.forEach((unit, index) => (unit.index = index));

  const unitOf = new Map<string, Unit>();
  const chainIndex = new Map<string, number>();
  for (const unit of units) {
    unit.memberIds.forEach((id, index) => {
      unitOf.set(id, unit);
      chainIndex.set(id, index);
    });
  }
  return { units, unitOf, chainIndex };
}

type Units = ReturnType<typeof buildUnits>;

const dagreId = (unit: Unit) => `u${unit.index}`;

interface UnitEdge {
  parent: Unit;
  child: Unit;
}

const firstRank = (prep: Prepared, unit: Unit) =>
  Math.min(...unit.memberIds.map((id) => prep.rank.get(id)!));

/**
 * Puts the partner whose parents come first (in birth order) on the left, so that the lines to
 * the two sets of parents do not cross above the couple.
 */
function orientCouples(prep: Prepared, { units, unitOf, chainIndex }: Units): void {
  const parentKey = (memberId: string) => {
    const keys = (prep.parentsOf.get(memberId) ?? [])
      .map((rel) => unitOf.get(rel.fromId)!)
      .filter((parent) => parent !== unitOf.get(memberId))
      .map((parent) => firstRank(prep, parent));
    return keys.length > 0 ? Math.min(...keys) : undefined;
  };
  for (const unit of units) {
    if (unit.memberIds.length !== 2) continue;
    const [left, right] = unit.memberIds as [string, string];
    const keyLeft = parentKey(left);
    const keyRight = parentKey(right);
    if (keyLeft === undefined || keyRight === undefined || keyLeft <= keyRight) continue;
    unit.memberIds = [right, left];
    chainIndex.set(right, 0);
    chainIndex.set(left, 1);
  }
}

/** Position of the parents' couple a child hangs from (0 = first partner, 0.5 = between two). */
function anchorOf(prep: Prepared, { unitOf, chainIndex }: Units, child: Unit, parent: Unit) {
  let best: { anchor: number; rank: number } | undefined;
  for (const memberId of child.memberIds) {
    const indices = (prep.parentsOf.get(memberId) ?? [])
      .filter((rel) => unitOf.get(rel.fromId) === parent)
      .map((rel) => chainIndex.get(rel.fromId)!);
    if (indices.length === 0) continue;
    const anchor = indices.reduce((sum, value) => sum + value, 0) / indices.length;
    const rank = prep.rank.get(memberId)!;
    if (!best || anchor < best.anchor || (anchor === best.anchor && rank < best.rank)) {
      best = { anchor, rank };
    }
  }
  return best ?? { anchor: 0, rank: 0 };
}

/**
 * Depth-first order of a component seen as a forest: every unit hangs from one "primary" parent
 * (the one with the most children), children are ordered by the position of their parents'
 * couple and by birth. Sorting every row by this order keeps siblings together, in birth order,
 * and does not cross any line of the forest.
 */
function forestOrder(prep: Prepared, structure: Units, component: Component): Map<Unit, number> {
  const parentsOf = new Map<Unit, Unit[]>();
  const childrenOf = new Map<Unit, Unit[]>();
  for (const { parent, child } of component.edges) {
    parentsOf.set(child, [...(parentsOf.get(child) ?? []), parent]);
    childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), child]);
  }

  const treeChildren = new Map<Unit, Unit[]>();
  for (const [child, parents] of parentsOf) {
    const [primary] = [...parents].sort(
      (a, b) =>
        (childrenOf.get(b)?.length ?? 0) - (childrenOf.get(a)?.length ?? 0) ||
        firstRank(prep, a) - firstRank(prep, b) ||
        a.index - b.index,
    );
    treeChildren.set(primary!, [...(treeChildren.get(primary!) ?? []), child]);
  }
  for (const [parent, children] of treeChildren) {
    const keys = new Map(
      children.map((child) => [child, anchorOf(prep, structure, child, parent)]),
    );
    children.sort(
      (a, b) =>
        keys.get(a)!.anchor - keys.get(b)!.anchor ||
        keys.get(a)!.rank - keys.get(b)!.rank ||
        a.index - b.index,
    );
  }

  const order = new Map<Unit, number>();
  const visit = (unit: Unit) => {
    if (order.has(unit)) return;
    order.set(unit, order.size);
    for (const child of treeChildren.get(unit) ?? []) visit(child);
  };
  const byPosition = (a: Unit, b: Unit) =>
    a.generation - b.generation || firstRank(prep, a) - firstRank(prep, b) || a.index - b.index;
  const roots = component.units.filter((unit) => !parentsOf.has(unit)).sort(byPosition);
  for (const unit of [...roots, ...[...component.units].sort(byPosition)]) visit(unit);
  return order;
}

type DagreGraph = Graph<GraphLabel, NodeLabel, EdgeLabel>;

/**
 * Orders every layer by the forest order. dagre doubles the ranks to leave room for edge labels,
 * so the odd layers only hold the dummy nodes of the edges: those are ordered by their child and
 * then their parent, which adds no crossings of its own. Data that contradicts itself (edges that
 * span several rows) is left to dagre's own crossing minimisation.
 */
function applyForestOrder(
  graph: DagreGraph,
  position: ReadonlyMap<string, number>,
  defaultOrder: (graph: DagreGraph) => void,
): void {
  const layers = new Map<number, string[]>();
  for (const id of graph.nodes()) {
    const { rank } = graph.node(id);
    if (typeof rank === 'number') layers.set(rank, [...(layers.get(rank) ?? []), id]);
  }
  const mixed = [...layers.values()].some((layer) => {
    const known = layer.filter((id) => position.has(id)).length;
    return known !== 0 && known !== layer.length;
  });
  if (mixed) {
    defaultOrder(graph);
    return;
  }

  const rankOf = (id: string) => position.get(id) ?? -1;
  const edgeKey = (id: string): [number, number] => {
    const edge = graph.node(id).edgeObj;
    return [rankOf(edge?.w ?? ''), rankOf(edge?.v ?? '')];
  };
  for (const layer of layers.values()) {
    layer.sort((a, b) => {
      if (position.has(a)) return rankOf(a) - rankOf(b);
      const [childA, parentA] = edgeKey(a);
      const [childB, parentB] = edgeKey(b);
      return childA - childB || parentA - parentB || compareText(a, b);
    });
    layer.forEach((id, index) => (graph.node(id).order = index));
  }
}

/** Left edge of every unit, relative to the left edge of the whole component. */
function layoutComponent(
  units: readonly Unit[],
  edges: readonly UnitEdge[],
  order: ReadonlyMap<Unit, number>,
  config: LayoutConfig,
): Map<Unit, number> {
  const lefts = new Map<Unit, number>();
  try {
    const graph: DagreGraph = new Graph<GraphLabel, NodeLabel, EdgeLabel>();
    graph.setGraph({
      rankdir: 'TB',
      nodesep: config.nodeSep,
      ranksep: config.rankSep,
      marginx: 0,
      marginy: 0,
    });
    graph.setDefaultEdgeLabel(() => ({}));
    const position = new Map<string, number>();
    for (const unit of units) {
      graph.setNode(dagreId(unit), { width: unit.width, height: config.cardHeight });
      position.set(dagreId(unit), order.get(unit)!);
    }
    for (const { parent, child } of edges) graph.setEdge(dagreId(parent), dagreId(child));
    dagreLayout(graph, {
      customOrder: (layered, defaultOrder) =>
        applyForestOrder(layered, position, (target) => defaultOrder(target)),
    });

    for (const unit of units) {
      const node = graph.node(dagreId(unit));
      if (typeof node.x !== 'number' || !Number.isFinite(node.x)) throw new Error('no position');
      lefts.set(unit, node.x - unit.width / 2);
    }
  } catch {
    // The layout must never take the page down: fall back to one plain row of units.
    lefts.clear();
    let cursor = 0;
    for (const unit of units) {
      lefts.set(unit, cursor);
      cursor += unit.width + config.nodeSep;
    }
  }

  const minLeft = Math.min(...lefts.values());
  for (const [unit, left] of lefts) lefts.set(unit, left - minLeft);
  return lefts;
}

interface Component {
  units: Unit[];
  edges: UnitEdge[];
  memberCount: number;
  hasFounder: boolean;
  firstRank: number;
}

function buildComponents(prep: Prepared, { units, unitOf }: Units): Component[] {
  const edges: UnitEdge[] = [];
  const seen = new Set<string>();
  for (const member of prep.members) {
    for (const rel of prep.parentsOf.get(member.id) ?? []) {
      const parent = unitOf.get(rel.fromId)!;
      const child = unitOf.get(rel.toId)!;
      const key = `${parent.index}>${child.index}`;
      if (parent === child || seen.has(key)) continue;
      seen.add(key);
      edges.push({ parent, child });
    }
  }
  edges.sort((a, b) => a.parent.index - b.parent.index || a.child.index - b.child.index);

  const sets = new DisjointSet();
  for (const { parent, child } of edges) sets.union(dagreId(parent), dagreId(child));

  const byRoot = new Map<string, Component>();
  for (const unit of units) {
    const root = sets.find(dagreId(unit));
    const component = byRoot.get(root) ?? {
      units: [],
      edges: [],
      memberCount: 0,
      hasFounder: false,
      firstRank: Infinity,
    };
    component.units.push(unit);
    component.memberCount += unit.memberIds.length;
    for (const id of unit.memberIds) {
      component.hasFounder ||= prep.byId.get(id)!.isFounder;
      component.firstRank = Math.min(component.firstRank, prep.rank.get(id)!);
    }
    byRoot.set(root, component);
  }
  for (const edge of edges) byRoot.get(sets.find(dagreId(edge.parent)))!.edges.push(edge);
  return [...byRoot.values()];
}

function orderComponents(
  components: Component[],
  order: ReadonlyMap<string, number> | undefined,
): Component[] {
  const hint = (component: Component) =>
    Math.min(
      ...component.units.flatMap((unit) => unit.memberIds).map((id) => order?.get(id) ?? Infinity),
    );
  return [...components].sort((a, b) => {
    const hintA = hint(a);
    const hintB = hint(b);
    if (hintA !== hintB) return hintA < hintB ? -1 : 1;
    return (
      Number(b.hasFounder) - Number(a.hasFounder) ||
      b.memberCount - a.memberCount ||
      a.firstRank - b.firstRank
    );
  });
}

/** Safety net: keeps units of one row apart even when contradictory data made dagre overlap them. */
function separateRows(units: readonly Unit[], rowOf: ReadonlyMap<number, number>, gap: number) {
  const rows = new Map<number, Unit[]>();
  for (const unit of units) {
    const row = rowOf.get(unit.generation)!;
    rows.set(row, [...(rows.get(row) ?? []), unit]);
  }
  for (const row of rows.values()) {
    row.sort((a, b) => a.left - b.left || a.index - b.index);
    let cursor = -Infinity;
    for (const unit of row) {
      unit.left = Math.max(unit.left, cursor);
      cursor = unit.left + unit.width + gap;
    }
  }
}

/**
 * Moves every unit above its children so that its couple (or card) sits in the middle of the
 * lines that leave it, as far as the neighbours in its row allow. Children never move, so a few
 * passes from the bottom row upwards settle on a result.
 */
function centerParents(
  prep: Prepared,
  { units, unitOf, chainIndex }: Units,
  edges: readonly UnitEdge[],
  rowOf: ReadonlyMap<number, number>,
  config: LayoutConfig,
) {
  const childrenOf = new Map<Unit, Unit[]>();
  for (const { parent, child } of edges) {
    childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), child]);
  }

  const attachX = (child: Unit, parent: Unit) => {
    const member = child.memberIds.find((id) =>
      (prep.parentsOf.get(id) ?? []).some((rel) => unitOf.get(rel.fromId) === parent),
    )!;
    return (
      child.left +
      chainIndex.get(member)! * (config.cardWidth + config.partnerGap) +
      config.cardWidth / 2
    );
  };
  const gapBetween = (a: Unit, b: Unit) =>
    a.component === b.component ? config.nodeSep : config.componentGap;

  const rows = new Map<number, Unit[]>();
  for (const unit of units) {
    const row = rowOf.get(unit.generation)!;
    rows.set(row, [...(rows.get(row) ?? []), unit]);
  }
  for (const row of rows.values()) row.sort((a, b) => a.left - b.left || a.index - b.index);

  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const row of [...rows.keys()].sort((a, b) => b - a)) {
      const inRow = rows.get(row)!;
      inRow.forEach((unit, position) => {
        const below = (childrenOf.get(unit) ?? []).filter(
          (child) => rowOf.get(child.generation)! > row,
        );
        if (below.length === 0) return;

        const xs = below.map((child) => attachX(child, unit));
        const ideal = (Math.min(...xs) + Math.max(...xs)) / 2 - unit.width / 2;
        const previous = inRow[position - 1];
        const next = inRow[position + 1];
        const lowest = previous
          ? previous.left + previous.width + gapBetween(previous, unit)
          : -Infinity;
        const highest = next ? next.left - unit.width - gapBetween(unit, next) : Infinity;
        if (lowest > highest) return;
        const left = Math.min(Math.max(ideal, lowest), highest);
        if (Math.abs(left - unit.left) > 0.01) moved = true;
        unit.left = left;
      });
    }
    if (!moved) break;
  }
}

interface LinkDraft {
  link: Omit<ParentLink, 'points'>;
  start: Point;
  entry: Point;
  /** Bottom edge of the parents' row. */
  bottom: number;
  /** Lines of the same group (one couple or one single parent) share one horizontal run. */
  group: string;
}

/**
 * Draws every parent line as start → down → across → down. All children of one couple share the
 * horizontal run; groups whose runs would overlap get their own height in the gap between the
 * rows, so that two families never look like one.
 */
function routeParentLinks(drafts: readonly LinkDraft[]): ParentLink[] {
  const groups = new Map<string, LinkDraft[]>();
  for (const draft of drafts) {
    groups.set(`${draft.bottom}|${draft.group}`, [
      ...(groups.get(`${draft.bottom}|${draft.group}`) ?? []),
      draft,
    ]);
  }

  const spans = [...groups.entries()].map(([key, members]) => {
    const xs = members.flatMap((draft) => [draft.start.x, draft.entry.x]);
    return {
      key,
      bottom: members[0]!.bottom,
      from: Math.min(...xs),
      to: Math.max(...xs),
      runs: members.some((draft) => draft.entry.x !== draft.start.x),
    };
  });

  const levelOf = new Map<string, { level: number; levels: number }>();
  const rows = new Map<number, typeof spans>();
  for (const span of spans) rows.set(span.bottom, [...(rows.get(span.bottom) ?? []), span]);
  for (const row of rows.values()) {
    const ends: number[] = [];
    for (const span of row
      .filter((candidate) => candidate.runs)
      .sort((a, b) => a.from - b.from || a.to - b.to || compareText(a.key, b.key))) {
      let level = ends.findIndex((end) => end + 8 < span.from);
      if (level === -1) level = ends.length;
      ends[level] = span.to;
      levelOf.set(span.key, { level, levels: 0 });
    }
    for (const span of row) {
      const known = levelOf.get(span.key);
      if (known) known.levels = ends.length;
    }
  }

  return drafts
    .map(({ link, start, entry, bottom, group }) => {
      const placement = levelOf.get(`${bottom}|${group}`);
      const gap = entry.y - bottom;
      const busY =
        placement && gap > 1
          ? bottom + (gap * (placement.level + 1)) / (placement.levels + 1)
          : bottom + gap / 2;
      const points =
        gap > 1
          ? simplifyPolyline([start, { x: start.x, y: busY }, { x: entry.x, y: busY }, entry])
          : [start, entry];
      return { ...link, points };
    })
    .sort((a, b) => compareText(a.id, b.id));
}

function buildLinks(
  prep: Prepared,
  { unitOf, chainIndex }: Units,
  cards: ReadonlyMap<string, PlacedCard>,
) {
  const partnerPairs = new Set(
    prep.partnerships.map((rel) => [rel.fromId, rel.toId].sort().join('|')),
  );

  const partnerLinks: PartnerLink[] = prep.partnerships.map((rel) => {
    const [first, second] = [cards.get(rel.fromId)!, cards.get(rel.toId)!].sort(
      (a, b) => a.x - b.x,
    ) as [PlacedCard, PlacedCard];
    const adjacent = Math.abs(chainIndex.get(rel.fromId)! - chainIndex.get(rel.toId)!) === 1;
    const middle = first.y + first.height / 2;
    const bottom = first.y + first.height;
    const centre = (card: PlacedCard) => card.x + card.width / 2;
    const points: Point[] = adjacent
      ? [
          { x: first.x + first.width, y: middle },
          { x: second.x, y: middle },
        ]
      : [
          { x: centre(first), y: bottom },
          { x: centre(first), y: bottom + 18 },
          { x: centre(second), y: bottom + 18 },
          { x: centre(second), y: bottom },
        ];
    return {
      id: rel.id,
      memberIds: [first.memberId, second.memberId],
      status: rel.partnerStatus,
      adjacent,
      points,
    };
  });

  const drafts: LinkDraft[] = [];
  for (const child of prep.members) {
    const target = cards.get(child.id)!;
    const entry = { x: target.x + target.width / 2, y: target.y };
    const parents = [...(prep.parentsOf.get(child.id) ?? [])].sort(
      (a, b) =>
        unitOf.get(a.fromId)!.index - unitOf.get(b.fromId)!.index ||
        chainIndex.get(a.fromId)! - chainIndex.get(b.fromId)!,
    );

    for (let index = 0; index < parents.length; index++) {
      const rel = parents[index]!;
      const next = parents[index + 1];
      const couple =
        next !== undefined &&
        unitOf.get(next.fromId) === unitOf.get(rel.fromId) &&
        chainIndex.get(next.fromId) === chainIndex.get(rel.fromId)! + 1 &&
        rel.parentalType === next.parentalType &&
        partnerPairs.has([rel.fromId, next.fromId].sort().join('|'));
      const group = couple ? [rel, next] : [rel];
      if (couple) index++;

      const sources = group.map((link) => cards.get(link.fromId)!);
      const first = sources[0]!;
      const last = sources[sources.length - 1]!;
      drafts.push({
        link: {
          id: `${child.id}<${group.map((link) => link.fromId).join('+')}`,
          childId: child.id,
          parentIds: group.map((link) => link.fromId),
          relationshipIds: group.map((link) => link.id),
          parentalType: rel.parentalType,
          viaJunction: couple,
        },
        start: couple
          ? { x: (first.x + first.width + last.x) / 2, y: first.y + first.height / 2 }
          : { x: first.x + first.width / 2, y: first.y + first.height },
        entry,
        bottom: first.y + first.height,
        group: group.map((link) => link.fromId).join('+'),
      });
    }
  }
  const parentLinks = routeParentLinks(drafts);

  partnerLinks.sort((a, b) => compareText(a.id, b.id));
  return { partnerLinks, parentLinks };
}

/**
 * Lays a family out as rows of generations. Partners form one unit (a chain of cards drawn side
 * by side) that dagre places as a single node; children are centred below their parents' unit and
 * disconnected groups are placed next to each other. The result only depends on the data, not on
 * the order of the input arrays.
 */
export function layoutTree(
  members: readonly FamilyMember[],
  relationships: readonly Relationship[],
  options: LayoutOptions = {},
): TreeLayout {
  const { order, ...overrides } = options;
  const config: LayoutConfig = { ...DEFAULT_LAYOUT_CONFIG, ...overrides };
  const prep = prepare(members, relationships);
  if (prep.members.length === 0) {
    return { config, cards: [], partnerLinks: [], parentLinks: [], bounds: unionBounds([]) };
  }

  const structure = buildUnits(prep, config);
  orientCouples(prep, structure);
  const rowOf = new Map<number, number>();
  [...new Set(structure.units.map((unit) => unit.generation))]
    .sort((a, b) => a - b)
    .forEach((generation, row) => rowOf.set(generation, row));

  const components = orderComponents(buildComponents(prep, structure), order);
  let cursor = 0;
  components.forEach((component, componentIndex) => {
    const lefts = layoutComponent(
      component.units,
      component.edges,
      forestOrder(prep, structure, component),
      config,
    );
    let width = 0;
    for (const unit of component.units) {
      unit.component = componentIndex;
      unit.left = cursor + lefts.get(unit)!;
      width = Math.max(width, lefts.get(unit)! + unit.width);
    }
    cursor += width + config.componentGap;
  });
  separateRows(structure.units, rowOf, config.nodeSep);
  centerParents(
    prep,
    structure,
    components.flatMap((component) => component.edges),
    rowOf,
    config,
  );

  const leftmost = Math.min(...structure.units.map((unit) => unit.left));
  for (const unit of structure.units) unit.left -= leftmost;

  const cards = new Map<string, PlacedCard>();
  for (const unit of structure.units) {
    const row = rowOf.get(unit.generation)!;
    unit.memberIds.forEach((memberId, index) => {
      cards.set(memberId, {
        memberId,
        generation: prep.byId.get(memberId)!.generation,
        row,
        x: unit.left + index * (config.cardWidth + config.partnerGap),
        y: row * (config.cardHeight + config.rankSep),
        width: config.cardWidth,
        height: config.cardHeight,
      });
    });
  }

  const { partnerLinks, parentLinks } = buildLinks(prep, structure, cards);
  const placed = [...cards.values()].sort(
    (a, b) => a.y - b.y || a.x - b.x || compareText(a.memberId, b.memberId),
  );
  const bounds = unionBounds(
    placed,
    [...partnerLinks, ...parentLinks].flatMap((link) => link.points),
  );
  return { config, cards: placed, partnerLinks, parentLinks, bounds };
}

/** The part of a layout that belongs to the given members. Nothing moves, links to others vanish. */
export function subsetLayout(layout: TreeLayout, memberIds: ReadonlySet<string>): TreeLayout {
  const cards = layout.cards.filter((card) => memberIds.has(card.memberId));
  const partnerLinks = layout.partnerLinks.filter((link) =>
    link.memberIds.every((id) => memberIds.has(id)),
  );
  const parentLinks = layout.parentLinks.filter(
    (link) => memberIds.has(link.childId) && link.parentIds.every((id) => memberIds.has(id)),
  );
  const bounds = unionBounds(
    cards,
    [...partnerLinks, ...parentLinks].flatMap((link) => link.points),
  );
  return { ...layout, cards, partnerLinks, parentLinks, bounds };
}
