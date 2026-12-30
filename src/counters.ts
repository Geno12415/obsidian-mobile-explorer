/**
 * Pure helpers for counter display modes (#4).
 * No Obsidian imports — unit-tested in tests/counters.test.ts.
 */

export type CounterMode = "current" | "recursive" | "hidden";

export interface CountNode {
	/** Direct child folder names (or ids) — structure only. */
	folders: CountNode[];
	/** Direct child file names (already filtered for hideAttachments). */
	files: string[];
}

export interface FolderCounts {
	folders: number;
	files: number;
}

/** Direct children only. */
export function countCurrent(node: CountNode): FolderCounts {
	return { folders: node.folders.length, files: node.files.length };
}

/** All descendants: every nested folder and file. */
export function countRecursive(node: CountNode): FolderCounts {
	let folders = node.folders.length;
	let files = node.files.length;
	for (const child of node.folders) {
		const c = countRecursive(child);
		folders += c.folders;
		files += c.files;
	}
	return { folders, files };
}

/**
 * Text for a folder row badge.
 * - current / recursive: a single number (files + folders), like the existing UI
 * - hidden: empty string (caller hides the element)
 */
export function folderBadgeText(mode: CounterMode, counts: FolderCounts): string {
	if (mode === "hidden") return "";
	const n = counts.folders + counts.files;
	return String(n);
}

/**
 * Header subtitle for the open folder.
 * - current: "2 folders, 3 notes" (direct)
 * - recursive: "8 notes in 5 folders" when nested; falls back to current shape if no nesting
 * - hidden: ""
 *
 * Issue example for total: "8 notes, 15 notes in 5 folders" — we show the recursive
 * summary as "N notes in M folders" when there is at least one subfolder, else
 * the same "X folders, Y notes" form as current.
 */
export function headerSubtitle(mode: CounterMode, counts: FolderCounts, hasNested: boolean): string {
	if (mode === "hidden") return "";
	if (mode === "recursive" && hasNested) {
		const parts: string[] = [];
		if (counts.files > 0)
			parts.push(`${counts.files} note${counts.files !== 1 ? "s" : ""}`);
		if (counts.folders > 0)
			parts.push(`in ${counts.folders} folder${counts.folders !== 1 ? "s" : ""}`);
		// e.g. "15 notes in 5 folders" or "5 folders" if no notes
		if (counts.files > 0 && counts.folders > 0)
			return `${counts.files} note${counts.files !== 1 ? "s" : ""} in ${counts.folders} folder${counts.folders !== 1 ? "s" : ""}`;
		if (counts.files > 0)
			return `${counts.files} note${counts.files !== 1 ? "s" : ""}`;
		if (counts.folders > 0)
			return `${counts.folders} folder${counts.folders !== 1 ? "s" : ""}`;
		return "";
	}
	// current (or recursive with no nesting)
	const parts: string[] = [];
	if (counts.folders > 0)
		parts.push(`${counts.folders} folder${counts.folders !== 1 ? "s" : ""}`);
	if (counts.files > 0)
		parts.push(`${counts.files} note${counts.files !== 1 ? "s" : ""}`);
	return parts.join(", ");
}

/** True if the tree has any folder deeper than the root node. */
export function treeHasNested(node: CountNode): boolean {
	return node.folders.length > 0;
}
