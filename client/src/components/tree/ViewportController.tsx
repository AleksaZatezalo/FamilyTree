import { useEffect, useEffectEvent } from 'react';
import { useNodesInitialized, useReactFlow } from '@xyflow/react';
import type { TreeLayout } from '../../lib/layout';
import { motionDuration } from '../../lib/motion';
import type { FocusRequest } from './types';

interface ViewportControllerProps {
  layout: TreeLayout;
  focusRequest: FocusRequest | null;
  onFocusHandled: (request: FocusRequest) => void;
}

/** Lives inside <ReactFlow>: centres the view on a requested member. */
export function ViewportController({
  layout,
  focusRequest,
  onFocusHandled,
}: ViewportControllerProps) {
  const { setCenter, getZoom } = useReactFlow();
  const initialized = useNodesInitialized();
  const handled = useEffectEvent(onFocusHandled);

  useEffect(() => {
    if (!focusRequest || !initialized) return;
    const card = layout.cards.find((candidate) => candidate.memberId === focusRequest.memberId);
    if (!card) return;

    // Wait for the layout of the page (e.g. the profile panel opening) to settle first.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        void setCenter(card.x + card.width / 2, card.y + card.height / 2, {
          zoom: Math.min(1.25, Math.max(getZoom(), 0.8)),
          duration: motionDuration(300),
        });
        handled(focusRequest);
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusRequest, initialized, layout, setCenter, getZoom]);

  return null;
}
