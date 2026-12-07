import { useEffect } from 'react';

import { ConversationAccounts } from '../components/conversations/ConversationAccounts';
import { ConversationCardAction } from '../components/conversations/ConversationCardAction';
import { draftChatCard } from '../store/chatCardStore';
import { useServerStore } from '../store/serverStore';
import { useUiStore } from '../store/uiStore';

function openSettingsTab(tab: 'profile' | 'chats') {
  useUiStore.getState().openSettings();
  // The modal mounts its tab listener on open, so request the tab afterwards.
  window.setTimeout(() =>
    window.dispatchEvent(new CustomEvent('settings:open-tab', { detail: { tab } })),
  );
}

export default function ChatsPage({
  standalone = true,
  sidebarOpen,
}: { standalone?: boolean; sidebarOpen?: boolean } = {}) {
  useEffect(() => {
    const open = (event: Event) => {
      const href = (event as CustomEvent<unknown>).detail;
      if (typeof href !== 'string' || !href.startsWith('#collab-document?')) return;
      event.preventDefault();
      void import('../lib/documentSpots').then(({ openSpotLink }) => openSpotLink(href));
    };
    window.addEventListener('chat:open-document-spot', open);
    return () => window.removeEventListener('chat:open-document-spot', open);
  }, []);
  const connections = useServerStore((state) => state.connections);
  return (
    <main className={`desktop-conversations ${standalone ? '' : 'embedded'}`}>
      <ConversationCardAction.Provider value={draftChatCard}>
        <ConversationAccounts
          desktopHeader
          sidebarOpen={sidebarOpen}
          openAccountSettings={() => openSettingsTab('profile')}
          openChatSettings={() => openSettingsTab('chats')}
          accounts={Object.entries(connections).flatMap(([serverUrl, connection]) =>
            connection.status.user
              ? [
                  {
                    serverUrl,
                    accountId: connection.status.user.id,
                    displayName:
                      connection.status.user.displayName || connection.status.user.username,
                    username: connection.status.user.username,
                    hasAvatar: connection.status.user.hasAvatar,
                    avatarUpdatedAt: connection.status.user.avatarUpdatedAt,
                    label: connection.status.user.displayName + ' · ' + serverUrl,
                    connected: connection.status.connected,
                    serverAdmin: connection.status.user.role === 'admin',
                  },
                ]
              : [],
          )}
        />
      </ConversationCardAction.Provider>
    </main>
  );
}
