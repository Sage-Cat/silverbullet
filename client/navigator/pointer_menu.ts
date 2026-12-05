import type { RowMenuItem } from "../../plug-api/ui/row_menu.tsx";
import { openPopupMenuAt } from "../components/popup_menu.ts";

/** Opens a menu of row actions at a point, as a right click does. */
export function openPointerMenu(
  x: number,
  y: number,
  items: RowMenuItem[],
  onClose?: () => void,
): () => void {
  return openPopupMenuAt(
    { x, y },
    items.map((item) => ({
      kind: "item",
      label: item.label,
      icon: () => item.icon?.cloneNode(true) ?? "",
      disabled: item.disabled ? "Unavailable" : undefined,
      run: item.run,
    })),
    { onClose },
  );
}
