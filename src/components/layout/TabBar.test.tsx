import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { DragProvider, useDragContext } from '../../contexts/DragContext';
import { useEditorStore } from '../../store/editorStore';
import { useUiStore } from '../../store/uiStore';

import TabBar from './TabBar';

describe('TabBar middle click', () => {
  beforeEach(() => {
    useEditorStore.setState({
      sessionVaultPath: '/vault',
      openTabs: [
        { relativePath: 'Notes/a.md', title: 'a', isDirty: false, savedHash: null, type: 'note' },
        { relativePath: 'Notes/b.md', title: 'b', isDirty: false, savedHash: null, type: 'note' },
      ],
      activeTabPath: 'Notes/a.md',
      forceReloadPath: null,
    });

    useUiStore.setState({
      activeView: 'editor',
    });
  });

  it.each([
    ['a', 'b'],
    ['b', 'a'],
  ])('closes tab %s on release without pasting into %s', (closing, remaining) => {
    render(
      <DragProvider>
        <TabBar />
        <textarea aria-label="Document" defaultValue="lecture notes" />
      </DragProvider>,
    );

    const editor = screen.getByRole<HTMLTextAreaElement>('textbox');
    editor.focus();
    const tab = screen.getByText(closing);
    expect(fireEvent.mouseDown(tab, { button: 1 })).toBe(false);
    expect(tab.isConnected).toBe(true);
    // Model the Linux default action only when the release was not cancelled.
    if (fireEvent.mouseUp(tab, { button: 1 })) editor.value += 'PRIMARY';
    expect(editor.value).toBe('lecture notes');
    expect(document.activeElement).toBe(editor);

    expect(useEditorStore.getState().openTabs.map((tab) => tab.relativePath)).toEqual([
      `Notes/${remaining}.md`,
    ]);
    expect(useEditorStore.getState().activeTabPath).toBe(`Notes/${remaining}.md`);
  });

  it('cancels a tab gesture released over the editor and permits the next editor paste', () => {
    render(
      <DragProvider>
        <TabBar />
        <textarea aria-label="Document" />
      </DragProvider>,
    );
    const editor = screen.getByRole('textbox');
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Close a' }), { button: 1 });
    expect(fireEvent.mouseUp(editor, { button: 1 })).toBe(false);
    expect(useEditorStore.getState().openTabs).toHaveLength(2);
    expect(fireEvent.mouseDown(editor, { button: 1 })).toBe(true);
    expect(fireEvent.mouseUp(editor, { button: 1 })).toBe(true);
  });

  it('starts a pointer-driven drag after crossing the movement threshold', () => {
    function DragStateProbe() {
      const { draggingTab } = useDragContext();
      return <div data-testid="drag-state">{draggingTab?.relativePath ?? 'none'}</div>;
    }

    render(
      <DragProvider>
        <TabBar />
        <DragStateProbe />
      </DragProvider>,
    );

    const tab = screen.getByText('a').closest('.tab-active')!;

    // A pointerdown alone (no movement) must not start a drag — a click stays a click.
    fireEvent.pointerDown(tab, { button: 0, clientX: 10, clientY: 10 });
    expect(screen.getByTestId('drag-state').textContent).toBe('none');

    // Tiny movement below the threshold still does not start a drag.
    fireEvent.pointerMove(window, { clientX: 12, clientY: 11 });
    expect(screen.getByTestId('drag-state').textContent).toBe('none');

    // Crossing the threshold begins the drag.
    fireEvent.pointerMove(window, { clientX: 40, clientY: 12 });
    expect(screen.getByTestId('drag-state').textContent).toBe('Notes/a.md');

    // Releasing ends the drag.
    fireEvent.pointerUp(window, { clientX: 40, clientY: 12 });
    expect(screen.getByTestId('drag-state').textContent).toBe('none');
  });

  it('does not start a drag on a non-left button', () => {
    function DragStateProbe() {
      const { draggingTab } = useDragContext();
      return <div data-testid="drag-state">{draggingTab?.relativePath ?? 'none'}</div>;
    }

    render(
      <DragProvider>
        <TabBar />
        <DragStateProbe />
      </DragProvider>,
    );

    const tab = screen.getByText('a').closest('.tab-active')!;
    fireEvent.pointerDown(tab, { button: 2, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { clientX: 60, clientY: 12 });
    expect(screen.getByTestId('drag-state').textContent).toBe('none');
  });
});
