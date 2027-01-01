/**
 * How many lines of a file's name show in the list (#42). The default of 1
 * is today's look: one line cut with an ellipsis. The same count is used by
 * the row and by the card held under the finger while dragging, so the two
 * always match. Folder names always stay on one line.
 */
export const TITLE_LINES_DEFAULT = 1;
export const TITLE_LINES_MIN = 1;
export const TITLE_LINES_MAX = 3;

/** A whole number from 1 to 3; anything else falls back to the default. */
export function clampTitleLines(value: unknown): number {
	const n = typeof value === "number" ? Math.round(value) : NaN;
	if (!Number.isFinite(n)) return TITLE_LINES_DEFAULT;
	return Math.min(TITLE_LINES_MAX, Math.max(TITLE_LINES_MIN, n));
}

/** Lines for a row: files use the setting, folders always use one line. */
export function titleLinesFor(kind: "file" | "folder", setting: unknown): number {
	return kind === "file" ? clampTitleLines(setting) : 1;
}

/** Class that carries the line count on a row or on the drag ghost. */
export function titleLinesClass(lines: number): string {
	return `has-title-lines-${clampTitleLines(lines)}`;
}
