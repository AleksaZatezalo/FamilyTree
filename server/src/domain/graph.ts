import type { ParentalType, RelationshipType } from '@familytree/shared';

export interface GraphMemberInput {
  id: string;
  isFounder: boolean;
  createdAt: string | Date;
}

export interface GraphRelationshipInput {
  type: RelationshipType;
  fromId: string;
  toId: string;
  parentalType: ParentalType | null;
}

export interface Relatives {
  parents: string[];
  children: string[];
  partners: string[];
  siblings: { id: string; half: boolean }[];
  grandparents: string[];
  grandchildren: string[];
  auntsUncles: string[];
  niecesNephews: string[];
  cousins: string[];
}

/** Step and foster parents are shown as parents, but do not create sibling/cousin/... links. */
const KIN_PARENTAL_TYPES: ReadonlySet<ParentalType | null> = new Set(['BIOLOGICAL', 'ADOPTIVE']);

const compareIds = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const toTime = (value: string | Date) => new Date(value).getTime();
const unique = (ids: Iterable<string>, exclude: ReadonlySet<string>) =>
  [...new Set(ids)].filter((id) => !exclude.has(id));

/**
 * In-memory view of one family's members and relationships. All derived data (generations,
 * siblings, cousins, ...) is computed from the two stored primitives: parent→child links and
 * partnerships.
 */
export class FamilyGraph {
  private readonly order: string[];
  private readonly parents = new Map<string, string[]>();
  private readonly children = new Map<string, string[]>();
  private readonly kinParents = new Map<string, string[]>();
  private readonly kinChildren = new Map<string, string[]>();
  private readonly partners = new Map<string, string[]>();

  constructor(members: GraphMemberInput[], relationships: GraphRelationshipInput[]) {
    // Founder first, then oldest first; ids break ties so the result is deterministic.
    this.order = [...members]
      .sort(
        (a, b) =>
          Number(b.isFounder) - Number(a.isFounder) ||
          toTime(a.createdAt) - toTime(b.createdAt) ||
          compareIds(a.id, b.id),
      )
      .map((member) => member.id);

    for (const id of this.order) {
      for (const map of [
        this.parents,
        this.children,
        this.kinParents,
        this.kinChildren,
        this.partners,
      ]) {
        map.set(id, []);
      }
    }

    for (const rel of relationships) {
      if (rel.fromId === rel.toId || !this.parents.has(rel.fromId) || !this.parents.has(rel.toId)) {
        continue;
      }
      if (rel.type === 'PARENT_CHILD') {
        this.parents.get(rel.toId)!.push(rel.fromId);
        this.children.get(rel.fromId)!.push(rel.toId);
        if (KIN_PARENTAL_TYPES.has(rel.parentalType)) {
          this.kinParents.get(rel.toId)!.push(rel.fromId);
          this.kinChildren.get(rel.fromId)!.push(rel.toId);
        }
      } else {
        this.partners.get(rel.fromId)!.push(rel.toId);
        this.partners.get(rel.toId)!.push(rel.fromId);
      }
    }

    for (const map of [
      this.parents,
      this.children,
      this.kinParents,
      this.kinChildren,
      this.partners,
    ]) {
      for (const list of map.values()) list.sort(compareIds);
    }
  }

  get size(): number {
    return this.order.length;
  }

  has(id: string): boolean {
    return this.parents.has(id);
  }

  parentsOf(id: string): string[] {
    return this.parents.get(id) ?? [];
  }

  childrenOf(id: string): string[] {
    return this.children.get(id) ?? [];
  }

  partnersOf(id: string): string[] {
    return this.partners.get(id) ?? [];
  }

  /** True when `ancestorId` is a direct or indirect parent of `personId`. */
  isAncestorOf(ancestorId: string, personId: string): boolean {
    const seen = new Set<string>();
    const stack = [...this.parentsOf(personId)];
    while (stack.length > 0) {
      const current = stack.pop()!;
      if (current === ancestorId) return true;
      if (seen.has(current)) continue;
      seen.add(current);
      stack.push(...this.parentsOf(current));
    }
    return false;
  }

  /** Whether linking `parentId` → `childId` would make somebody their own ancestor. */
  wouldCreateCycle(parentId: string, childId: string): boolean {
    return parentId === childId || this.isAncestorOf(childId, parentId);
  }

  /**
   * Generation per member. Moving to a parent is one generation up, to a child one down and to a
   * partner no change; this is walked outwards from the founder (then from any member that is not
   * connected to it). Each connected group is then shifted so that its top-most ancestor is
   * generation 1. If the data contradicts itself the first path found wins.
   */
  generations(): Map<string, number> {
    const result = new Map<string, number>();
    const level = new Map<string, number>();

    for (const start of this.order) {
      if (level.has(start)) continue;
      level.set(start, 0);
      const queue = [start];
      let lowest = 0;

      for (let index = 0; index < queue.length; index++) {
        const current = queue[index]!;
        const currentLevel = level.get(current)!;
        lowest = Math.min(lowest, currentLevel);
        const neighbours: [string, number][] = [
          ...this.parentsOf(current).map((id): [string, number] => [id, -1]),
          ...this.childrenOf(current).map((id): [string, number] => [id, 1]),
          ...this.partnersOf(current).map((id): [string, number] => [id, 0]),
        ];
        for (const [next, delta] of neighbours) {
          if (!level.has(next)) {
            level.set(next, currentLevel + delta);
            queue.push(next);
          }
        }
      }

      for (const id of queue) result.set(id, level.get(id)! - lowest + 1);
    }

    return result;
  }

  /** Siblings through shared biological or adoptive parents; `half` when not all parents are shared. */
  siblingsOf(id: string): { id: string; half: boolean }[] {
    const own = this.kinParents.get(id) ?? [];
    const candidates = new Set<string>();
    for (const parent of own) {
      for (const child of this.kinChildren.get(parent) ?? []) {
        if (child !== id) candidates.add(child);
      }
    }
    return [...candidates].sort(compareIds).map((siblingId) => {
      const theirs = this.kinParents.get(siblingId) ?? [];
      const half = !(
        own.length === theirs.length && own.every((parent) => theirs.includes(parent))
      );
      return { id: siblingId, half };
    });
  }

  relativesOf(id: string): Relatives {
    const self = new Set([id]);
    const kinParents = this.kinParents.get(id) ?? [];
    const kinChildren = this.kinChildren.get(id) ?? [];
    const siblings = this.siblingsOf(id);

    const grandparents = unique(
      kinParents.flatMap((parent) => this.kinParents.get(parent) ?? []),
      self,
    );
    const grandchildren = unique(
      kinChildren.flatMap((child) => this.kinChildren.get(child) ?? []),
      self,
    );
    const auntsUncles = unique(
      kinParents.flatMap((parent) => this.siblingsOf(parent).map((sibling) => sibling.id)),
      new Set([id, ...kinParents]),
    );
    const niecesNephews = unique(
      siblings.flatMap((sibling) => this.kinChildren.get(sibling.id) ?? []),
      self,
    );
    const cousins = unique(
      auntsUncles.flatMap((relative) => this.kinChildren.get(relative) ?? []),
      new Set([id, ...siblings.map((sibling) => sibling.id)]),
    );

    return {
      parents: this.parentsOf(id),
      children: this.childrenOf(id),
      partners: this.partnersOf(id),
      siblings,
      grandparents,
      grandchildren,
      auntsUncles,
      niecesNephews,
      cousins,
    };
  }
}
