import { memo, useMemo } from 'react';

import { toast } from 'sonner';

import { openNonVaultMarkdownPreviewLink } from '../editor/markdownLinkOpen';

import { renderChatMarkdown } from './chatFormat';

export const ConversationMarkdown = memo(function ConversationMarkdown({
  content,
}: {
  content: string;
}) {
  const html = useMemo(() => renderChatMarkdown(content), [content]);
  return (
    <div
      className="conversation-markdown"
      // Sanitized above: no raw HTML, attributes limited to href/start.
      dangerouslySetInnerHTML={{ __html: html }}
      onClick={(event) => {
        const anchor = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
        if (!anchor) return;
        // Never navigate the app webview; hand links to the system browser.
        event.preventDefault();
        const href = anchor.getAttribute('href')!;
        if (href.startsWith('#collab-document?')) {
          const request = new CustomEvent('chat:open-document-spot', {
            detail: href,
            cancelable: true,
          });
          if (window.dispatchEvent(request))
            toast.info('Open this location link in Collab desktop.');
        } else openNonVaultMarkdownPreviewLink(anchor.href);
      }}
    />
  );
});
