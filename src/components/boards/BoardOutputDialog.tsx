import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react';
import { toast } from 'sonner';

import { kanbanPages } from '../../lib/boards/kanbanOutput';
import { canvasRasterizer, rasterizeOutputPages } from '../../lib/deck/exportPdf';
import type { DeckPaper } from '../../lib/deck/output';
import { buildDeckPdf } from '../../lib/deck/pdf';
import { tauriCommands } from '../../lib/tauri';
import { createVaultClient } from '../../lib/vaultClient';
import { getVaultDocumentTitle } from '../../lib/vaultLinks';
import { vaultTreeIndex } from '../../lib/vaultTreeIndex';
import { useVaultStore } from '../../store/vaultStore';
import type { KanbanBoard } from '../../types/kanban';
import type { KnownUser } from '../../types/vault';
import { canvasPages, type Diagram } from '../canvas/canvasDrawing';
import { collectCanvasAssets } from '../canvas/canvasOutputAssets';
import { DeckPrintHost } from '../deck/DeckPrintHost';
import {
  AppDialogBody,
  AppDialogContent,
  AppDialogFooter,
  AppDialogHeader,
} from '../ui/app-dialog';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

export type BoardSnapshot =
  | { kind: 'kanban'; board: KanbanBoard; users: KnownUser[]; filter: string }
  | { kind: 'canvas'; data: Diagram };

export default function BoardOutputDialog({
  snapshot,
  path,
  onClose,
}: {
  snapshot: BoardSnapshot;
  path: string;
  onClose: () => void;
}) {
  const title = getVaultDocumentTitle(path);
  const [paper, setPaper] = useState<DeckPaper>('a4');
  const [index, setIndex] = useState(0);
  const [printing, setPrinting] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [previews, setPreviews] = useState<Awaited<ReturnType<typeof collectCanvasAssets>>>();
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    const { vault, fileTree } = useVaultStore.getState();
    if (snapshot.kind === 'canvas' && vault) {
      void collectCanvasAssets(
        snapshot.data,
        createVaultClient(vault),
        vaultTreeIndex(fileTree),
        controller.signal,
      )
        .then((value) => {
          if (!controller.signal.aborted) setPreviews(value);
        })
        .catch((reason) => {
          if (!controller.signal.aborted) setError(String(reason));
        });
    }
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, [snapshot]);
  const result = useMemo(() => {
    try {
      if (snapshot.kind === 'kanban')
        return { pages: kanbanPages(snapshot.board, snapshot.users, title, paper) };
      if (previews) return { pages: canvasPages(snapshot.data, previews.assets, title, paper) };
      return { pages: [] };
    } catch (e) {
      return { pages: [], error: String(e) };
    }
  }, [snapshot, previews, title, paper]);
  const { pages } = result;
  const page = pages[index];
  const preview = useMemo(
    () =>
      page
        ? 'data:image/svg+xml;charset=utf-8,' +
          encodeURIComponent(page.svg(page.width * 2, page.height * 2))
        : '',
    [page],
  );
  const finishPrint = useCallback(() => setPrinting(false), []);
  const busy = !!progress || printing;
  const save = async () => {
    try {
      setError('');
      setProgress('Choose a destination…');
      const destination = await tauriCommands.showExportDialog(title + '.pdf', {
        name: 'PDF',
        extensions: ['pdf'],
      });
      if (!destination || !mounted.current) return;
      setProgress('Preparing PDF…');
      const rendered = await rasterizeOutputPages(pages, {
        rasterize: canvasRasterizer,
        isCancelled: () => !mounted.current,
        onProgress: (done, total) => setProgress('Exporting ' + done + ' of ' + total),
      });
      if (!mounted.current) return;
      await tauriCommands.writeDownloadedBytes(destination, buildDeckPdf(rendered, { title }));
      toast.success('PDF exported');
      if (mounted.current) onClose();
    } catch (e) {
      if (mounted.current) setError('Could not export PDF. ' + String(e));
    } finally {
      if (mounted.current) setProgress('');
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !progress) onClose();
      }}
    >
      <AppDialogContent size="l">
        <AppDialogHeader
          title="Print or export PDF"
          icon={<Printer />}
          description={
            snapshot.kind === 'kanban'
              ? snapshot.filter +
                ' · Archived cards are excluded. Sub-boards are listed by file name.'
              : 'The full canvas fits on one page. Child canvases appear as miniatures.'
          }
        />
        <AppDialogBody className="flex min-h-0 flex-1 flex-col items-center justify-center bg-muted/40">
          {page ? (
            <img
              src={preview}
              alt={'Page ' + (index + 1) + ' of ' + pages.length}
              className="min-h-0 max-h-full max-w-full object-contain shadow-sm"
            />
          ) : (
            !result.error && !error && <span role="status">Preparing preview…</span>
          )}
          {!!previews?.missing.length && (
            <span className="text-xs text-muted-foreground" title={previews.missing.join('\n')}>
              Unavailable previews shown by file name ({previews.missing.length})
            </span>
          )}
          {(result.error || error) && (
            <p role="alert" className="text-sm text-destructive">
              {result.error || error}
            </p>
          )}
        </AppDialogBody>
        <AppDialogFooter
          start={
            <div className="flex items-center gap-2">
              <Select
                disabled={busy}
                value={paper}
                onValueChange={(value) => {
                  setIndex(0);
                  setPaper(value as DeckPaper);
                }}
              >
                <SelectTrigger aria-label="Paper size">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="a4">A4</SelectItem>
                  <SelectItem value="letter">Letter</SelectItem>
                </SelectContent>
              </Select>
              {pages.length > 1 && (
                <>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Previous page"
                    disabled={busy || !index}
                    onClick={() => setIndex(index - 1)}
                  >
                    <ChevronLeft />
                  </Button>
                  <span className="text-xs tabular-nums" aria-live="polite">
                    {index + 1} / {pages.length}
                  </span>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Next page"
                    disabled={busy || index === pages.length - 1}
                    onClick={() => setIndex(index + 1)}
                  >
                    <ChevronRight />
                  </Button>
                </>
              )}
            </div>
          }
        >
          <Button variant="outline" disabled={busy || !page} onClick={() => setPrinting(true)}>
            <Printer />
            Print
          </Button>
          <Button disabled={busy || !page} onClick={() => void save()}>
            <Download />
            {progress || 'Export PDF'}
          </Button>
        </AppDialogFooter>
      </AppDialogContent>
      {printing && <DeckPrintHost pages={pages} onDone={finishPrint} />}
    </Dialog>
  );
}
