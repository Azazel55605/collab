import { toast } from 'sonner';

import { useChatCardStore } from '../store/chatCardStore';
import { useConversationNavigation } from '../store/conversationNavigation';
import { useServerStore } from '../store/serverStore';
import { useUiStore } from '../store/uiStore';
import { useVaultStore } from '../store/vaultStore';
import type { KanbanMessageSource } from '../types/kanban';
import { hostedVaultMeta, type VaultMeta } from '../types/vault';

import { documentVaultIdentity } from './documentPaneContext';

export function chatCardVaults() {
  const { vault, recentVaults } = useVaultStore.getState();
  const choices = new Map<string, VaultMeta>();
  for (const entry of recentVaults.filter((v) => v.kind !== 'hosted'))
    choices.set(documentVaultIdentity(entry)!, entry);
  for (const [url, conn] of Object.entries(useServerStore.getState().connections)) {
    if (!conn.status.connected) continue;
    for (const entry of conn.hostedVaults) {
      const hosted = hostedVaultMeta(url, entry);
      choices.set(documentVaultIdentity(hosted)!, hosted);
    }
  }
  if (vault) choices.set(documentVaultIdentity(vault)!, vault);
  return choices;
}
export async function openCardVault(vault: VaultMeta) {
  const store = useVaultStore.getState();
  if (documentVaultIdentity(vault) === documentVaultIdentity(store.vault)) return;
  if (vault.kind === 'hosted') await store.openHostedVault(vault);
  else await store.openVault(vault.path);
  if (documentVaultIdentity(useVaultStore.getState().vault) !== documentVaultIdentity(vault))
    throw new Error('The vault could not be opened.');
}
export async function openCardSource(source: KanbanMessageSource) {
  try {
    if (source.kind === 'conversation') {
      const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
      if (
        !uuid.test(source.conversationId) ||
        !uuid.test(source.messageId) ||
        !/^\d{1,19}$/.test(source.sequence)
      )
        throw new Error('The board contains an invalid source message link.');
      const status = useServerStore.getState().connections[source.serverUrl]?.status;
      if (!status?.connected || !status.user)
        throw new Error('Sign in to the source server to open this message.');
      useConversationNavigation.getState().open({
        serverUrl: source.serverUrl,
        accountId: status.user.id,
        conversationId: source.conversationId,
        message: { id: source.messageId, sequence: source.sequence },
      });
      useUiStore.getState().setActiveView('chats');
    } else {
      const vault = [...chatCardVaults().values()].find((v) =>
        v.kind === 'hosted'
          ? v.serverUrl === source.serverUrl && v.hostedVaultId === source.vaultId
          : !source.serverUrl && v.id === source.vaultId,
      );
      if (!vault) throw new Error('The source vault is unavailable to this account.');
      await openCardVault(vault);
      useChatCardStore.setState({
        vaultMessage: { scope: documentVaultIdentity(vault)!, id: source.messageId },
      });
      useUiStore.getState().setCollabTab('chat');
      useUiStore.getState().openVaultSidebar('collab', true);
    }
  } catch (reason) {
    toast.error(String(reason));
  }
}
