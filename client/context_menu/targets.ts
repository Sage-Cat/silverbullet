// What a right click landed on: which of the context menu's menus fits it
import { syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";

export type TargetKind =
  /** Leave it to the browser's own menu */
  | "skip"
  /** Text in the editor (or its margins) */
  | "editor"
  /** A widget rendered inside the editor */
  | "widget"
  /** The top bar and the page title in it */
  | "page"
  /** Anything else outside the editor */
  | "other";

// A canvas that handles right clicks itself (it is an iframe in practice, and
// events do not cross frames, but a wrapper in this document is still ours)
const OWN_MENU = "iframe, .excalidraw, [class*='excalidraw' i]";
// Controls and content the browser's menu serves better: text fields, links,
// media, dialogs
const NATIVE = [
  "input",
  "textarea",
  "select",
  "a[href]",
  "audio",
  "video",
  "img",
  "canvas",
  "[contenteditable='true']",
  "[contenteditable='']",
  "[role='dialog']",
  "[aria-modal='true']",
  ".sb-modal-backdrop",
  ".sb-modal-box",
  ".sb-prompt",
].join(", ");
const CONTROLS = "input, textarea, select, button";

/**
 * Which menu fits an element that was right clicked. `pageEditor` is the page
 * editor's own `.cm-editor`: any other CodeMirror instance (the Workbench
 * console, a Lua query field) is a field of its own and stays native.
 */
export function classifyTarget(
  target: EventTarget | null,
  pageEditor: Element | null,
): TargetKind {
  if (!(target instanceof Element)) return "skip";
  if (target.closest(OWN_MENU)) return "skip";
  if (target.closest("#sb-top")) return "page";
  const cm = target.closest(".cm-editor");
  if (cm && cm !== pageEditor) return "skip";
  const content = target.closest(".cm-content");
  if (content) {
    const widget = target.closest("[contenteditable='false']");
    // A block widget, not an inline one (a rendered link, a checkbox) inside a line
    if (
      widget &&
      content.contains(widget) &&
      widget !== content &&
      !widget.closest(".cm-line")
    ) {
      return target.closest(CONTROLS) ? "skip" : "widget";
    }
    return "editor";
  }
  if (target.closest(NATIVE)) return "skip";
  if (cm) return "editor";
  return "other";
}

export type LinkTarget =
  | { kind: "wiki"; text: string; name: string }
  | { kind: "url"; text: string; url: string; external: boolean };

function stripBrackets(url: string): string {
  return url.replace(/^<|>$/g, "");
}

/** The wiki link or URL at `pos`, if there is one */
export function linkAt(
  state: EditorState,
  pos: number,
): LinkTarget | undefined {
  for (const side of [1, -1] as const) {
    let node: ReturnType<ReturnType<typeof syntaxTree>["resolveInner"]> | null =
      syntaxTree(state).resolveInner(pos, side);
    while (node) {
      const text = (n: { from: number; to: number }) =>
        state.sliceDoc(n.from, n.to);
      switch (node.name) {
        case "WikiLink": {
          const page = node.getChild("WikiLinkPage");
          return {
            kind: "wiki",
            text: text(node),
            name: page ? text(page) : "",
          };
        }
        case "NakedURL":
          return {
            kind: "url",
            text: text(node),
            url: text(node),
            external: true,
          };
        case "Link":
        case "Image":
        case "Autolink": {
          const url = node.getChild("URL");
          if (!url) break;
          const value = stripBrackets(text(url));
          return {
            kind: "url",
            text: text(node),
            url: value,
            external: /^[a-z][a-z0-9+.-]*:/i.test(value),
          };
        }
      }
      node = node.parent;
    }
  }
  return undefined;
}
