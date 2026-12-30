import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useEditorStore } from '../../store/editorStore';
import { useVaultStore } from '../../store/vaultStore';
import type { NoteFile } from '../../types/vault';

import { BoardLayerDialog, BoardTitle } from './BoardLayer';
import { childFilePath, openBoardLayer } from './boardNavigation';

const { createDocument } = vi.hoisted(() => ({ createDocument: vi.fn() }));
vi.mock('../../lib/vaultClient', () => ({ createVaultClient: () => ({ createDocument }) }));

const vault = { name: 'Local', id: 'local', path: '/test', isEncrypted: false, lastOpened: 0 };
function file(path: string): NoteFile {
  return {
    relativePath: path,
    name: path,
    extension: path.split('.').pop()!,
    size: 0,
    modifiedAt: 0,
    isFolder: false,
  };
}

describe('Board layers', () => {
  beforeEach(() => {
    useEditorStore.getState().resetSession(vault.path);
    useEditorStore.setState({ openTabs: [], activeTabPath: null, boardEntry: undefined });
    useVaultStore.setState({
      vault,
      fileTree: ['A/Parent.kanban', 'Child.kanban', 'Nested.kanban', 'Detail.canvas'].map(file),
      isVaultLocked: false,
    });
  });
  it('creates a sibling file, refreshes the vault and passes the result to the card', async () => {
    const select = vi.fn();
    const target = file('A/Review.kanban');
    createDocument.mockResolvedValue(target);
    useVaultStore.setState({
      refreshFileTree: async () => {
        useVaultStore.setState((state) => ({ fileTree: [...state.fileTree, target] }));
      },
    });
    render(
      <BoardLayerDialog
        parent="A/Parent.kanban"
        suggestedName="Review"
        onClose={vi.fn()}
        onSelect={select}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Create board' }));
    await waitFor(() => expect(select).toHaveBeenCalledWith(target));
    expect(createDocument).toHaveBeenCalledWith('A/Review.kanban');
  });
  it('does not create a duplicate file or attach a delayed result after switching vaults', async () => {
    const select = vi.fn();
    const target = file('Child.kanban');
    const { unmount } = render(
      <BoardLayerDialog
        parent="Root.kanban"
        suggestedName="Child"
        onClose={vi.fn()}
        onSelect={select}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Create board' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(createDocument).not.toHaveBeenCalled();
    unmount();
    createDocument.mockImplementationOnce(async () => {
      useVaultStore.setState({ vault: { ...vault, id: 'other', path: '/other' } });
      return target;
    });
    render(
      <BoardLayerDialog
        parent="Root.kanban"
        suggestedName="Other"
        onClose={vi.fn()}
        onSelect={select}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Create board' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(select).not.toHaveBeenCalled();
  });

  it('disallows path traversal, self references, missing files and unrelated document types', () => {
    for (const value of ['../other', 'A/B', '..', '.config', 'a\\b', 'parent.KANBAN', '  '])
      expect(childFilePath('A/Parent.kanban', value)).toBeNull();
    expect(childFilePath('A/Map.canvas', 'Panels.canvas')).toBe('A/Panels.canvas');
    for (const path of ['A/Parent.kanban', 'Detail.canvas', 'missing.kanban'])
      expect(openBoardLayer('A/Parent.kanban', path)).toBe(false);
    expect(useEditorStore.getState().openTabs).toHaveLength(0);
  });
  it('travels up an existing trail without duplicating tabs and follows folder moves', () => {
    const editor = useEditorStore.getState();
    editor.openTab('A/Parent.kanban', 'Parent', 'kanban');
    expect(openBoardLayer('A/Parent.kanban', 'Child.kanban')).toBe(true);
    openBoardLayer('Child.kanban', 'Nested.kanban');
    expect(useEditorStore.getState().boardEntry?.direction).toBe('in');
    const { unmount } = render(<BoardTitle path="Nested.kanban" title="Nested" />);
    fireEvent.click(screen.getByRole('button', { name: 'Back to Child.kanban' }));
    unmount();
    expect(useEditorStore.getState().boardEntry?.direction).toBe('out');
    expect(useEditorStore.getState().activeTabPath).toBe('Child.kanban');
    expect(useEditorStore.getState().openTabs).toHaveLength(3);
    editor.renameTab('A', 'New', 'New');
    expect(useEditorStore.getState().openTabs[1].layerParents).toEqual(['New/Parent.kanban']);
    editor.removeViewStates('New');
    expect(useEditorStore.getState().openTabs[1].layerParents).toEqual([]);
  });
  it('allows linking without permission to create new files', () => {
    useVaultStore.setState({
      vault: {
        ...vault,
        kind: 'hosted',
        hostedVaultId: '1',
        serverUrl: 'https://test.invalid',
        role: 'editor',
        capabilities: ['file.write'],
      },
    });
    render(<BoardLayerDialog parent="Main.canvas" onClose={vi.fn()} onSelect={vi.fn()} />);
    expect(screen.queryByText('Create canvas')).toBeNull();
    expect(screen.getByRole('button', { name: 'Link canvas' }).hasAttribute('disabled')).toBe(true);
  });
});
