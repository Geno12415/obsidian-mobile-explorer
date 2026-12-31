// Pure gates for the 3-level thumbnail setting (#26, #16). Level 1 = images and
// video, level 2 = plus PDF, level 3 = off. No Obsidian imports here, so these
// run under plain vitest.

import { isImageExtension } from "./preview";
import { mediaThumbKind } from "./mediaThumb";
import { thumbnailLevelAllows, type ThumbnailLevel } from "./viewMode";

export interface ThumbnailGateSettings {
	thumbnailLevel: ThumbnailLevel;
	showNotePreview: boolean;
	showNotePreviewThumbnails: boolean;
}

/** Images embedded in a note's preview rows. */
export function allowNoteImageThumbs(s: ThumbnailGateSettings): boolean {
	return (
		thumbnailLevelAllows(s.thumbnailLevel, "image") &&
		s.showNotePreview &&
		s.showNotePreviewThumbnails
	);
}

/** Image files shown as their own thumbnail. Still needs Show note preview. */
export function allowImageFileThumb(
	s: ThumbnailGateSettings,
	extension: string
): boolean {
	return (
		thumbnailLevelAllows(s.thumbnailLevel, "image") &&
		s.showNotePreview &&
		isImageExtension(extension)
	);
}

/**
 * Video first frame or PDF first page in a row. No note preview needed. PDF
 * needs level 2; video and image files need level 1 or 2.
 */
export function allowMediaRowThumb(
	s: ThumbnailGateSettings,
	extension: string
): boolean {
	const kind = mediaThumbKind(extension);
	return kind !== null && thumbnailLevelAllows(s.thumbnailLevel, kind);
}
