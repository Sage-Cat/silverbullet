import { describe, expect, it } from "vitest";
import type { ActionMeta } from "../types.ts";
import { findRowAction, rowShortcutOf } from "./row_shortcuts.ts";

const key = (k: string, over: Partial<KeyboardEvent> = {}) => ({
  key: k,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...over,
});

describe("rowShortcutOf", () => {
  it("maps Delete and F2", () => {
    expect(rowShortcutOf(key("Delete"))).toBe("delete");
    expect(rowShortcutOf(key("F2"))).toBe("rename");
    expect(rowShortcutOf(key("Backspace", { metaKey: true }))).toBe("delete");
  });
  it("ignores other keys and modified chords", () => {
    expect(rowShortcutOf(key("Backspace"))).toBeUndefined();
    expect(rowShortcutOf(key("Delete", { shiftKey: true }))).toBeUndefined();
    expect(rowShortcutOf(key("Delete", { ctrlKey: true }))).toBeUndefined();
    expect(rowShortcutOf(key("F2", { altKey: true }))).toBeUndefined();
  });
});

describe("findRowAction", () => {
  const action = (label: string, over: Partial<ActionMeta> = {}) =>
    ({ label, icon: "x", hasWhen: false, ...over }) as ActionMeta;
  const actions = [
    action("New page here", { hasWhen: true }),
    action("Rename", { requireMode: "rw" }),
    action("Delete", { requireMode: "rw", hasWhen: true }),
    action("Delete page", { requireMode: "rw", hasWhen: true }),
    action("Delete folder", { requireMode: "rw", hasWhen: true }),
  ];

  it("finds the rename action", () => {
    expect(findRowAction(actions, undefined, false, "rename")).toBe(1);
  });
  it("honors the when mask, taking the first applicable delete", () => {
    expect(
      findRowAction(actions, [true, true, false, true, true], false, "delete"),
    ).toBe(3);
    expect(
      findRowAction(actions, [true, true, false, false, true], false, "delete"),
    ).toBe(4);
  });
  it("finds nothing when no delete applies, or when read-only", () => {
    expect(
      findRowAction(
        actions,
        [true, true, false, false, false],
        false,
        "delete",
      ),
    ).toBeUndefined();
    expect(findRowAction(actions, undefined, true, "rename")).toBeUndefined();
    expect(
      findRowAction(undefined, undefined, false, "rename"),
    ).toBeUndefined();
  });
});
