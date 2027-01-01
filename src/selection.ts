import type { DragZone } from "./dragZones";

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
 * What the Pin button does for the current selection (1.0.87: folders can be
 * pinned too). Every selected note and folder is a candidate. When all of
 * them are already pinned the button unpins them all, otherwise it pins the
 * ones not pinned yet. An empty selection does nothing.
 */
export function selectionPinPlan(
	entries: SelectionEntry[],
	pinned: ReadonlySet<string>
): PinPlan {
	const paths = entries.map((e) => e.path);
	if (paths.length === 0) return { action: "none", paths: [] };
	const unpinned = paths.filter((p) => !pinned.has(p));
	if (unpinned.length === 0) return { action: "unpin", paths };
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

/** Which header the view draws (#16). */
export type HeaderVariant = "normal" | "drag" | "selection";

/**
 * Which header to draw. Selection mode draws the selection bar (Done / N
 * selected on the left, its actions on the right). A drag from a plain row
 * keeps the normal header on the left (back block, title, shortcuts) and
 * swaps only the right-hand actions for the drop buttons (#16, 1.0.84).
 */
export function headerVariant(selectionMode: boolean, dragging: boolean): HeaderVariant {
	if (selectionMode) return "selection";
	return dragging ? "drag" : "normal";
}

/**
 * The drop buttons on the right of the header during a plain drag, in
 * display order (#16, 1.0.84). Pin is only there when the dragged set has
 * files to pin or unpin.
 */
export function dragActionZones(pinAvailable: boolean): DragZone[] {
	return pinAvailable ? ["move", "pin", "trash"] : ["move", "trash"];
}

/**
 * Whether a navigation keeps the selection (#16, 1.0.85). Only a spring
 * navigation during a drag keeps it, so the selection bar and its drop
 * buttons stay for the whole drag. Every other navigation clears it, as before.
 */
export function navigationKeepsSelection(spring: boolean, dragging: boolean): boolean {
	return spring && dragging;
}

/**
 * The line under the delete question when folders are selected, so the user
 * knows how much goes with them. "" when no folder is selected.
 */
export function folderContentsNote(folders: number, files: number): string {
	if (folders === 0) return "";
	const what = folders === 1 ? "1 folder" : `${folders} folders`;
	const inside =
		files === 0 ? "no files" : files === 1 ? "1 file" : `${files} files`;
	return `Includes ${what} with ${inside} inside.`;
}
