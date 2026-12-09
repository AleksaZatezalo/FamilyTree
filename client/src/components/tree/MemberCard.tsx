import { useState } from 'react';
import type { FocusEvent } from 'react';
import { Handle, Position, useReactFlow, useReactFlowStoreApi } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { displayName, initials, lifespanLabel } from '@familytree/shared';
import { RELATION_LABELS, RELATION_MENU_ORDER } from '../../lib/labels';
import { motionDuration } from '../../lib/motion';
import { GENDER_COLORS } from '../../lib/palette';
import { Menu } from '../ui/Menu';
import { PlusIcon } from '../ui/icons';
import { useTreeActions } from './TreeActions';
import type { MemberNode } from './types';

const hidden = { opacity: 0, pointerEvents: 'none' } as const;

function isKeyboardFocus(element: HTMLElement): boolean {
  try {
    return element.matches(':focus-visible');
  } catch {
    return false;
  }
}

/** One person: a card with avatar, name, life span and generation, and a "+" menu for relatives. */
export function MemberCard({
  data,
  selected,
  positionAbsoluteX,
  positionAbsoluteY,
  width = 0,
  height = 0,
}: NodeProps<MemberNode>) {
  const { member } = data;
  const actions = useTreeActions();
  const flow = useReactFlow();
  const store = useReactFlowStoreApi();
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const colors = GENDER_COLORS[member.gender];
  const name = displayName(member);
  const lifespan = member.isPlaceholder ? '' : lifespanLabel(member);

  /** Tabbing to a card that is out of view brings it into view. */
  const revealOnKeyboardFocus = (event: FocusEvent<HTMLElement>) => {
    if (!isKeyboardFocus(event.currentTarget)) return;
    const {
      transform: [x, y, zoom],
      width: viewWidth,
      height: viewHeight,
    } = store.viewportStore.getState();
    const margin = 24;
    const left = positionAbsoluteX * zoom + x;
    const top = positionAbsoluteY * zoom + y;
    const visible =
      left >= margin &&
      top >= margin &&
      left + width * zoom <= viewWidth - margin &&
      top + height * zoom <= viewHeight - margin;
    if (!visible) {
      void flow.setCenter(positionAbsoluteX + width / 2, positionAbsoluteY + height / 2, {
        zoom,
        duration: motionDuration(200),
      });
    }
  };

  const border = selected
    ? 'border-emerald-500 ring-2 ring-emerald-500/40 shadow-md'
    : 'border-slate-200 hover:shadow-md';

  return (
    <div
      className={`relative h-full w-full rounded-xl border bg-white shadow-sm transition-shadow ${border} ${
        member.isPlaceholder ? 'border-dashed bg-slate-50' : ''
      }`}
      // React Flow switches pointer events off for nodes that are neither draggable nor selectable.
      style={{ borderLeftWidth: 4, borderLeftColor: colors.accent, pointerEvents: 'auto' }}
    >
      <button
        type="button"
        onClick={() => actions.onSelect(member.id)}
        onFocus={revealOnKeyboardFocus}
        aria-current={selected ? 'true' : undefined}
        className="absolute inset-0 flex cursor-pointer items-center gap-3 rounded-[inherit] pr-10 pl-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
          style={{ backgroundColor: colors.tint, color: colors.text }}
        >
          {member.isPlaceholder ? '?' : initials(member)}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={`block truncate text-sm font-semibold ${
              member.isPlaceholder ? 'text-slate-500 italic' : 'text-slate-900'
            }`}
            title={name}
          >
            {name}
          </span>{' '}
          <span className="block truncate text-xs text-slate-500">{lifespan || '\u00a0'}</span>{' '}
          <span className="sr-only">Generation {member.generation}</span>
        </span>
      </button>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1.5 right-2 rounded-full bg-slate-100 px-1.5 text-[10px] leading-4 font-medium text-slate-500"
      >
        Gen {member.generation}
      </span>

      <button
        type="button"
        aria-label={`Add relative to ${name}`}
        aria-haspopup="menu"
        aria-expanded={menuAnchor !== null}
        onClick={(event) => {
          event.stopPropagation();
          const button = event.currentTarget;
          setMenuAnchor((current) => (current ? null : button));
        }}
        className="nodrag nopan absolute right-2 bottom-2 flex size-6 cursor-pointer items-center justify-center rounded-full border border-slate-300 bg-white text-slate-500 shadow-sm hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        <PlusIcon className="size-3.5" />
      </button>

      {menuAnchor && (
        <Menu
          anchor={menuAnchor}
          label={`Add relative to ${name}`}
          align="end"
          onClose={() => setMenuAnchor(null)}
          items={RELATION_MENU_ORDER.map((type) => ({
            id: type,
            label: `Add ${RELATION_LABELS[type].toLowerCase()}`,
            onSelect: () => actions.onAddRelative(member.id, type),
          }))}
        />
      )}

      <Handle type="target" position={Position.Top} isConnectable={false} style={hidden} />
      <Handle type="source" position={Position.Bottom} isConnectable={false} style={hidden} />
    </div>
  );
}
