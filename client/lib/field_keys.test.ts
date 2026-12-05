import { expect, test } from "vitest";
import { fieldHandlesNatively } from "./field_keys.ts";

const key = (k: string, mods: object = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
});

test("typing and plain editing keys stay with the field", () => {
  for (const k of ["a", "Enter", "F2", "Escape", "ArrowLeft", "Delete"]) {
    expect(fieldHandlesNatively(key(k))).toBe(true);
  }
  expect(fieldHandlesNatively(key("c", { ctrlKey: true }))).toBe(true);
  expect(fieldHandlesNatively(key("ArrowLeft", { ctrlKey: true }))).toBe(true);
});

test("F1 reaches the command palette from any field", () => {
  expect(fieldHandlesNatively(key("F1"))).toBe(false);
});

test("Ctrl/Cmd-Alt-Arrow reach the history commands", () => {
  for (const k of ["ArrowLeft", "ArrowRight"]) {
    expect(fieldHandlesNatively(key(k, { ctrlKey: true, altKey: true }))).toBe(
      false,
    );
    expect(fieldHandlesNatively(key(k, { metaKey: true, altKey: true }))).toBe(
      false,
    );
  }
});

test("command chords are forwarded", () => {
  expect(fieldHandlesNatively(key("k", { ctrlKey: true }))).toBe(false);
});
