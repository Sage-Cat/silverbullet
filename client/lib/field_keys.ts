type FieldKey = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">;

const NATIVE_COMMAND_KEYS = new Set(["a", "c", "v", "x", "z", "y"]);
const NATIVE_NAVIGATION_KEYS = new Set([
  "arrowleft",
  "arrowright",
  "arrowup",
  "arrowdown",
  "home",
  "end",
  "backspace",
  "delete",
]);

/**
 * Whether a native text field (input, textarea, ...) keeps a keydown for
 * itself instead of letting it reach the command keymap. Typing, navigation
 * and editing shortcuts stay with the field; command chords such as Cmd-K, F1
 * (the command palette) and Ctrl/Cmd-Alt-Arrow (history back/forward) are
 * forwarded.
 */
export function fieldHandlesNatively(ev: FieldKey): boolean {
  const key = ev.key.toLowerCase();
  if (key === "f1") return false;
  const cmd = ev.metaKey || ev.ctrlKey;
  if (cmd && ev.altKey && (key === "arrowleft" || key === "arrowright")) {
    return false;
  }
  return (
    !cmd || NATIVE_COMMAND_KEYS.has(key) || NATIVE_NAVIGATION_KEYS.has(key)
  );
}
