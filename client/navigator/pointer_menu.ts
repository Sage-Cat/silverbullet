import type { RowMenuItem } from "../../plug-api/ui/row_menu.tsx";
import { openPopupMenu } from "../components/popup_menu.ts";

/**
 * Opens a menu of row actions at a point, as a right click does. The popup
 * menu hangs off an element, so a zero-size one is parked at the pointer for
 * as long as the menu is open.
 */
export function openPointerMenu(
  x: number,
  y: number,
  items: RowMenuItem[],
  onClose?: () => void,
): () => void {
  const anchor = document.createElement("div");
  anchor.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:0;height:0;pointer-events:none`;
  document.body.append(anchor);
  return openPopupMenu(
    anchor,
    items.map((item) => ({
      kind: "item",
      label: item.label,
      icon: () => item.icon?.cloneNode(true) ?? "",
      disabled: item.disabled ? "Unavailable" : undefined,
      run: item.run,
    })),
    {
      align: "start",
      onClose: () => {
        anchor.remove();
        onClose?.();
      },
    },
  );
}
