import type { CommandHook } from "./plugos/hooks/command.ts";
import { dashboardUrl } from "./dashboard_navigation.ts";

/**
 * "Navigate: Switch Space" opens the Dashboard, which lists the spaces of a
 * multi-space server. A single-space server has no such page, so the command
 * is only registered when other space roots share this origin or the server
 * is account-managed.
 */
export function registerSwitchSpaceCommand(
  hook: CommandHook,
  bootConfig: { spacePrefixes?: string[]; accountManaged?: boolean },
  navigate: (url: string) => void = (url) => {
    location.href = url;
  },
): void {
  if (!bootConfig.accountManaged && !bootConfig.spacePrefixes?.length) {
    return;
  }
  hook.registerCommand({
    name: "Navigate: Switch Space",
    menu: {
      location: "navigate",
      group: "9_spaces",
      order: 1,
      label: "Switch Space...",
    },
    run: async () => {
      navigate(await dashboardUrl());
    },
  });
}
