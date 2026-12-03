import { useCallback, useEffect, useRef, useState } from 'react';

import { Send } from 'lucide-react';

import { useCollabIdentity } from '../../../lib/collabIdentity';
import { createCollabTransport } from '../../../lib/collabTransport';
import { documentVaultIdentity } from '../../../lib/documentPaneContext';
import { draftChatCard, useChatCardStore } from '../../../store/chatCardStore';
import { useCollabStore } from '../../../store/collabStore';
import { hasWorkspaceSidebar, useUiStore } from '../../../store/uiStore';
import { useVaultStore } from '../../../store/vaultStore';
import type { ChatMessage } from '../../../types/collab';
import { Button } from '../../ui/button';
import { Textarea } from '../../ui/textarea';
import { useCollabContext } from '../CollabProvider';

function MessageRow({
  msg,
  isSelf,
  onCard,
}: {
  msg: ChatMessage;
  isSelf: boolean;
  onCard: () => void;
}) {
  const date = new Date(msg.timestamp);
  const timeStr = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  return (
    <div
      id={`vault-message-${msg.id}`}
      className={`group flex gap-2 px-3 py-1.5 ${isSelf ? 'flex-row-reverse' : ''}`}
    >
      <div
        className="w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-semibold text-white mt-0.5"
        style={{ backgroundColor: msg.userColor }}
      >
        {msg.userName.slice(0, 1).toUpperCase()}
      </div>
      <div className={`flex flex-col max-w-[75%] ${isSelf ? 'items-end' : ''}`}>
        <div className="flex items-baseline gap-1.5 mb-0.5">
          {!isSelf && <span className="text-xs font-medium">{msg.userName}</span>}
          <span className="text-[10px] text-muted-foreground">{timeStr}</span>
          <Button
            size="sm"
            variant="ghost"
            className="h-5 opacity-0 group-hover:opacity-100 focus:opacity-100"
            onClick={onCard}
            aria-label="Create Kanban card from message"
          >
            Create card
          </Button>
        </div>
        <div
          className={`px-2.5 py-1.5 rounded-xl text-sm break-words whitespace-pre-wrap ${
            isSelf ? 'bg-primary text-primary-foreground' : 'bg-muted'
          }`}
        >
          {msg.content}
        </div>
      </div>
    </div>
  );
}

function TypingIndicator({
  users,
}: {
  users: Array<{ userId: string; userName: string; userColor: string }>;
}) {
  const names = users.map((user) => user.userName);
  const label =
    names.length === 1
      ? `${names[0]} is typing...`
      : names.length === 2
        ? `${names[0]} and ${names[1]} are typing...`
        : `${names[0]} and ${names.length - 1} others are typing...`;

  return (
    <div className="px-3 py-1.5">
      <div className="inline-flex items-center gap-2 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
        <div className="flex -space-x-1">
          {users.slice(0, 3).map((user) => (
            <div
              key={user.userId}
              className="h-5 w-5 rounded-full border border-background text-[10px] font-semibold text-white flex items-center justify-center"
              style={{ backgroundColor: user.userColor }}
              title={user.userName}
            >
              {user.userName.slice(0, 1).toUpperCase()}
            </div>
          ))}
        </div>
        <span>{label}</span>
        <span className="flex items-end gap-0.5">
          <span className="h-1.5 w-1.5 rounded-full bg-current opacity-60 animate-bounce [animation-delay:-0.3s]" />
          <span className="h-1.5 w-1.5 rounded-full bg-current opacity-75 animate-bounce [animation-delay:-0.15s]" />
          <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce" />
        </span>
      </div>
    </div>
  );
}

export function ChatPanel() {
  const vault = useVaultStore((state) => state.vault);
  const isSidebarOpen = useUiStore(
    (state) => state.isSidebarOpen && !hasWorkspaceSidebar(state.activeView),
  );
  const sidebarPanel = useUiStore((state) => state.sidebarPanel);
  const collabTab = useUiStore((state) => state.collabTab);
  const identity = useCollabIdentity();
  const peers = useCollabStore((state) => state.peers);
  const linkedMessage = useChatCardStore((state) => state.vaultMessage);
  const chatMessages = useCollabStore((state) => state.chatMessages);
  const appendChatMessage = useCollabStore((state) => state.appendChatMessage);
  const setChatTypingUntil = useCollabStore((state) => state.setChatTypingUntil);
  const contextTransport = useCollabContext();
  const transport = contextTransport ?? (vault ? createCollabTransport(vault) : null);
  const supportsChat = !!transport && !!vault;
  const canSend =
    supportsChat && (vault.kind !== 'hosted' || (vault.capabilities ?? []).includes('chat.send'));
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [typingNow, setTypingNow] = useState(() => Date.now());
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastTypingPublishRef = useRef(0);
  const isChatVisible = isSidebarOpen && sidebarPanel === 'collab' && collabTab === 'chat';
  const typingUsers = peers.filter((peer) => (peer.chatTypingUntil ?? 0) > typingNow);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  useEffect(() => {
    if (!isChatVisible) return;
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [isChatVisible]);

  useEffect(() => {
    return () => setChatTypingUntil(null);
  }, [setChatTypingUntil]);

  useEffect(() => {
    if (typingUsers.length === 0) return;
    const interval = window.setInterval(() => setTypingNow(Date.now()), 500);
    return () => window.clearInterval(interval);
  }, [typingUsers.length]);

  const publishTypingState = useCallback(
    (value: string, force = false) => {
      const now = Date.now();
      const nextTypingUntil = value.trim() ? now + 3000 : null;
      if (!force && nextTypingUntil && now - lastTypingPublishRef.current < 1000) {
        return;
      }
      lastTypingPublishRef.current = now;
      setChatTypingUntil(nextTypingUntil);
    },
    [setChatTypingUntil],
  );

  const send = useCallback(async () => {
    const content = text.trim();
    if (!content || !vault || sending || !canSend || !transport) return;
    setText('');
    publishTypingState('', true);
    setSending(true);
    const msg = {
      id: crypto.randomUUID(),
      userId: identity.userId,
      userName: identity.userName,
      userColor: identity.userColor,
      content,
      timestamp: Date.now(),
    };
    // Optimistically show the message immediately; collab:chat-updated will
    // fire after the 500ms watcher debounce and replace the list (idempotent).
    appendChatMessage(msg);
    try {
      await transport.sendChatMessage(msg);
    } catch {
      setText(content);
    } finally {
      setSending(false);
    }
  }, [
    text,
    vault,
    identity.userId,
    identity.userName,
    identity.userColor,
    sending,
    canSend,
    transport,
  ]);

  useEffect(() => {
    if (
      !linkedMessage ||
      linkedMessage.scope !== documentVaultIdentity(vault) ||
      collabTab !== 'chat' ||
      sidebarPanel !== 'collab'
    )
      return;
    const element = document.getElementById('vault-message-' + linkedMessage.id);
    if (element) {
      element.scrollIntoView({ block: 'center' });
      useChatCardStore.setState({ vaultMessage: null });
    }
  }, [vault, linkedMessage, chatMessages, collabTab, sidebarPanel]);
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  if (vault && !supportsChat) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
        <p className="text-sm text-muted-foreground">Chat is temporarily unavailable.</p>
        <p className="text-xs text-muted-foreground/70">
          Reconnect to the vault server or reopen the vault to restore chat.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {linkedMessage &&
        linkedMessage.scope === documentVaultIdentity(vault) &&
        !chatMessages.some((msg) => msg.id === linkedMessage.id) && (
          <div role="status" className="p-2 text-xs text-muted-foreground">
            The source message is outside the available vault chat history.{' '}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => useChatCardStore.setState({ vaultMessage: null })}
            >
              Dismiss
            </Button>
          </div>
        )}
      <div className="flex-1 overflow-y-auto py-2 min-h-0">
        {chatMessages.length === 0 ? (
          <p className="px-3 py-8 text-xs text-muted-foreground text-center">
            No messages yet. Say hello!
          </p>
        ) : (
          chatMessages.map((msg) => (
            <MessageRow
              key={msg.id}
              msg={msg}
              isSelf={msg.userId === identity.userId}
              onCard={() => {
                if (vault)
                  draftChatCard(
                    {
                      kind: 'vault',
                      vaultId: vault.kind === 'hosted' ? vault.hostedVaultId : vault.id,
                      serverUrl: vault.kind === 'hosted' ? vault.serverUrl : undefined,
                      messageId: msg.id,
                    },
                    msg.content,
                  );
              }}
            />
          ))
        )}
        {typingUsers.length > 0 && <TypingIndicator users={typingUsers} />}
        <div ref={bottomRef} />
      </div>
      <div className="border-t border-border p-2 flex gap-2 items-end">
        <Textarea
          ref={inputRef}
          className="flex-1 min-h-[36px] max-h-[120px] resize-none bg-muted border-transparent px-3 py-2"
          placeholder={canSend ? 'Message... (Enter to send)' : 'Read-only chat'}
          rows={1}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            publishTypingState(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => publishTypingState('', true)}
          onFocus={() => publishTypingState(text, true)}
          disabled={sending || !canSend}
        />
        <Button
          onClick={send}
          disabled={!text.trim() || sending || !canSend}
          size="icon"
          className="h-9 w-9 rounded-lg flex-shrink-0"
        >
          <Send size={14} />
        </Button>
      </div>
    </div>
  );
}
