import { useMemo } from 'react';
import { Background, BackgroundVariant, Controls, MiniMap, ReactFlow } from '@xyflow/react';
import type { Node } from '@xyflow/react';
import type { AddRelationType, FamilyMember } from '@familytree/shared';
import type { TreeLayout } from '../../lib/layout';
import { GENDER_COLORS } from '../../lib/palette';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/Feedback';
import { MemberCard } from './MemberCard';
import { TreeActionsProvider } from './TreeActions';
import { LineageLine, PartnerLine } from './TreeEdges';
import { ViewportController } from './ViewportController';
import { buildFlow } from './treeFlow';
import type { FocusRequest, MemberNodeData } from './types';

const FIT_VIEW_OPTIONS = { padding: '8%', maxZoom: 1 } as const;

const nodeTypes = { member: MemberCard };
const edgeTypes = { partner: PartnerLine, lineage: LineageLine };

const isMemberData = (data: Record<string, unknown>): data is MemberNodeData => 'member' in data;

const minimapColor = (node: Node) =>
  isMemberData(node.data) ? GENDER_COLORS[node.data.member.gender].accent : '#cbd5e1';

export interface TreeCanvasProps {
  /** Positions of everything that is shown, as computed by `layoutTree`. */
  layout: TreeLayout;
  /** The members of the layout by id. */
  members: ReadonlyMap<string, FamilyMember>;
  selectedId: string | null;
  focusRequest: FocusRequest | null;
  onFocusHandled: (request: FocusRequest) => void;
  /** The view is fitted to the whole tree again whenever this changes. */
  fitKey: string;
  onSelect: (memberId: string) => void;
  onAddRelative: (memberId: string, type: AddRelationType) => void;
  /** Offered when there is nobody in the tree yet. */
  onAddFirstMember: () => void;
}

export function TreeCanvas({
  layout,
  members,
  selectedId,
  focusRequest,
  onFocusHandled,
  fitKey,
  onSelect,
  onAddRelative,
  onAddFirstMember,
}: TreeCanvasProps) {
  const flow = useMemo(() => buildFlow(layout, members, selectedId), [layout, members, selectedId]);
  const actions = useMemo(() => ({ onSelect, onAddRelative }), [onSelect, onAddRelative]);

  if (flow.nodes.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <EmptyState
          icon="🌱"
          title="This tree is empty"
          description="Start with one person; relatives can be added to them afterwards."
          action={
            <Button variant="primary" onClick={onAddFirstMember}>
              Add the first member
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <TreeActionsProvider value={actions}>
      <ReactFlow
        // Starting afresh makes React Flow fit the whole tree once it is ready to measure it.
        key={fitKey}
        fitView
        fitViewOptions={FIT_VIEW_OPTIONS}
        nodes={flow.nodes}
        edges={flow.edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        deleteKeyCode={null}
        selectionKeyCode={null}
        multiSelectionKeyCode={null}
        zoomOnDoubleClick={false}
        minZoom={0.1}
        maxZoom={1.75}
        aria-label="Family tree"
        className="bg-slate-50"
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} color="#cbd5e1" />
        <Controls showInteractive={false} fitViewOptions={FIT_VIEW_OPTIONS} />
        <MiniMap
          pannable
          zoomable
          ariaLabel="Overview of the family tree"
          nodeColor={minimapColor}
          nodeStrokeColor="#ffffff"
          maskColor="rgba(241, 245, 249, 0.7)"
          className="hidden! sm:block!"
        />
        <ViewportController
          layout={layout}
          focusRequest={focusRequest}
          onFocusHandled={onFocusHandled}
        />
      </ReactFlow>
    </TreeActionsProvider>
  );
}
