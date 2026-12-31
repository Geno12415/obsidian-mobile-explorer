// Pure gates for the one "Show thumbnails" master setting (#26 follow-up).
// No Obsidian imports here, so these run under plain vitest.

import { isImageExtension } from "./preview";
import { mediaThumbKind } from "./mediaThumb";

export interface ThumbnailGateSettings {
	showThumbnails: boolean;
	showNotePreview: boolean;
	showNotePreviewThumbnails: boolean;
}

/** Images embedded in a note's preview rows. */
export function allowNoteImageThumbs(s: ThumbnailGateSettings): boolean {
	return s.showThumbnails && s.showNotePreview && s.showNotePreviewThumbnails;
}

/** Image files shown as their own thumbnail. Still needs Show note preview. */
export function allowImageFileThumb(
	s: ThumbnailGateSettings,
	extension: string
): boolean {
	return s.showThumbnails && s.showNotePreview && isImageExtension(extension);
}

/** Video first frame or PDF first page in a row. No note preview needed. */
export function allowMediaRowThumb(
	s: ThumbnailGateSettings,
	extension: string
): boolean {
	return s.showThumbnails && mediaThumbKind(extension) !== null;
}
