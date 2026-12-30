/**
 * Pure helpers for size sort, file size and attachment count (#5).
 * No Obsidian imports — unit-tested in tests/sizes.test.ts.
 */
import { fileExtension, isShownFile } from "./filters";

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

const NOTE_EXTENSIONS = new Set(["", "md", "canvas", "base"]);

/** Distinct non-Markdown files among a note's embed links (Obsidian's embeds[].link). */
export function attachmentCount(embedLinks: string[]): number {
	const targets = new Set<string>();
	for (const link of embedLinks) {
		const target = link.split(/[#|]/)[0];
		if (!NOTE_EXTENSIONS.has(fileExtension(target))) targets.add(target);
	}
	return targets.size;
}
