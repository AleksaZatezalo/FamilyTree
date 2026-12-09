import { createContext, useContext } from 'react';
import type { AddRelationType } from '@familytree/shared';

export interface TreeActions {
  onSelect: (memberId: string) => void;
  onAddRelative: (memberId: string, type: AddRelationType) => void;
}

const TreeActionsContext = createContext<TreeActions | null>(null);

export const TreeActionsProvider = TreeActionsContext.Provider;

export function useTreeActions(): TreeActions {
  const actions = useContext(TreeActionsContext);
  if (!actions) throw new Error('Tree components must be rendered inside <TreeCanvas>');
  return actions;
}
