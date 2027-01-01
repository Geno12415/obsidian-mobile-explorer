// Pure rules for the folder view mode (#16) and the 3-level thumbnail setting
// (#26). No Obsidian imports here, so these run under plain vitest.

import { isImageExtension } from "./preview";
import { mediaThumbKind } from "./mediaThumb";

/**
 * "list" is the plain row list (default). "grid" is "List + image grid":
 * image and video files leave the rows and sit in a grid at the end of the
 * folder. "tiles" is the full Grid (#43): folders and notes are tiles too, in
 * the same grid, so nothing is a row.
 */
export type ViewMode = "list" | "grid" | "tiles";

export const DEFAULT_VIEW_MODE: ViewMode = "list";

/**
 * 1 = images and video. 2 = images, video and PDF. 3 = no thumbnails. In the
 * grid, level 3 shows the file-type icon and name instead of a picture.
 */
export type ThumbnailLevel = 1 | 2 | 3;

export const DEFAULT_THUMBNAIL_LEVEL: ThumbnailLevel = 2;

/** Kinds of file a thumbnail gate can ask about. */
export type ThumbnailKind = "image" | "video" | "pdf";

export function normalizeViewMode(value: unknown): ViewMode {
	if (value === "grid" || value === "tiles") return value;
	return "list";
}

/** True for the full Grid (#43), where folders and notes are tiles too. */
export function isTilesMode(mode: ViewMode): boolean {
	return mode === "tiles";
}

export function normalizeThumbnailLevel(value: unknown): ThumbnailLevel {
	if (value === 1 || value === 2 || value === 3) return value;
	return DEFAULT_THUMBNAIL_LEVEL;
}

/**
 * The level to use after the view mode changes. Switching to "List + image
 * grid" while level 3 is set moves the level to 2, so the grid shows pictures.
 * An explicit level 3 chosen while already in the grid is kept (the caller
 * only applies this on a change of mode).
 */
export function thumbnailLevelForViewChange(
	next: ViewMode,
	level: ThumbnailLevel
): ThumbnailLevel {
	return next === "grid" && level === 3 ? 2 : level;
}

/** Whether a file of this extension is drawn in the grid rather than as a row. */
export function isGridMediaExtension(extension: string): boolean {
	return isImageExtension(extension) || mediaThumbKind(extension) === "video";
}

/**
 * Splits items (already in sort order) into normal rows and grid items. In the
 * list mode every item is a row. In the grid mode image and video items are
 * grid items, kept in their sort order; everything else stays a row, also in
 * its sort order. Folders should be passed as `null` from extensionOf.
 */
export function splitForViewMode<T>(
	items: readonly T[],
	mode: ViewMode,
	extensionOf: (item: T) => string | null
): { rows: T[]; grid: T[] } {
	if (mode === "tiles") return { rows: [], grid: [...items] };
	if (mode !== "grid") return { rows: [...items], grid: [] };
	const rows: T[] = [];
	const grid: T[] = [];
	for (const item of items) {
		const ext = extensionOf(item);
		if (ext !== null && isGridMediaExtension(ext)) grid.push(item);
		else rows.push(item);
	}
	return { rows, grid };
}

/**
 * What a thumbnail gate allows at a level. Level 1 covers images and video,
 * level 2 adds PDF, level 3 allows nothing.
 */
export function thumbnailLevelAllows(
	level: ThumbnailLevel,
	kind: ThumbnailKind
): boolean {
	if (level === 3) return false;
	if (kind === "pdf") return level === 2;
	return true;
}

/**
 * Whether a grid cell shows a picture (image or video frame, from the loader)
 * or the file-type icon and name. Only images and videos are in the grid.
 */
export function gridCellShowsPicture(
	level: ThumbnailLevel,
	extension: string
): boolean {
	if (!isGridMediaExtension(extension)) return false;
	const kind: ThumbnailKind = isImageExtension(extension) ? "image" : "video";
	return thumbnailLevelAllows(level, kind);
}
