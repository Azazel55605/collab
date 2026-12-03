import { expect, it } from 'vitest';

import { useConversationNavigation } from '../store/conversationNavigation';
import { useServerStore } from '../store/serverStore';
import type { KanbanMessageSource } from '../types/kanban';

import { openCardSource } from './chatCardLinks';

it('opens a shared card’s message as the signed-in reader and requires a connection', async () => {
  const serverUrl = 'https://class.example.test';
  const source: KanbanMessageSource = {
    kind: 'conversation',
    serverUrl,
    conversationId: '00000000-0000-4000-8000-000000000001',
    messageId: '00000000-0000-4000-8000-000000000002',
    sequence: '9007199254740993',
  };
  useServerStore.setState({
    connections: {
      [serverUrl]: {
        hostedVaults: [],
        status: {
          connected: true,
          serverUrl,
          accessExpiresAt: null,
          allowInvalidCertificates: false,
          user: {
            id: 'reader',
            username: 'student',
            displayName: 'Student',
            role: 'member',
            status: 'active',
          },
        },
      },
    },
  });
  await openCardSource(source);
  expect(useConversationNavigation.getState().destination).toEqual({
    serverUrl,
    accountId: 'reader',
    conversationId: source.conversationId,
    message: { id: source.messageId, sequence: source.sequence },
  });
  useConversationNavigation.getState().clear();
  useServerStore.setState({ connections: {} });
  await openCardSource(source);
  expect(useConversationNavigation.getState().destination).toBeNull();
});
