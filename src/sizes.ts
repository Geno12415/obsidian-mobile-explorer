/**
 * Pure helpers for size sort, file size and attachment count (#5).
 * No Obsidian imports — unit-tested in tests/sizes.test.ts.
 */
import { fileExtension, isShownFile } from "./filters";
import { isSizeOrder, type SortOrder } from "./pins";

export interface SizeNode {
	files: { name: string; size: number }[];
	folders: SizeNode[];
}

/** Total bytes of the files in a folder and all its subfolders. */
export function folderSize(node: SizeNode, hideAttachments: boolean): number {
	let total = 0;
	for (const f of node.files) if (isShownFile(f.name, hideAttachments)) total += f.size;
	for (const child of node.folders) total += folderSize(child, hideAttachments);
	return total;
}

/** Human-readable size, e.g. "512 B", "12.5 KB", "1.4 MB". */
export function formatSize(bytes: number): string {
	const units = ["B", "KB", "MB", "GB", "TB"];
	let value = bytes;
	let unit = 0;
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit++;
	}
	const rounded = unit === 0 ? Math.round(value) : Math.round(value * 10) / 10;
	return `${rounded} ${units[unit]}`;
}

// Every embedded file except a Markdown note counts as an attachment, Canvas and Base included (owner, 2026-12-30).
const NOTE_EXTENSIONS = new Set(["md"]);

/**
 * Distinct non-note files among a note's embeds. Takes each embed already
 * resolved to the path of the file it opens, or null when it opens nothing.
 */
export function attachmentCount(resolvedPaths: (string | null)[]): number {
	const targets = new Set<string>();
	for (const path of resolvedPaths) {
		if (path && !NOTE_EXTENSIONS.has(fileExtension(path))) targets.add(path);
	}
	return targets.size;
}

/**
 * File type shown in a file row's meta line. Only Markdown notes can show it
 * ("MD", #22, when the option is on). Other files' type is no longer in the
 * meta line: it is the label on the title line (#25), so it never appears here.
 */
export function metaExtension(ext: string, showNoteExtension: boolean): string | null {
	if (ext !== "md") return null;
	return showNoteExtension ? "MD" : null;
}

/** Whether the list shows anything that changes when a note is edited (size or attachments). */
export function showsFileStats(settings: {
	showFileSize: boolean;
	showAttachmentCount: boolean;
	sortOrder: SortOrder;
}): boolean {
	return settings.showFileSize || settings.showAttachmentCount || isSizeOrder(settings.sortOrder);
}
