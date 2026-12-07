import { create } from 'zustand';

import type { KanbanMessageSource } from '../types/kanban';

export interface ChatCardDraft {
  source: KanbanMessageSource;
  title: string;
  target?: { scope: string; board: string };
}
export const useChatCardStore = create<{
  draft: ChatCardDraft | null;
  vaultMessage: { scope: string; id: string } | null;
}>(() => ({ draft: null, vaultMessage: null }));
export function draftChatCard(source: KanbanMessageSource, text: string) {
  useChatCardStore.setState({ draft: { source, title: text.trim().split('\n')[0].slice(0, 200) } });
}
