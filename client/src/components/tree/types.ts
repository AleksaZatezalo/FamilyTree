import type { Edge, Node } from '@xyflow/react';
import type { FamilyMember, ParentalType, PartnerStatus } from '@familytree/shared';
import type { Point } from '../../lib/geometry';

export type MemberNodeData = { member: FamilyMember };
export type MemberNode = Node<MemberNodeData, 'member'>;

export type PartnerEdgeData = { points: Point[]; status: PartnerStatus | null; active: boolean };
export type PartnerEdge = Edge<PartnerEdgeData, 'partner'>;

export type LineageEdgeData = {
  points: Point[];
  parentalType: ParentalType | null;
  active: boolean;
};
export type LineageEdge = Edge<LineageEdgeData, 'lineage'>;

export type TreeEdge = PartnerEdge | LineageEdge;

/** Asks the canvas to bring a member into view. A new `nonce` repeats the request. */
export interface FocusRequest {
  memberId: string;
  nonce: number;
}
