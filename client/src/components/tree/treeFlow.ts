import { Position } from '@xyflow/react';
import type { FamilyMember } from '@familytree/shared';
import type { TreeLayout } from '../../lib/layout';
import type { LineageEdge, MemberNode, PartnerEdge } from './types';

export interface TreeFlow {
  nodes: MemberNode[];
  edges: (PartnerEdge | LineageEdge)[];
}

/** Turns a computed layout into React Flow nodes and edges; nothing in the tree can be moved. */
export function buildFlow(
  layout: TreeLayout,
  members: ReadonlyMap<string, FamilyMember>,
  selectedId: string | null,
): TreeFlow {
  const nodes: MemberNode[] = [];
  for (const card of layout.cards) {
    const member = members.get(card.memberId);
    if (!member) continue;
    nodes.push({
      id: member.id,
      type: 'member',
      position: { x: card.x, y: card.y },
      width: card.width,
      height: card.height,
      // The size is known up front, so React Flow need not measure anything to draw the lines.
      measured: { width: card.width, height: card.height },
      handles: [
        { type: 'target', position: Position.Top, x: card.width / 2, y: 0, width: 1, height: 1 },
        {
          type: 'source',
          position: Position.Bottom,
          x: card.width / 2,
          y: card.height,
          width: 1,
          height: 1,
        },
      ],
      data: { member },
      selected: member.id === selectedId,
      draggable: false,
      selectable: false,
      connectable: false,
      focusable: false,
      deletable: false,
    });
  }

  const shown = new Set(nodes.map((node) => node.id));
  const partnerEdges: PartnerEdge[] = layout.partnerLinks
    .filter((link) => link.memberIds.every((id) => shown.has(id)))
    .map((link) => ({
      id: `partner:${link.id}`,
      type: 'partner',
      source: link.memberIds[0],
      target: link.memberIds[1],
      data: {
        points: link.points,
        status: link.status,
        active: selectedId !== null && link.memberIds.includes(selectedId),
      },
      selectable: false,
      focusable: false,
      deletable: false,
    }));

  const lineageEdges: LineageEdge[] = layout.parentLinks
    .filter((link) => shown.has(link.childId) && link.parentIds.every((id) => shown.has(id)))
    .map((link) => ({
      id: `lineage:${link.id}`,
      type: 'lineage',
      source: link.parentIds[0]!,
      target: link.childId,
      data: {
        points: link.points,
        parentalType: link.parentalType,
        active:
          selectedId !== null &&
          (link.childId === selectedId || link.parentIds.includes(selectedId)),
      },
      selectable: false,
      focusable: false,
      deletable: false,
    }));

  return { nodes, edges: [...lineageEdges, ...partnerEdges] };
}
