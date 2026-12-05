// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import yaml from "js-yaml";
import { expect, test } from "vitest";
import type { Command } from "../types/command.ts";
import { CommandHook } from "./plugos/hooks/command.ts";
import { registerEditorCommands } from "./editor_commands.ts";
import { registerNavigatorCommands } from "./navigator/commands.ts";
import type { Client } from "./client.ts";

/** Normalizes a key spec the way CodeMirror's keymap does: modifier order and case do not matter. */
function normalize(spec: string): string {
  return spec.split(/\s+/).map(normalizeStroke).join(" ");
}

function normalizeStroke(spec: string): string {
  const parts = spec.split(/-(?!$)/);
  const key = parts.pop()!;
  const mods = new Set<string>();
  for (const m of parts) {
    const l = m.toLowerCase();
    if (l === "alt" || l === "a") mods.add("Alt");
    else if (l === "ctrl" || l === "control" || l === "c" || l === "mod") {
      mods.add("Ctrl");
    } else if (l === "meta" || l === "cmd" || l === "m") mods.add("Meta");
    else if (l === "shift" || l === "s") mods.add("Shift");
    else throw new Error(`Unknown modifier in ${spec}`);
  }
  const order = ["Alt", "Ctrl", "Meta", "Shift"].filter((m) => mods.has(m));
  return [...order, key.length === 1 ? key.toLowerCase() : key].join("-");
}

function keysOf(def: Command): string[] {
  return [def.key ?? []]
    .flat()
    .filter((k) => k !== "")
    .map(normalize);
}

function builtInCommands(): Command[] {
  const hook = new CommandHook(false, new Map(), false, true);
  registerEditorCommands({} as Client, hook);
  registerNavigatorCommands(hook, true);
  const manifest = yaml.load(
    readFileSync(
      join(import.meta.dirname, "../plugs/editor/editor.plug.yaml"),
      "utf8",
    ),
  ) as { functions: Record<string, { command?: Command }> };
  const commands = [...hook.buildAllCommands().values()];
  for (const fn of Object.values(manifest.functions)) {
    if (fn.command) commands.push(fn.command);
  }
  return commands;
}

/** Whether two commands can both be live in the same editor. */
function overlap(a: Command, b: Command): boolean {
  const ra = a.requireEditor;
  const rb = b.requireEditor;
  return (
    ra === undefined ||
    rb === undefined ||
    ra === rb ||
    ra === "any" ||
    rb === "any"
  );
}

test("built-in non-mac key bindings do not collide", () => {
  const byKey = new Map<string, Command[]>();
  for (const def of builtInCommands()) {
    for (const key of keysOf(def)) {
      byKey.set(key, [...(byKey.get(key) ?? []), def]);
    }
  }
  const collisions: string[] = [];
  for (const [key, defs] of byKey) {
    for (let i = 0; i < defs.length; i++) {
      for (let j = i + 1; j < defs.length; j++) {
        if (overlap(defs[i], defs[j])) {
          collisions.push(`${key}: ${defs[i].name} / ${defs[j].name}`);
        }
      }
    }
  }
  expect(collisions).toEqual([]);
});

test("normalize ignores modifier order and case", () => {
  expect(normalize("Shift-Ctrl-e")).toBe(normalize("Ctrl-Shift-E"));
  expect(normalize("Mod-p")).toBe(normalize("Ctrl-p"));
});
