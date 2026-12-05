// The context menu's entries for each kind of target. Pure: what a pick does
// comes in as `actions`, so building them touches no editor and no DOM.
import { firstKeyboardHint } from "../../plug-api/lib/shortcut.ts";
import { iconElement } from "../../plug-api/ui/icons/registry.ts";
import type { PopupEntry } from "../components/popup_menu.ts";
import type { LinkTarget } from "./targets.ts";

/** The part of a command the menu reads */
export type MenuCommand = { key?: string | string[]; mac?: string | string[] };
export type MenuCommands = ReadonlyMap<string, MenuCommand>;

export type MenuActions = {
  /** Runs a command by its name */
  command(name: string): void;
  cut(): void;
  copy(): void;
  paste(): void;
  /** The slash menu, at the caret */
  insert(): void;
  copyText(text: string): void;
  /** Follows the link under the pointer like a click on it */
  followLink(newWindow: boolean): void;
  openUrl(url: string): void;
};

export type EditorMenuInput = {
  commands: MenuCommands;
  hasSelection: boolean;
  readOnly: boolean;
  link?: LinkTarget;
  /** The caret's line is a task */
  task: boolean;
  /**
   * The browser can read the clipboard (the async clipboard API needs HTTPS or
   * localhost). Without it Paste is left out: Ctrl+V still works. Copy and Cut
   * fall back to the legacy copy command, so they stay. Defaults to true.
   */
  canPaste?: boolean;
  actions: MenuActions;
};

export type PageMenuInput = {
  commands: MenuCommands;
  /** The name shown in the title */
  pageName: string;
  /** A document (not a page) is open */
  isDocument: boolean;
  actions: MenuActions;
};

const icon = (name: string) => () => iconElement(name, { size: 15 });
const hintOf = (commands: MenuCommands, name: string) => {
  const command = commands.get(name);
  return command ? firstKeyboardHint(command) : undefined;
};

/** An item that runs a command, when there is one of that name */
function commandItem(
  { commands, actions }: { commands: MenuCommands; actions: MenuActions },
  name: string,
  label: string,
  iconName: string,
): PopupEntry[] {
  if (!commands.has(name)) return [];
  return [
    {
      kind: "item",
      label,
      icon: icon(iconName),
      hint: hintOf(commands, name),
      run: () => actions.command(name),
    },
  ];
}

/** Groups of entries with one separator between each non-empty pair */
export function joinGroups(groups: PopupEntry[][]): PopupEntry[] {
  const out: PopupEntry[] = [];
  for (const group of groups) {
    if (group.length === 0) continue;
    if (out.length > 0) out.push({ kind: "separator" });
    out.push(...group);
  }
  return out;
}

const READ_ONLY = "Read-only";
const NO_SELECTION = "Nothing selected";

function linkEntries(link: LinkTarget, actions: MenuActions): PopupEntry[] {
  const entries: PopupEntry[] = [
    {
      kind: "item",
      label: "Open",
      icon: icon("external-link"),
      run: () => actions.followLink(false),
    },
  ];
  if (link.kind === "wiki") {
    entries.push({
      kind: "item",
      label: "Open in new window",
      icon: icon("external-link"),
      run: () => actions.followLink(true),
    });
  } else if (link.external) {
    entries.push({
      kind: "item",
      label: "Open in new tab",
      icon: icon("external-link"),
      run: () => actions.openUrl(link.url),
    });
  }
  entries.push({
    kind: "item",
    label: "Copy link",
    icon: icon("link"),
    run: () => actions.copyText(link.kind === "wiki" ? link.text : link.url),
  });
  return entries;
}

/** Commands for selected text, as (command, label, icon) */
const SELECTION_COMMANDS: [string, string, string][] = [
  ["Text: Bold", "Bold", "letter-b"],
  ["Text: Italic", "Italic", "italic"],
  ["Text: Strikethrough", "Strikethrough", "strikethrough"],
  ["Text: Code", "Code", "code"],
  ["Text: Marker", "Highlight", "pen-line"],
  ["Text: Wiki Link", "Link to page", "link"],
  ["Text: Link Selection", "Link to URL", "external-link"],
];

/** The menu over editor text, a selection, a link or a task */
export function editorMenuEntries(input: EditorMenuInput): PopupEntry[] {
  const { hasSelection, readOnly, link, task, actions } = input;
  const disabled = (needsSelection: boolean, edits: boolean) =>
    edits && readOnly
      ? READ_ONLY
      : needsSelection && !hasSelection
        ? NO_SELECTION
        : undefined;
  const clip = (
    label: string,
    iconName: string,
    key: string,
    run: () => void,
    needsSelection: boolean,
    edits: boolean,
  ): PopupEntry => ({
    kind: "item",
    label,
    icon: icon(iconName),
    hint: firstKeyboardHint({ key }),
    disabled: disabled(needsSelection, edits),
    run,
  });
  return joinGroups([
    link ? linkEntries(link, actions) : [],
    task && !readOnly
      ? commandItem(
          input,
          "Task: Cycle State",
          "Cycle task state",
          "square-check-big",
        )
      : [],
    hasSelection && !readOnly
      ? SELECTION_COMMANDS.flatMap(([name, label, iconName]) =>
          commandItem(input, name, label, iconName),
        )
      : [],
    [
      clip("Cut", "scissors", "Mod-x", actions.cut, true, true),
      clip("Copy", "copy", "Mod-c", actions.copy, true, false),
      ...(input.canPaste === false
        ? []
        : [
            clip(
              "Paste",
              "clipboard-paste",
              "Mod-v",
              actions.paste,
              false,
              true,
            ),
          ]),
      ...commandItem(input, "Editor: Select All", "Select all", "text-select"),
    ],
    [
      ...(readOnly
        ? []
        : [
            {
              kind: "item" as const,
              label: "Insert…",
              icon: icon("slash"),
              hint: "/",
              run: actions.insert,
            },
          ]),
      ...commandItem(
        input,
        "Open Command Palette",
        "Command palette",
        "terminal",
      ),
    ],
  ]);
}

/** The menu over the top bar and page title */
export function pageMenuEntries(input: PageMenuInput): PopupEntry[] {
  const { commands, pageName, isDocument, actions } = input;
  return joinGroups([
    [
      ...commandItem(
        input,
        isDocument ? "Document: Rename Document" : "Page: Rename",
        isDocument ? "Rename document" : "Rename page",
        "pencil",
      ),
      ...commandItem(input, "Page: Copy", "Duplicate page", "copy"),
      ...commandItem(
        input,
        isDocument ? "Document: Delete" : "Page: Delete",
        isDocument ? "Delete document" : "Delete page",
        "trash",
      ),
    ],
    pageName
      ? [
          {
            kind: "item",
            label: isDocument ? "Copy document name" : "Copy page name",
            icon: icon("copy"),
            run: () => actions.copyText(pageName),
          },
          {
            kind: "item",
            label: isDocument ? "Copy document link" : "Copy page link",
            icon: icon("link"),
            run: () => actions.copyText(`[[${pageName}]]`),
          },
        ]
      : [],
    generalEntries({ commands, actions }),
  ]);
}

/** The menu over any other part of the page */
export function generalEntries(input: {
  commands: MenuCommands;
  actions: MenuActions;
}): PopupEntry[] {
  return [
    ...commandItem(
      input,
      "Open Command Palette",
      "Command palette",
      "terminal",
    ),
    ...commandItem(input, "Navigate: Page Picker", "Go to page…", "file-text"),
    ...commandItem(
      input,
      "Navigate: Anything Picker",
      "Go to anything…",
      "search",
    ),
  ];
}
