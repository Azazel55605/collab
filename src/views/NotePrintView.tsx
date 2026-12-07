import { useCallback, useEffect, useMemo, useState } from 'react';

import { getCurrentWindow } from '@tauri-apps/api/window';
import { Printer, X } from 'lucide-react';

import { NotePageControls } from '../components/editor/NotePageControls';
import { PaginatedNotePreview } from '../components/editor/PaginatedNotePreview';
import { Button } from '../components/ui/button';
import { PickerDialog } from '../components/ui/picker-dialog';
import { isLikelyImagePath, resolveNoteAssetTarget } from '../lib/noteAssets';
import { notePageGeometry } from '../lib/notePageLayout';
import {
  type ImageReference,
  noteImageReferences,
  openPrintImageReference,
} from '../lib/printImageReferences';
import { createVaultClient } from '../lib/vaultClient';
import { flattenVaultFiles } from '../lib/vaultLinks';
import { getVaultDocumentTitle } from '../lib/vaultLinks';
import { useNotePageStore } from '../store/notePageStore';
import { useVaultStore } from '../store/vaultStore';
import { vaultCan } from '../types/vault';

interface NotePrintViewProps {
  contentSnapshot?: string;
  relativePath: string;
  standalone?: boolean;
  onClose?: () => void;
}

async function waitForPrintableFonts() {
  const fonts = document.fonts;
  if (!fonts) return;
  try {
    await Promise.race([fonts.ready, new Promise((resolve) => window.setTimeout(resolve, 1600))]);
  } catch {
    // Font readiness is best-effort; do not block printing forever.
  }
}

export default function NotePrintView({
  relativePath,
  standalone = false,
  onClose,
  contentSnapshot,
}: NotePrintViewProps) {
  const vault = useVaultStore((state) => state.vault);
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewReady, setPreviewReady] = useState(false);
  const [pageCount, setPageCount] = useState(0);
  const [missing, setMissing] = useState<string[]>([]);
  const [locating, setLocating] = useState<ImageReference | null>(null);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const tree = useVaultStore((state) => state.fileTree);
  const references = useMemo(() => {
    if (!missing.length || content === null) return [];
    return noteImageReferences(content).map((ref) => ({
      ref,
      path: resolveNoteAssetTarget(ref.raw, relativePath, tree)?.value,
    }));
  }, [missing, content, relativePath, tree]);
  const options = useMemo(
    () =>
      locating
        ? flattenVaultFiles(tree).filter(
            (file) =>
              isLikelyImagePath(file.name) &&
              file.relativePath.toLowerCase().includes(query.toLowerCase()),
          )
        : [],
    [locating, query, tree],
  );
  const settings = useNotePageStore((state) => state.settings);
  const geometry = notePageGeometry(settings);
  const title = useMemo(() => getVaultDocumentTitle(relativePath), [relativePath]);

  useEffect(() => {
    const previous = document.title;
    const exportTitle = `${title} · PDF Export`;
    document.title = exportTitle;
    return () => {
      if (document.title === exportTitle) document.title = previous;
    };
  }, [title]);

  useEffect(() => {
    document.documentElement.dataset.notePrintMode = 'true';
    return () => {
      delete document.documentElement.dataset.notePrintMode;
    };
  }, []);

  useEffect(() => {
    if (!vault) return;
    let cancelled = false;
    setPreviewReady(false);
    setContent(null);
    setError(null);

    (contentSnapshot === undefined
      ? createVaultClient(vault).readDocument(relativePath)
      : Promise.resolve({ content: contentSnapshot })
    )
      .then((doc) => {
        if (!cancelled) setContent(doc.content);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(String(err));
      });

    return () => {
      cancelled = true;
    };
  }, [relativePath, vault, contentSnapshot]);

  const printWhenReady = useCallback(async () => {
    await waitForPrintableFonts();
    window.print();
  }, []);

  const handlePreviewReady = useCallback((pages: number, unavailable: string[] = []) => {
    setMissing(unavailable);
    setPageCount(pages);
    setPreviewReady(true);
  }, []);

  useEffect(() => {
    setPreviewReady(false);
  }, [settings]);

  const handleClose = () => {
    if (standalone) {
      void getCurrentWindow()
        .close()
        .catch(() => window.close());
      return;
    }
    onClose?.();
  };

  if (!vault) {
    return (
      <div className="note-print-shell">
        <div className="note-print-state">Opening vault…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="note-print-shell">
        <div className="note-print-state">
          Failed to prepare PDF export.
          <div className="mt-2 text-xs opacity-70">{error}</div>
        </div>
      </div>
    );
  }

  if (content === null) {
    return (
      <div className="note-print-shell">
        <div className="note-print-state">Loading note…</div>
      </div>
    );
  }

  return (
    <div className="note-print-shell">
      <style>{`@page { size: ${geometry.widthMm}mm ${geometry.heightMm}mm; margin: 0; }`}</style>
      <div className="note-print-toolbar">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{title}</div>
          <div className="truncate text-xs text-muted-foreground">{relativePath}</div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!previewReady}
            onClick={() => void printWhenReady()}
          >
            <Printer size={14} />
            Print / Save PDF
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleClose}
            aria-label={standalone ? 'Close export window' : 'Close export preview'}
          >
            <X size={14} />
          </Button>
        </div>
      </div>
      <div className="note-print-layout-toolbar">
        <NotePageControls />
        <span role="status">
          {previewReady ? `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}` : 'Preparing pages…'}
        </span>
      </div>
      {previewReady && missing.length > 0 && (
        <div className="note-print-layout-toolbar flex-wrap" role="alert">
          <strong>Images unavailable for printing</strong>
          {missing.map((path) => {
            const match = references.find((entry) => entry.path === path)?.ref;
            return (
              <div key={path} className="flex items-center gap-2">
                <span>{path}</span>
                {match && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        openPrintImageReference(relativePath, content, match);
                        handleClose();
                      }}
                    >
                      Find in note
                    </Button>
                    {vaultCan(vault, 'file.write') && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setQuery('');
                          setChosen(null);
                          setLocating(match);
                        }}
                      >
                        Locate file…
                      </Button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
      {locating && (
        <PickerDialog
          open
          onOpenChange={(open) => {
            if (!open) setLocating(null);
          }}
          title="Locate replacement image"
          query={query}
          onQueryChange={setQuery}
          searchPlaceholder="Search vault images…"
          groups={[{ label: 'Images', items: options }]}
          getKey={(file) => file.relativePath}
          selectedKey={chosen}
          onSelect={setChosen}
          renderItem={(file) => file.relativePath}
          pickLabel={() => 'Use image'}
          onPick={(file) => {
            const destination = file.relativePath
              .split('/')
              .map((part) =>
                encodeURIComponent(part).replace(/[()]/g, (char) => (char === '(' ? '%28' : '%29')),
              )
              .join('/');
            openPrintImageReference(relativePath, content, locating, destination);
            setLocating(null);
            handleClose();
          }}
        />
      )}
      <PaginatedNotePreview
        content={content}
        relativePath={relativePath}
        settings={settings}
        onReady={handlePreviewReady}
      />
    </div>
  );
}
