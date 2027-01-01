/**
 * Pure helpers for the selection bar (#6): Select all + Pin/Unpin.
 * No Obsidian imports — unit-tested in tests/selection.test.ts.
 * Pin plan semantics adapted from File Tree Alternative 2.6.7
 * handlers.ts allFilesPinned/togglePinFiles (MIT, ozntel/file-tree-alternative).
 */

export interface SelectionEntry {
	path: string;
	isFile: boolean;
}

export interface PinPlan {
	action: "pin" | "unpin" | "none";
	paths: string[];
}

/**
 * What the Pin button does for the current selection: folders are never
 * pinned; when every selected file is already pinned the button unpins
 * them all, otherwise it pins the ones not pinned yet.
 */
export function selectionPinPlan(
	entries: SelectionEntry[],
	pinned: ReadonlySet<string>
): PinPlan {
	const files = entries.filter((e) => e.isFile).map((e) => e.path);
	if (files.length === 0) return { action: "none", paths: [] };
	const unpinned = files.filter((p) => !pinned.has(p));
	if (unpinned.length === 0) return { action: "unpin", paths: files };
	return { action: "pin", paths: unpinned };
}

/** True when every rendered row is selected (and there is at least one). */
export function allRowsSelected(
	renderedPaths: readonly string[],
	selected: ReadonlySet<string>
): boolean {
	return (
		renderedPaths.length > 0 &&
		renderedPaths.every((p) => selected.has(p))
	);
}

/**
 * Whether the selection bar (Done / N selected) replaces the normal header.
 * It shows in selection mode and for the whole of a drag (#16): the action
 * buttons on its right are the drop targets for pin, move and trash, and its
 * left block becomes the back block while dragging. A drag from a plain
 * (not selected) row shows it too, so the buttons are there to drop on.
 */
export function showSelectionBar(selectionMode: boolean, dragging: boolean): boolean {
	return selectionMode || dragging;
}
