import { expect, test, vi } from "vitest";
import { registerSwitchSpaceCommand } from "./switch_space_command.ts";

function register(bootConfig: object, navigate = vi.fn()) {
  const commands = new Map<string, any>();
  registerSwitchSpaceCommand(
    { registerCommand: (c: any) => commands.set(c.name, c) } as any,
    bootConfig,
    navigate,
  );
  return { commands, navigate };
}

test("a single-space server has no Switch Space command", () => {
  expect(register({}).commands.size).toBe(0);
  expect(register({ spacePrefixes: [] }).commands.size).toBe(0);
});

test("a multi-space server opens the Dashboard from Switch Space", async () => {
  const { commands, navigate } = register({ spacePrefixes: ["/work"] });
  const command = commands.get("Navigate: Switch Space");
  expect(command.key).toBeUndefined();
  expect(command.menu.location).toBe("navigate");
  vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
  await command.run();
  vi.unstubAllGlobals();
  expect(navigate).toHaveBeenCalledWith("/.dashboard");
});
