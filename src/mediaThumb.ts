// Pure helpers for the thumbnails of video, PDF and image files (#26, #16).
// No Obsidian imports here, so these run under plain vitest.

import { isImageExtension } from "./preview";

/** Longest side of a row thumbnail, in device pixels (the default size). */
export const MEDIA_THUMB_EDGE = 96;
/**
 * Quality of the JPEG thumbnails. Lower values look soft and washed out on a
 * phone screen, so this stays well above the old 0.7.
 */
export const MEDIA_THUMB_JPEG_QUALITY = 0.85;
/**
 * How many thumbnails are kept in memory before the oldest go. A grid folder
 * can hold hundreds of images. Grid pictures are up to 512 px now, so the
 * limit is kept lower than before to bound memory.
 */
export const MEDIA_THUMB_CACHE_LIMIT = 600;
/** How many thumbnails are made at the same time. */
export const MEDIA_THUMB_CONCURRENCY = 2;
/** A thumbnail that takes longer than this is given up. */
export const MEDIA_THUMB_TIMEOUT_MS = 8000;
/** Videos bigger than this are not opened for a thumbnail. */
export const VIDEO_THUMB_MAX_BYTES = 300 * 1024 * 1024;
/** PDFs bigger than this are not opened for a thumbnail. */
export const PDF_THUMB_MAX_BYTES = 20 * 1024 * 1024;
/** Images bigger than this get the file-type icon in the grid instead. */
export const IMAGE_THUMB_MAX_BYTES = 40 * 1024 * 1024;

export type MediaThumbKind = "video" | "pdf" | "image";

const VIDEO_EXTENSIONS = new Set([
	"mp4", "mov", "webm", "mkv", "m4v", "3gp", "ogv",
]);

/**
 * Videos that get the play badge (1.0.90, #G): the thumbnail set plus avi.
 * avi gets no frame (mediaThumbKind stays null for it), but its cell still
 * shows it is a video.
 */
const VIDEO_BADGE_EXTENSIONS = new Set([...VIDEO_EXTENSIONS, "avi"]);

/** Whether a file gets the play-triangle badge on its thumbnail. Case-insensitive. */
export function isVideoBadgeExtension(extension: string): boolean {
	return VIDEO_BADGE_EXTENSIONS.has(extension.toLowerCase());
}

/** Which kind of thumbnail a file gets, or null for other files. */
export function mediaThumbKind(extension: string): MediaThumbKind | null {
	const ext = extension.toLowerCase();
	if (VIDEO_EXTENSIONS.has(ext)) return "video";
	if (ext === "pdf") return "pdf";
	return null;
}

/**
 * The kind of thumbnail a grid cell gets: images are drawn small as well as
 * videos. Other files, PDFs included, have no grid picture here.
 */
export function gridThumbKind(extension: string): MediaThumbKind | null {
	if (isImageExtension(extension)) return "image";
	return mediaThumbKind(extension) === "video" ? "video" : null;
}

/** Whether a file of this kind and size is small enough to open. */
export function canMakeMediaThumb(kind: MediaThumbKind, sizeBytes: number): boolean {
	if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return false;
	const cap =
		kind === "video"
			? VIDEO_THUMB_MAX_BYTES
			: kind === "pdf"
				? PDF_THUMB_MAX_BYTES
				: IMAGE_THUMB_MAX_BYTES;
	return sizeBytes <= cap;
}

/**
 * Size of a thumbnail that fits in a square of `maxEdge` pixels while keeping
 * the aspect ratio. Returns 0 x 0 when the source size is not usable.
 */
export function fitThumbSize(
	width: number,
	height: number,
	maxEdge: number = MEDIA_THUMB_EDGE,
): { width: number; height: number } {
	if (!(width > 0) || !(height > 0) || !(maxEdge > 0)) {
		return { width: 0, height: 0 };
	}
	if (!Number.isFinite(width) || !Number.isFinite(height)) {
		return { width: 0, height: 0 };
	}
	const scale = maxEdge / Math.max(width, height);
	return {
		width: Math.max(1, Math.round(width * Math.min(1, scale))),
		height: Math.max(1, Math.round(height * Math.min(1, scale))),
	};
}

/**
 * The time to show in a video for its thumbnail: half a second in, or the
 * middle of a very short clip. Zero when the duration is unknown.
 */
export function videoSeekTime(durationSeconds: number): number {
	if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0;
	return Math.min(0.5, durationSeconds / 2);
}

/**
 * Runs async tasks with at most `limit` of them active at once. Waiting tasks
 * start in the order they were added. A failed task frees its slot.
 */
export class TaskLimiter {
	private active = 0;
	private readonly queue: Array<() => void> = [];

	constructor(private readonly limit: number) {}

	get activeCount(): number {
		return this.active;
	}

	get waitingCount(): number {
		return this.queue.length;
	}

	run<T>(task: () => Promise<T>): Promise<T> {
		return new Promise<T>((resolve, reject) => {
			const start = () => {
				this.active++;
				Promise.resolve().then(task).then(resolve, reject).finally(() => {
					this.active--;
					this.next();
				});
			};
			if (this.active < this.limit) start();
			else this.queue.push(start);
		});
	}

	private next() {
		if (this.active >= this.limit) return;
		const start = this.queue.shift();
		if (start) start();
	}
}
