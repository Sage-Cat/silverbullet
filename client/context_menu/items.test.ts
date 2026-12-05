import { expect, test, vi } from "vitest";
import type { PopupEntry } from "../components/popup_menu.ts";
import {
  editorMenuEntries,
  type MenuActions,
  type MenuCommands,
  pageMenuEntries,
} from "./items.ts";

const names = [
  "Text: Bold",
  "Text: Italic",
  "Text: Strikethrough",
  "Text: Code",
  "Text: Marker",
  "Text: Wiki Link",
  "Text: Link Selection",
  "Task: Cycle State",
  "Editor: Select All",
  "Open Command Palette",
  "Navigate: Page Picker",
  "Navigate: Anything Picker",
  "Page: Rename",
  "Page: Copy",
  "Page: Delete",
  "Document: Rename Document",
  "Document: Delete",
];
const commands: MenuCommands = new Map(
  names.map((n) => [n, n === "Text: Bold" ? { key: "Mod-b" } : {}]),
);

const actions = (): MenuActions => ({
  command: vi.fn(),
  cut: vi.fn(),
  copy: vi.fn(),
  paste: vi.fn(),
  insert: vi.fn(),
  copyText: vi.fn(),
  followLink: vi.fn(),
  openUrl: vi.fn(),
});

const labels = (entries: PopupEntry[]) =>
  entries.map((e) =>
    e.kind === "separator" ? "-" : "label" in e ? e.label : e.text,
  );
const item = (entries: PopupEntry[], label: string) => {
  const e = entries.find((x) => "label" in x && x.label === label);
  if (e?.kind !== "item") throw new Error(`no item ${label}`);
  return e;
};

const base = {
  commands,
  hasSelection: false,
  readOnly: false,
  task: false,
};

test("plain text: clipboard, select all, insert, palette; copy and cut disabled", () => {
  const entries = editorMenuEntries({ ...base, actions: actions() });
  expect(labels(entries)).toEqual([
    "Cut",
    "Copy",
    "Paste",
    "Select all",
    "-",
    "Insert…",
    "Command palette",
  ]);
  expect(item(entries, "Cut").disabled).toBeTruthy();
  expect(item(entries, "Copy").disabled).toBeTruthy();
  expect(item(entries, "Paste").disabled).toBeUndefined();
});

test("a selection adds formatting, with the command's shortcut as hint", () => {
  const a = actions();
  const entries = editorMenuEntries({
    ...base,
    hasSelection: true,
    actions: a,
  });
  expect(labels(entries).slice(0, 8)).toEqual([
    "Bold",
    "Italic",
    "Strikethrough",
    "Code",
    "Highlight",
    "Link to page",
    "Link to URL",
    "-",
  ]);
  expect(item(entries, "Bold").hint).toMatch(/b/i);
  expect(item(entries, "Copy").disabled).toBeUndefined();
  item(entries, "Italic").run!();
  expect(a.command).toHaveBeenCalledWith("Text: Italic");
  item(entries, "Cut").run!();
  expect(a.cut).toHaveBeenCalled();
});

test("a wiki link and a URL under the pointer", () => {
  const a = actions();
  const wiki = editorMenuEntries({
    ...base,
    link: { kind: "wiki", text: "[[P]]", name: "P" },
    actions: a,
  });
  expect(labels(wiki).slice(0, 4)).toEqual([
    "Open",
    "Open in new window",
    "Copy link",
    "-",
  ]);
  item(wiki, "Open in new window").run!();
  expect(a.followLink).toHaveBeenCalledWith(true);
  item(wiki, "Copy link").run!();
  expect(a.copyText).toHaveBeenCalledWith("[[P]]");

  const url = editorMenuEntries({
    ...base,
    link: { kind: "url", text: "x", url: "https://e.x", external: true },
    actions: a,
  });
  expect(labels(url).slice(0, 3)).toEqual([
    "Open",
    "Open in new tab",
    "Copy link",
  ]);
  item(url, "Open in new tab").run!();
  expect(a.openUrl).toHaveBeenCalledWith("https://e.x");

  const local = editorMenuEntries({
    ...base,
    link: { kind: "url", text: "x", url: "A/B", external: false },
    actions: a,
  });
  expect(labels(local).slice(0, 2)).toEqual(["Open", "Copy link"]);
});

test("a task adds its toggle", () => {
  const entries = editorMenuEntries({
    ...base,
    task: true,
    actions: actions(),
  });
  expect(labels(entries)[0]).toBe("Cycle task state");
});

test("read-only: no editing items, copy stays", () => {
  const entries = editorMenuEntries({
    ...base,
    hasSelection: true,
    readOnly: true,
    task: true,
    actions: actions(),
  });
  expect(labels(entries)).not.toContain("Bold");
  expect(labels(entries)).not.toContain("Cycle task state");
  expect(labels(entries)).not.toContain("Insert…");
  expect(item(entries, "Cut").disabled).toBe("Read-only");
  expect(item(entries, "Paste").disabled).toBe("Read-only");
  expect(item(entries, "Copy").disabled).toBeUndefined();
});

test("commands that do not exist leave no item", () => {
  const entries = editorMenuEntries({
    ...base,
    commands: new Map(),
    actions: actions(),
  });
  expect(labels(entries)).toEqual(["Cut", "Copy", "Paste", "-", "Insert…"]);
});

test("Paste is left out when the browser cannot read the clipboard", () => {
  const entries = editorMenuEntries({
    ...base,
    canPaste: false,
    actions: actions(),
  });
  expect(labels(entries)).toContain("Copy");
  expect(labels(entries)).toContain("Cut");
  expect(labels(entries)).not.toContain("Paste");
});

test("page menu: page commands, names and links, then navigation", () => {
  const a = actions();
  const entries = pageMenuEntries({
    commands,
    pageName: "Folder/Note",
    isDocument: false,
    actions: a,
  });
  expect(labels(entries)).toEqual([
    "Rename page",
    "Duplicate page",
    "Delete page",
    "-",
    "Copy page name",
    "Copy page link",
    "-",
    "Command palette",
    "Go to page…",
    "Go to anything…",
  ]);
  item(entries, "Copy page link").run!();
  expect(a.copyText).toHaveBeenCalledWith("[[Folder/Note]]");
  item(entries, "Delete page").run!();
  expect(a.command).toHaveBeenCalledWith("Page: Delete");
});

test("page menu for a document uses the document commands", () => {
  const a = actions();
  const entries = pageMenuEntries({
    commands,
    pageName: "d.png",
    isDocument: true,
    actions: a,
  });
  item(entries, "Rename document").run!();
  expect(a.command).toHaveBeenCalledWith("Document: Rename Document");
  item(entries, "Delete document").run!();
  expect(a.command).toHaveBeenCalledWith("Document: Delete");
});
