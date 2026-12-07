import { isValidName } from "./ref.ts";
import { fileName } from "./resolve.ts";

/** Notes, editable canvases and plug bundles are space content. */
export function isAttachment(path: string): boolean {
  return !/\.(?:md|excalidraw|canvas(?:\.json)?|plug\.js)$/i.test(path);
}

export function isInAttachmentFolder(path: string, folder: string): boolean {
  return !!folder && path.startsWith(`${folder}/`);
}

/** Keep paths already in the attachment folder; route other paths by name. */
export function attachmentPath(path: string, folder: string): string {
  if (!isValidName(folder) || isInAttachmentFolder(path, folder)) return path;
  return `${folder}/${fileName(path)}`;
}
