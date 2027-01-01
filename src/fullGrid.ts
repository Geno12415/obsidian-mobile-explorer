// Full Grid tile rules (#43, #44, #45). Pure: no Obsidian imports, so these
// run under plain vitest. The view asks these; it does not decide itself.

import { isImageExtension } from "./preview";
import { mediaThumbKind } from "./mediaThumb";
import { ThumbnailLevel, thumbnailLevelAllows } from "./viewMode";

/**
 * Tiles follow the Columns setting and never the Display size (#28, decided in
 * issue #46). The size slider changes the rows and menus only.
 */
export const TILES_FOLLOW_DISPLAY_SIZE = false;

/** What a tile shows in its square: a picture, a note's text, or the type icon. */
export type TileContent = "picture" | "excerpt" | "icon";

/** Notes are Markdown files. */
export function isNoteExtension(extension: string): boolean {
	return extension.toLowerCase() === "md";
}

/**
 * Note tiles show their text only when "Show note preview" is on and the
 * thumbnail level is not 3 (icon and name for every tile, #45).
 */
export function noteTileShowsExcerpt(
	level: ThumbnailLevel,
	showNotePreview: boolean
): boolean {
	return level !== 3 && showNotePreview;
}

/**
 * Media tiles show a picture when the thumbnail level allows their kind.
 * Images and videos follow levels 1 and 2; PDFs only level 2.
 */
export function mediaTileShowsPicture(level: ThumbnailLevel, extension: string): boolean {
	const ext = extension.toLowerCase();
	if (isImageExtension(ext)) return thumbnailLevelAllows(level, "image");
	const kind = mediaThumbKind(ext);
	return kind !== null && thumbnailLevelAllows(level, kind);
}

/**
 * The square of one tile. Anything that cannot show its picture or text keeps
 * the type icon and name, so a tile is never empty.
 */
export function tileContentFor(
	level: ThumbnailLevel,
	extension: string,
	showNotePreview: boolean
): TileContent {
	if (isNoteExtension(extension)) {
		return noteTileShowsExcerpt(level, showNotePreview) ? "excerpt" : "icon";
	}
	return mediaTileShowsPicture(level, extension) ? "picture" : "icon";
}
