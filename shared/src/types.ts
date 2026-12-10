import type { Gender, ParentalType, PartnerStatus, RelationshipType } from './enums';

/** Calendar dates are `YYYY-MM-DD` strings, timestamps are ISO 8601 strings. */
export interface Member {
  id: string;
  familyId: string;
  firstName: string;
  lastName: string | null;
  maidenName: string | null;
  gender: Gender;
  birthDate: string | null;
  birthYear: number | null;
  birthPlace: string | null;
  deathDate: string | null;
  deathYear: number | null;
  deathPlace: string | null;
  isLiving: boolean;
  notes: string | null;
  /** The member created together with the family. */
  isFounder: boolean;
  /** Stand-in for an unknown parent; turns into a regular member as soon as it is edited. */
  isPlaceholder: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A member plus its computed generation (1 = top-most ancestors; spouses share their partner's). */
export interface FamilyMember extends Member {
  generation: number;
}

/**
 * `PARENT_CHILD`: `fromId` is the parent, `toId` the child.
 * `PARTNERSHIP`: unordered pair, stored with `fromId < toId`.
 */
export interface Relationship {
  id: string;
  familyId: string;
  type: RelationshipType;
  fromId: string;
  toId: string;
  /** Only for `PARENT_CHILD`. */
  parentalType: ParentalType | null;
  /** Only for `PARTNERSHIP`. */
  partnerStatus: PartnerStatus | null;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FamilySummary {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface FamilyDetail extends FamilySummary {
  members: FamilyMember[];
  relationships: Relationship[];
  /** Number of distinct generations (highest generation number). */
  generationCount: number;
}

export interface LinkedMember {
  member: FamilyMember;
  relationship: Relationship;
}

export interface SiblingMember {
  member: FamilyMember;
  /** True when only some parents are shared. */
  half: boolean;
}

export interface MemberProfile {
  member: FamilyMember;
  relatives: {
    parents: LinkedMember[];
    children: LinkedMember[];
    partners: LinkedMember[];
    siblings: SiblingMember[];
    grandparents: FamilyMember[];
    grandchildren: FamilyMember[];
    /** Siblings of parents. */
    auntsUncles: FamilyMember[];
    /** Children of siblings. */
    niecesNephews: FamilyMember[];
    /** Children of aunts and uncles. */
    cousins: FamilyMember[];
  };
}

export interface AddMemberResult {
  member: Member;
  /** Relationships created together with the member. */
  relationships: Relationship[];
  /** Placeholder parents created to keep siblings connected. */
  placeholderMembers: Member[];
}

export interface FamilyExportJson {
  format: 'familytree-export';
  version: 1;
  exportedAt: string;
  family: {
    id: string;
    name: string;
    description: string | null;
    createdAt: string;
    updatedAt: string;
  };
  members: Member[];
  relationships: Relationship[];
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  database: 'up' | 'down';
  uptimeSeconds: number;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: { path: string; message: string }[];
  };
}
