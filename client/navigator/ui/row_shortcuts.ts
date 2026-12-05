import type { ActionMeta } from "../types.ts";

/** Keyboard shortcuts that run a row's own action, as in a file explorer. */
export type RowShortcut = "delete" | "rename";

const ACTION_LABEL: Record<RowShortcut, RegExp> = {
  delete: /^delete\b/i,
  rename: /^rename\b/i,
};

/**
 * The shortcut a keydown stands for: Delete (Cmd-Backspace) deletes the
 * selected row, F2 renames it. Never with other modifiers, so editing
 * chords keep their meaning.
 */
export function rowShortcutOf(e: {
  key: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}): RowShortcut | undefined {
  if (e.ctrlKey || e.altKey || e.shiftKey) return undefined;
  if (e.key === "Delete" && !e.metaKey) return "delete";
  if (e.key === "Backspace" && e.metaKey) return "delete";
  if (e.key === "F2" && !e.metaKey) return "rename";
  return undefined;
}

/**
 * The index of the first action the shortcut stands for that applies to the
 * row, by the same rules as its ⋯ menu: allowed in this mode, and its `when`
 * (if any) agreed, per `mask`.
 */
export function findRowAction(
  actions: ActionMeta[] | undefined,
  mask: boolean[] | undefined,
  readOnly: boolean,
  shortcut: RowShortcut,
): number | undefined {
  const index = (actions ?? []).findIndex(
    (action, i) =>
      ACTION_LABEL[shortcut].test(action.label) &&
      !(readOnly && action.requireMode === "rw") &&
      (!action.hasWhen || mask?.[i] === true),
  );
  return index < 0 ? undefined : index;
}
