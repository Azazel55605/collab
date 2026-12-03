import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from 'react';

import { toast } from 'sonner';

import { documentVaultIdentity } from '../../lib/documentPaneContext';
import { isMediaSidecarPath } from '../../lib/mediaFiles';
import { isSqlitePath } from '../../lib/sqliteFiles';
import { createVaultClient } from '../../lib/vaultClient';
import {
  flattenVaultFiles,
  getVaultDocumentTabType,
  getVaultDocumentTitle,
} from '../../lib/vaultLinks';
import { useEditorStore } from '../../store/editorStore';
import { useUiStore } from '../../store/uiStore';
import { useVaultStore } from '../../store/vaultStore';
import type { CalendarEvent } from '../../types/calendar';
import { vaultCan, type VaultMeta } from '../../types/vault';
import { ContextMenuItem } from '../ui/context-menu';
import { FormDialog, FormField } from '../ui/form-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

type Request = { item: CalendarEvent; date: string };
type Setup = Request & { key: string; vault: VaultMeta; configure: boolean };
const LectureContext = createContext<((request: Request, configure: boolean) => void) | null>(null);
export function LectureMenuItems({ item, date }: Request) {
  const request = useContext(LectureContext);
  if (!request) return null;
  return (
    <>
      <ContextMenuItem onSelect={() => request({ item, date }, false)}>
        Start lecture
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => request({ item, date }, true)}>
        Lecture setup…
      </ContextMenuItem>
    </>
  );
}

export function lectureMaterials(item: CalendarEvent, vault: VaultMeta) {
  const paths = item.attachments.flatMap((entry) => {
    if (
      entry.kind !== 'vaultFile' ||
      entry.vaultId !== (vault.kind === 'hosted' ? vault.hostedVaultId : vault.id) ||
      (entry.serverUrl ?? '') !== (vault.kind === 'hosted' ? vault.serverUrl : '')
    )
      return [];
    const path = entry.path ?? entry.fileId;
    return !isSqlitePath(path) && !isMediaSidecarPath(path) ? [path] : [];
  });
  return [...new Set(paths)];
}

export function CalendarLectureProvider({
  children,
  profileId,
}: {
  children: ReactNode;
  profileId: string;
}) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [template, setTemplate] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const starting = useRef(false);
  const tree = useVaultStore((state) => state.fileTree);
  const currentVault = useVaultStore((state) => state.vault);
  const start = useCallback(async (request: Setup, templatePath: string) => {
    if (starting.current) return;
    starting.current = true;
    setBusy(true);
    try {
      const { vault, item, key, date } = request;
      const checkVault = () => {
        if (useVaultStore.getState().vault !== vault || useVaultStore.getState().isVaultLocked)
          throw new Error('Reopen the event in its unlocked vault.');
      };
      checkVault();
      const client = createVaultClient(vault);
      await useVaultStore.getState().refreshFileTree();
      checkVault();
      const files = new Set(
        flattenVaultFiles(useVaultStore.getState().fileTree).map((file) => file.relativePath),
      );
      const materials = lectureMaterials(item, vault).filter((path) => path !== templatePath);
      const missing = materials.find((path) => !files.has(path));
      if (missing) throw new Error(`The attached file ${missing} is unavailable in this vault.`);
      const occurrence = item.recurrenceId ?? item.start;
      const occurrenceKey =
        key + JSON.stringify(occurrence.kind === 'date' ? occurrence.date : occurrence.dateTime);
      let path = localStorage.getItem(occurrenceKey);
      if (!path || !files.has(path)) {
        if (!vaultCan(vault, 'file.create'))
          throw new Error('Your account needs permission to create the lecture note.');
        const folder = templatePath.slice(0, templatePath.lastIndexOf('/') + 1);
        const title =
          item.title
            .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
            .trim()
            .slice(0, 100) || 'Lecture';
        const base = folder + date + ' ' + title;
        path = base + '.md';
        for (let suffix = 2; files.has(path); suffix++) path = base + ' (' + suffix + ').md';
        const content = templatePath
          ? (await client.readDocument(templatePath)).content.replace(
              /\{\{(date|title)\}\}/g,
              (_, field) => (field === 'date' ? date : item.title),
            )
          : '# ' + item.title + '\n\n' + date + '\n\n';
        checkVault();
        await client.createDocument(path, content);
        localStorage.setItem(occurrenceKey, path);
        await useVaultStore.getState().refreshFileTree();
      }
      checkVault();
      const editor = useEditorStore.getState();
      for (const material of [...materials, path])
        editor.openTab(
          material,
          getVaultDocumentTitle(material),
          getVaultDocumentTabType(material),
        );
      useUiStore.getState().setActiveView('editor');
      setSetup(null);
    } catch (reason) {
      const message = String(reason);
      setError(message);
      toast.error(message);
    } finally {
      starting.current = false;
      setBusy(false);
    }
  }, []);
  const request = useCallback(
    (target: Request, configure: boolean) => {
      const { vault, isVaultLocked } = useVaultStore.getState();
      if (!vault || isVaultLocked) {
        toast.error('Open an unlocked vault for lecture materials.');
        return;
      }
      const key =
        'collab.lecture.' +
        JSON.stringify([
          profileId,
          documentVaultIdentity(vault),
          target.item.calendarId,
          target.item.recurrenceSeriesId ?? target.item.id,
        ]);
      const stored = localStorage.getItem(key);
      const next = { ...target, key, vault, configure };
      if (!configure && stored !== null) {
        void start(next, stored);
        return;
      }
      setTemplate(stored ?? '');
      setError('');
      setSetup(next);
    },
    [profileId, start],
  );
  return (
    <LectureContext.Provider value={request}>
      {children}
      {setup && setup.vault === currentVault && (
        <FormDialog
          open
          onOpenChange={(open) => {
            if (!open) setSetup(null);
          }}
          title="Lecture setup"
          description={`Create a dated note for each occurrence of ${setup.item.title} in ${setup.vault.name}. Attached vault files open alongside it.`}
          submitLabel={setup.configure ? 'Save setup' : 'Save and start lecture'}
          busy={busy}
          error={error}
          onSubmit={async () => {
            localStorage.setItem(setup.key, template);
            if (setup.configure) setSetup(null);
            else await start(setup, template);
          }}
        >
          <FormField
            label="Note template"
            hint="A template keeps the note in its folder. Use {{date}} and {{title}} in the template."
          >
            <Select
              value={template || '__blank__'}
              onValueChange={(value) => setTemplate(value === '__blank__' ? '' : value)}
            >
              <SelectTrigger aria-label="Note template">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__blank__">Blank note in the vault root</SelectItem>
                {flattenVaultFiles(tree)
                  .filter((file) => /\.md$/i.test(file.name))
                  .map((file) => (
                    <SelectItem key={file.relativePath} value={file.relativePath}>
                      {file.relativePath}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </FormField>
          {lectureMaterials(setup.item, setup.vault).length > 0 && (
            <ul className="text-sm">
              {lectureMaterials(setup.item, setup.vault).map((path) => (
                <li key={path}>{path}</li>
              ))}
            </ul>
          )}
        </FormDialog>
      )}
    </LectureContext.Provider>
  );
}
