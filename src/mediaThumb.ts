// Pure helpers for the row thumbnails of video and PDF files (#26).
// No Obsidian imports here, so these run under plain vitest.

/** Longest side of a video or PDF row thumbnail, in pixels. */
export const MEDIA_THUMB_EDGE = 96;
/** How many media thumbnails are kept in memory before the oldest go. */
export const MEDIA_THUMB_CACHE_LIMIT = 300;
/** How many thumbnails are made at the same time. */
export const MEDIA_THUMB_CONCURRENCY = 2;
/** A thumbnail that takes longer than this is given up. */
export const MEDIA_THUMB_TIMEOUT_MS = 8000;
/** Videos bigger than this are not opened for a thumbnail. */
export const VIDEO_THUMB_MAX_BYTES = 300 * 1024 * 1024;
/** PDFs bigger than this are not opened for a thumbnail. */
export const PDF_THUMB_MAX_BYTES = 20 * 1024 * 1024;

export type MediaThumbKind = "video" | "pdf";

const VIDEO_EXTENSIONS = new Set([
	"mp4", "mov", "webm", "mkv", "m4v", "3gp", "ogv",
]);

/** Which kind of thumbnail a file gets, or null for other files. */
export function mediaThumbKind(extension: string): MediaThumbKind | null {
	const ext = extension.toLowerCase();
	if (VIDEO_EXTENSIONS.has(ext)) return "video";
	if (ext === "pdf") return "pdf";
	return null;
}

/** Whether a file of this kind and size is small enough to open. */
export function canMakeMediaThumb(kind: MediaThumbKind, sizeBytes: number): boolean {
	if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return false;
	const cap = kind === "video" ? VIDEO_THUMB_MAX_BYTES : PDF_THUMB_MAX_BYTES;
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
