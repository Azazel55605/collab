import { createContext } from 'react';

import type { KanbanMessageSource } from '../../types/kanban';

export const ConversationCardAction = createContext<
  ((source: KanbanMessageSource, text: string) => void) | null
>(null);
