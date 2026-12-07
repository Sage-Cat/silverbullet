import { notFoundError } from "@silverbulletmd/silverbullet/constants";
import {
  attachmentPath,
  isAttachment,
  isInAttachmentFolder,
} from "../../../plug-api/lib/attachment_path.ts";
import {
  encodePageURI,
  encodeRef,
  isValidName,
  isValidPath,
  parseToRef,
  type Path,
} from "../../../plug-api/lib/ref.ts";
import {
  isLocalURL,
  resolveMarkdownLink,
  stripMarkdownLinkBrackets,
} from "../../../plug-api/lib/resolve.ts";
import { collectNodesMatching } from "../../../plug-api/lib/tree.ts";
import { parseMarkdown } from "../../markdown_parser/parser.ts";

export type DroppedFile = { path: string; file: File };

function validUploadPath(path: string): boolean {
  return isValidName(path) || isValidPath(path);
}

export async function uploadPathExists(
  getMeta: (path: string) => Promise<unknown>,
  path: string,
): Promise<boolean> {
  try {
    await getMeta(path);
    return true;
  } catch (error) {
    if (error instanceof Error && error.message === notFoundError.message)
      return false;
    throw error;
  }
}

export type UploadDependencies = {
  prompt: (message: string, initial: string) => Promise<string | undefined>;
  exists: (path: string) => Promise<boolean>;
  writePage: (name: string, content: string) => Promise<unknown>;
  writeDocument: (name: string, content: Uint8Array) => Promise<unknown>;
  notify: (message: string, type?: "error" | "info") => void;
  refresh: () => void;
  maxSizeBytes: number;
  attachmentFolder?: string;
};

export async function collectDroppedFiles(
  transfer: DataTransfer,
): Promise<DroppedFile[]> {
  const items = [...transfer.items].filter((item) => item.kind === "file");
  const entries = items
    .map((item) => item.webkitGetAsEntry?.())
    .filter((entry): entry is FileSystemEntry => !!entry);
  if (entries.length !== items.length || entries.length === 0) {
    return [...transfer.files].map((file) => ({ path: file.name, file }));
  }
  const files: DroppedFile[] = [];
  async function visit(entry: FileSystemEntry, prefix: string): Promise<void> {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject),
      );
      files.push({ path, file });
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    while (true) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
        reader.readEntries(resolve, reject),
      );
      if (batch.length === 0) break;
      for (const child of batch) await visit(child, path);
    }
  }
  try {
    for (const entry of entries) await visit(entry, "");
  } catch (error) {
    if (
      !entries.every((entry) => entry.isFile) ||
      transfer.files.length !== entries.length
    )
      throw error;
    return [...transfer.files].map((file) => ({ path: file.name, file }));
  }
  return files;
}

function relinkDroppedAttachments(
  text: string,
  page: string,
  moved: Map<string, string>,
): string {
  if (moved.size === 0) return text;
  const targets = collectNodesMatching(
    parseMarkdown(text),
    (node) => node.type === "URL" || node.type === "WikiLinkPage",
  );
  for (const node of targets.reverse()) {
    const raw = text.slice(node.from, node.to);
    let replacement: string;
    if (node.type === "WikiLinkPage") {
      const ref = parseToRef(raw);
      if (!ref) continue;
      const path = moved.get(ref.path);
      if (!path) continue;
      replacement = encodeRef({ ...ref, path: path as Path });
    } else {
      const url = stripMarkdownLinkBrackets(raw);
      const separator = url.search(/[?#]/);
      const path = separator < 0 ? url : url.slice(0, separator);
      const suffix = separator < 0 ? "" : url.slice(separator);
      if (!path || !isLocalURL(path) || path.startsWith("//")) continue;
      let destination: string | undefined;
      try {
        destination = moved.get(
          resolveMarkdownLink(page, decodeURIComponent(path)),
        );
      } catch {
        continue;
      }
      if (!destination) continue;
      replacement = `/${encodePageURI(destination).replaceAll("(", "%28").replaceAll(")", "%29")}${suffix}`;
      if (raw.startsWith("<")) replacement = `<${replacement}>`;
    }
    text = text.slice(0, node.from) + replacement + text.slice(node.to);
  }
  return text;
}

export async function uploadFiles(
  files: DroppedFile[],
  folder: string,
  dependencies: UploadDependencies,
): Promise<void> {
  const {
    prompt,
    exists,
    writePage,
    writeDocument,
    notify,
    refresh,
    maxSizeBytes,
    attachmentFolder = "",
  } = dependencies;
  if (files.length === 0) {
    notify("No files to upload", "info");
    return;
  }
  const routeAttachments =
    isValidName(attachmentFolder) &&
    files.some((item) => isAttachment(item.path));
  const allAttachments =
    routeAttachments && files.every((item) => isAttachment(item.path));
  const initialFolder =
    allAttachments &&
    folder !== attachmentFolder &&
    !isInAttachmentFolder(folder, attachmentFolder)
      ? attachmentFolder
      : folder;
  const location = routeAttachments
    ? `attachments go to ${attachmentFolder}/`
    : "empty for Space root";
  const destination = await prompt(
    `Upload ${files.length} file${files.length === 1 ? "" : "s"} to folder (${location})`,
    initialFolder,
  );
  if (destination === undefined) return;
  const base = destination.trim();
  if (base && !validUploadPath(base)) {
    notify(`Invalid upload folder: ${base}`, "error");
    return;
  }
  const paths = new Set<string>();
  const planned: (DroppedFile & { originalPath: string })[] = [];
  const movedAttachments = new Map<string, string>();
  for (const item of files) {
    const originalPath = base ? `${base}/${item.path}` : item.path;
    let path = originalPath;
    const routeTo =
      routeAttachments && isAttachment(item.path) ? attachmentFolder : "";
    if (routeTo && !isInAttachmentFolder(path, routeTo)) {
      path = `${routeTo}/${item.path}`;
    }
    if (!validUploadPath(path) || item.file.size > maxSizeBytes) {
      notify(`Invalid or oversized upload: ${item.path}`, "error");
      return;
    }
    while (await exists(path)) {
      const replacement = await prompt(
        `File exists. Keep path to replace, or enter a new path`,
        path,
      );
      if (replacement === undefined) return;
      const next = replacement.trim();
      if (!validUploadPath(next)) {
        notify(`Invalid upload path: ${next}`, "error");
        return;
      }
      if (next === path) break;
      path = attachmentPath(next, routeTo);
    }
    if (paths.has(path)) {
      notify(`Duplicate upload path: ${path}`, "error");
      return;
    }
    paths.add(path);
    if (routeTo && path !== originalPath)
      movedAttachments.set(originalPath, path);
    planned.push({ ...item, path, originalPath });
  }
  let uploaded = 0;
  let failed = 0;
  for (const item of planned) {
    try {
      if (item.path.endsWith(".md")) {
        const text = relinkDroppedAttachments(
          await item.file.text(),
          item.originalPath,
          movedAttachments,
        );
        await writePage(item.path.slice(0, -3), text);
      } else {
        await writeDocument(
          item.path,
          new Uint8Array(await item.file.arrayBuffer()),
        );
      }
      uploaded++;
    } catch (error) {
      failed++;
      notify(`Upload failed for ${item.path}: ${String(error)}`, "error");
    }
  }
  refresh();
  notify(
    `Uploaded ${uploaded} file${uploaded === 1 ? "" : "s"}${failed ? `; ${failed} failed` : ""}`,
    failed ? "error" : "info",
  );
}
