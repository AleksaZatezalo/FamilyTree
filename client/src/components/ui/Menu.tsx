import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface MenuItem {
  id: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  disabled?: boolean;
  onSelect: () => void;
}

interface MenuProps {
  /** The button that opened the menu; the menu is placed below it and focus returns to it. */
  anchor: HTMLElement;
  label: string;
  items: MenuItem[];
  onClose: () => void;
  align?: 'start' | 'end';
}

/** A small popup menu in a portal, so that it is never clipped or covered by the page. */
export function Menu({ anchor, label, items, onClose, align = 'start' }: MenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  const dismiss = useEffectEvent(() => onClose());
  const close = (restoreFocus: boolean) => {
    onClose();
    if (restoreFocus) anchor.focus();
  };

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const rect = anchor.getBoundingClientRect();
    const width = menu.offsetWidth;
    const left = align === 'end' ? rect.right - width : rect.left;
    menu.style.top = `${rect.bottom + 6}px`;
    menu.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
  }, [anchor, align]);

  useEffect(() => {
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuRef.current?.contains(target) || anchor.contains(target)) return;
      dismiss();
    };
    const onViewportChange = () => dismiss();
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('wheel', onViewportChange, { passive: true });
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('blur', onViewportChange);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('wheel', onViewportChange);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('blur', onViewportChange);
    };
  }, [anchor]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])'),
    );
    const index = buttons.indexOf(document.activeElement as HTMLElement);
    const move = (target: number) => {
      event.preventDefault();
      buttons[(target + buttons.length) % buttons.length]?.focus();
    };
    switch (event.key) {
      case 'ArrowDown':
        move(index + 1);
        break;
      case 'ArrowUp':
        move(index - 1);
        break;
      case 'Home':
        move(0);
        break;
      case 'End':
        move(buttons.length - 1);
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        close(true);
        break;
      case 'Tab':
        close(false);
        break;
    }
  };

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="fixed z-[90] min-w-48 rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          tabIndex={-1}
          disabled={item.disabled}
          onClick={(event) => {
            event.stopPropagation();
            close(true);
            item.onSelect();
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 focus:bg-slate-100 focus:outline-none disabled:opacity-50"
        >
          {item.icon && <span className="text-slate-400">{item.icon}</span>}
          <span>
            <span className="block font-medium">{item.label}</span>
            {item.description && (
              <span className="block text-xs text-slate-500">{item.description}</span>
            )}
          </span>
        </button>
      ))}
    </div>,
    document.body,
  );
}
