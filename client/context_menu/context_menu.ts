// The context menu: right click (or the Menu key) opens a SilverBullet menu
// that fits what was clicked. The browser's own menu stays for Shift + right
// click, for text fields, links and media, and for Excalidraw.
import { EditorSelection } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { Client } from "../client.ts";
import { taskStateOn } from "../codemirror/line_menu.ts";
import { copyToClipboard } from "../clipboard.ts";
import { openPopupMenuAt, type PopupEntry } from "../components/popup_menu.ts";
import {
  editorMenuEntries,
  generalEntries,
  type MenuActions,
  pageMenuEntries,
} from "./items.ts";
import { classifyTarget, linkAt } from "./targets.ts";

/** Where the menu opens and what it refers to */
type Opening = { x: number; y: number };

function selectedText(view: EditorView): string {
  const { state } = view;
  return state.selection.ranges
    .filter((r) => !r.empty)
    .map((r) => state.sliceDoc(r.from, r.to))
    .join(state.lineBreak);
}

function menuActions(client: Client, pos?: number): MenuActions {
  const view = () => client.editorView;
  const fail = (what: string) => (e: unknown) =>
    client.ui.flashNotification(
      `${what}: ${e instanceof Error ? e.message : String(e)}`,
      "error",
    );
  const copy = async () => {
    const text = selectedText(view());
    if (text) await copyToClipboard(text);
  };
  return {
    command: (name) => void client.runCommandByName(name).catch(fail(name)),
    copy: () => void copy().catch(fail("Copy failed")),
    cut: () =>
      void copy()
        .then(() => {
          view().dispatch(view().state.replaceSelection(""));
          view().focus();
        })
        .catch(fail("Cut failed")),
    paste: () => {
      view().focus();
      // The async clipboard API asks the browser's permission, which can be
      // refused or missing: say so once and leave the keyboard shortcut
      navigator.clipboard.readText().then(
        (text) => {
          if (!text) return;
          view().dispatch({
            ...view().state.replaceSelection(text),
            userEvent: "input.paste",
            scrollIntoView: true,
          });
        },
        () =>
          client.ui.flashNotification(
            "The browser did not allow reading the clipboard: use the Paste shortcut instead",
            "info",
          ),
      );
    },
    insert: () => {
      const v = view();
      const { from, to } = v.state.selection.main;
      v.dispatch({
        changes: { from, to, insert: "/" },
        selection: { anchor: from + 1 },
      });
      v.focus();
      void client.runCommandByName("Editor: Start Completion").catch(() => {});
    },
    copyText: (text) => void copyToClipboard(text).catch(fail("Copy failed")),
    followLink: (newWindow) => {
      view().focus();
      void client.dispatchClickEvent({
        page: client.currentName(),
        pos: pos ?? view().state.selection.main.head,
        ctrlKey: newWindow,
        metaKey: false,
        altKey: false,
      });
    },
    openUrl: (url) => void globalThis.open(url, "_blank", "noopener"),
  };
}

/** Menu entries for a right click on `target`, or none to leave it native */
function entriesFor(
  client: Client,
  target: EventTarget | null,
  at: { x: number; y: number } | null,
): PopupEntry[] {
  const kind = classifyTarget(target, client.editorView?.dom ?? null);
  const commands = client.getCommandsByContext(client.ui.viewState.commands);
  switch (kind) {
    case "skip":
      return [];
    case "page":
      return pageMenuEntries({
        commands,
        pageName: client.currentName(),
        isDocument: client.contentManager.isDocumentEditor(),
        actions: menuActions(client),
      });
    case "other": {
      // Selected text elsewhere keeps the browser's Copy
      if (globalThis.getSelection()?.toString()) return [];
      return generalEntries({ commands, actions: menuActions(client) });
    }
    case "widget":
      return generalEntries({ commands, actions: menuActions(client) });
    case "editor": {
      if (client.contentManager.isDocumentEditor()) return [];
      const view = client.editorView;
      const pos = at
        ? view.posAtCoords(at, false)
        : view.state.selection.main.head;
      const main = view.state.selection.main;
      // Like VS Code: a click outside the selection moves the caret there
      if (pos !== main.head || at) {
        const inside = !main.empty && pos >= main.from && pos <= main.to;
        if (!inside) {
          view.dispatch({ selection: EditorSelection.cursor(pos) });
        }
      }
      const state = view.state;
      return editorMenuEntries({
        commands,
        hasSelection: !state.selection.main.empty,
        readOnly: state.readOnly || client.isReadOnlyMode(),
        canPaste: typeof navigator.clipboard?.readText === "function",
        link: state.selection.main.empty ? linkAt(state, pos) : undefined,
        task: !!taskStateOn(state, state.doc.lineAt(pos)),
        actions: menuActions(client, pos),
      });
    }
  }
}

function open(client: Client, entries: PopupEntry[], where: Opening) {
  if (entries.length === 0) return false;
  openPopupMenuAt(where, entries, {
    className: "sb-widget-menu",
    returnFocus: client.editorView.contentDOM,
    onClose: () => {
      // A pick that ran a command has moved focus itself
      if (!document.activeElement || document.activeElement === document.body) {
        client.editorView.focus();
      }
    },
  });
  return true;
}

/** Wires the context menu to the page; returns what undoes it */
export function installContextMenu(client: Client): () => void {
  const onContextMenu = (event: MouseEvent) => {
    // The navigator's panels handle their own; Shift keeps the browser's menu
    if (event.defaultPrevented || event.shiftKey) return;
    const entries = entriesFor(client, event.target, {
      x: event.clientX,
      y: event.clientY,
    });
    if (
      entries.length > 0 &&
      open(client, entries, { x: event.clientX, y: event.clientY })
    ) {
      event.preventDefault();
    }
  };
  // A right click on the title would otherwise put focus in its name field,
  // and the field's blur would take focus back from the menu
  const onMouseDown = (event: MouseEvent) => {
    if (event.button !== 2 || event.shiftKey || event.defaultPrevented) return;
    if (classifyTarget(event.target, null) === "page") event.preventDefault();
  };
  // The Menu key and Shift+F10 open it at the caret
  const onKeyDown = (event: KeyboardEvent) => {
    const menuKey =
      event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey);
    if (!menuKey || event.defaultPrevented) return;
    const target = event.target;
    const view = client.editorView;
    if (
      !(target instanceof Element) ||
      !view ||
      !view.contentDOM.contains(target)
    ) {
      return;
    }
    const coords = view.coordsAtPos(view.state.selection.main.head);
    const where = coords
      ? { x: coords.left, y: coords.bottom }
      : (() => {
          const r = view.contentDOM.getBoundingClientRect();
          return { x: r.left + 16, y: r.top + 16 };
        })();
    const entries = entriesFor(client, target, null);
    if (open(client, entries, where)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  document.addEventListener("mousedown", onMouseDown, true);
  document.addEventListener("contextmenu", onContextMenu);
  document.addEventListener("keydown", onKeyDown, true);
  return () => {
    document.removeEventListener("mousedown", onMouseDown, true);
    document.removeEventListener("contextmenu", onContextMenu);
    document.removeEventListener("keydown", onKeyDown, true);
  };
}
