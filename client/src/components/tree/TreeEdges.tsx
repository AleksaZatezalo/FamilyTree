import { BaseEdge } from '@xyflow/react';
import type { EdgeProps } from '@xyflow/react';
import { roundedPolylinePath } from '../../lib/geometry';
import type { LineageEdge, PartnerEdge } from './types';

const ACTIVE = '#059669';

/** The short line between two partners: solid when married, dashed otherwise. */
export function PartnerLine({ id, data }: EdgeProps<PartnerEdge>) {
  if (!data) return null;
  return (
    <BaseEdge
      id={id}
      path={roundedPolylinePath(data.points, 8)}
      interactionWidth={0}
      style={{
        stroke: data.active ? ACTIVE : '#94a3b8',
        strokeWidth: 2,
        strokeDasharray: data.status === 'MARRIED' ? undefined : '6 5',
      }}
    />
  );
}

/** A parent-to-child connector, drawn along the polyline computed by the layout. */
export function LineageLine({ id, data }: EdgeProps<LineageEdge>) {
  if (!data) return null;
  const solid = data.parentalType === null || data.parentalType === 'BIOLOGICAL';
  return (
    <BaseEdge
      id={id}
      path={roundedPolylinePath(data.points, 10)}
      interactionWidth={0}
      style={{
        stroke: data.active ? ACTIVE : '#64748b',
        strokeWidth: data.active ? 2.5 : 2,
        strokeDasharray: solid ? undefined : '7 5',
      }}
    />
  );
}
