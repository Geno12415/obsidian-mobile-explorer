/**
 * Obsidian-facing thumbnails for video and PDF rows (#26) and for images and
 * videos in the grid (#16). The first frame of a video, the first page of a
 * PDF or a scaled-down image is drawn to a small canvas. Results are
 * cached per path and modification time; any failure gives "" so the row keeps
 * its file type icon. Pure rules live in mediaThumb.ts.
 */
import { App, TFile, loadPdfJs } from "obsidian";
import { PreviewCacheStore } from "./preview";
import { thumbCacheKey } from "./gridLayout";
import {
	MEDIA_THUMB_CACHE_LIMIT,
	MEDIA_THUMB_CONCURRENCY,
	MEDIA_THUMB_EDGE,
	MEDIA_THUMB_JPEG_QUALITY,
	MEDIA_THUMB_TIMEOUT_MS,
	TaskLimiter,
	canMakeMediaThumb,
	fitThumbSize,
	gridThumbKind,
	mediaThumbKind,
	videoSeekTime,
	type MediaThumbKind,
} from "./mediaThumb";

// Value "" means the attempt failed; the row keeps its icon until the file changes.
const cache = new PreviewCacheStore<string>(MEDIA_THUMB_CACHE_LIMIT);
const pending = new Map<string, Promise<string | null>>();
const limiter = new TaskLimiter(MEDIA_THUMB_CONCURRENCY);
// Bumped on clear so work that finishes after an unload never refills the cache.
let generation = 0;

/**
 * Cached thumbnail for this file version at this size: a data URL, "" when an
 * earlier attempt failed, or null when nothing is cached yet. Each size has
 * its own cache entry, so a picture made for a smaller grid is never reused.
 */
export function peekMediaThumb(file: TFile, edge: number = MEDIA_THUMB_EDGE): string | null {
	return cache.get(thumbCacheKey(file.path, edge), file.stat.mtime);
}

/**
 * Makes (or reuses) the thumbnail at `edge` device pixels on the longest side.
 * Resolves to a data URL, "" on failure, or null when the row was no longer
 * wanted before the work started, in which case nothing is cached.
 */
export function loadMediaThumb(
	file: TFile,
	app: App,
	isWanted: () => boolean,
	edge: number = MEDIA_THUMB_EDGE,
): Promise<string | null> {
	const cached = peekMediaThumb(file, edge);
	if (cached !== null) return Promise.resolve(cached);
	const kind = mediaThumbKind(file.extension) ?? gridThumbKind(file.extension);
	if (!kind) return Promise.resolve("");
	const key = thumbCacheKey(file.path, edge);
	if (!canMakeMediaThumb(kind, file.stat.size)) {
		cache.set(key, file.stat.mtime, "");
		return Promise.resolve("");
	}
	const inFlight = pending.get(key);
	if (inFlight) return inFlight;

	const startGeneration = generation;
	const mtime = file.stat.mtime;
	const promise: Promise<string | null> = limiter
		.run(async () => {
			if (!isWanted()) return null;
			return makeThumb(app, file, kind, edge);
		})
		.then((url) => {
			if (url !== null && startGeneration === generation) {
				cache.set(key, mtime, url);
			}
			return url;
		})
		.finally(() => {
			if (pending.get(key) === promise) pending.delete(key);
		});
	pending.set(key, promise);
	return promise;
}

export function clearMediaThumbCache() {
	cache.clear();
	pending.clear();
	generation++;
}

async function makeThumb(
	app: App,
	file: TFile,
	kind: MediaThumbKind,
	edge: number,
): Promise<string> {
	const url = app.vault.getResourcePath(file);
	try {
		const work =
			kind === "video"
				? videoFrameThumb(url, edge)
				: kind === "image"
					? imageThumb(url, edge)
					: pdfPageThumb(url, edge);
		return await withTimeout(work, MEDIA_THUMB_TIMEOUT_MS);
	} catch {
		return "";
	}
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const timer = window.setTimeout(() => {
			reject(new Error("thumbnail timed out"));
		}, ms);
		work.then(
			(value) => {
				window.clearTimeout(timer);
				resolve(value);
			},
			(error: unknown) => {
				window.clearTimeout(timer);
				reject(error instanceof Error ? error : new Error("thumbnail failed"));
			},
		);
	});
}

/**
 * Scales an image down to `size` while it is decoded where the browser can
 * do that (createImageBitmap with high quality). Falls back to the full image,
 * which is then scaled by the canvas with high smoothing. The bitmap, when
 * there is one, must be closed by the caller.
 */
async function scaledSource(
	img: HTMLImageElement,
	size: { width: number; height: number },
): Promise<{ source: CanvasImageSource; bitmap: ImageBitmap | null }> {
	if (typeof createImageBitmap === "function") {
		try {
			const bitmap = await createImageBitmap(img, {
				resizeWidth: size.width,
				resizeHeight: size.height,
				resizeQuality: "high",
			});
			return { source: bitmap, bitmap };
		} catch {
			// Some builds refuse resize options: use the canvas path below.
		}
	}
	return { source: img, bitmap: null };
}

/**
 * Draws an image small on white, to a JPEG data URL (grid pictures, #16).
 * Images are drawn at most at `edge` pixels on the longest side.
 */
async function imageThumb(url: string, edge: number): Promise<string> {
	const img = activeDocument.createElement("img");
	img.decoding = "async";
	img.src = url;
	await img.decode();
	const size = fitThumbSize(img.naturalWidth, img.naturalHeight, edge);
	if (size.width === 0) return "";
	const canvas = activeDocument.createElement("canvas");
	canvas.width = size.width;
	canvas.height = size.height;
	const ctx = canvas.getContext("2d");
	if (!ctx) return "";
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = "high";
	const { source, bitmap } = await scaledSource(img, size);
	try {
		ctx.drawImage(source, 0, 0, size.width, size.height);
	} finally {
		bitmap?.close();
	}
	return canvas.toDataURL("image/jpeg", MEDIA_THUMB_JPEG_QUALITY);
}

/** Draws the first frame, half a second in, to a JPEG data URL at `edge` px. */
function videoFrameThumb(url: string, edge: number): Promise<string> {
	return new Promise<string>((resolve, reject) => {
		const video = activeDocument.createElement("video");
		video.muted = true;
		video.playsInline = true;
		video.preload = "auto";
		let finished = false;

		const finish = (result: string | null, error?: Error) => {
			if (finished) return;
			finished = true;
			video.onloadedmetadata = null;
			video.onseeked = null;
			video.onloadeddata = null;
			video.onerror = null;
			video.removeAttribute("src");
			video.load();
			if (error) reject(error);
			else resolve(result ?? "");
		};

		const drawFrame = () => {
			try {
				const size = fitThumbSize(video.videoWidth, video.videoHeight, edge);
				if (size.width === 0) {
					finish(null, new Error("no video frame"));
					return;
				}
				const canvas = activeDocument.createElement("canvas");
				canvas.width = size.width;
				canvas.height = size.height;
				const ctx = canvas.getContext("2d");
				if (!ctx) {
					finish(null, new Error("no canvas"));
					return;
				}
				ctx.imageSmoothingEnabled = true;
				ctx.imageSmoothingQuality = "high";
				ctx.drawImage(video, 0, 0, size.width, size.height);
				finish(canvas.toDataURL("image/jpeg", MEDIA_THUMB_JPEG_QUALITY));
			} catch (error) {
				finish(null, error instanceof Error ? error : new Error("frame failed"));
			}
		};

		video.onerror = () => finish(null, new Error("video failed to load"));
		video.onloadedmetadata = () => {
			const seekTo = videoSeekTime(video.duration);
			if (seekTo <= 0) {
				// Unknown length: take whatever frame is ready.
				if (video.readyState >= 2) drawFrame();
				return;
			}
			video.onseeked = drawFrame;
			video.currentTime = seekTo;
		};
		video.onloadeddata = () => {
			if (video.readyState >= 2 && video.currentTime === 0 && !video.seeking) {
				drawFrame();
			}
		};
		video.src = url;
	});
}

// The slice of the bundled PDF.js API used here (loadPdfJs is typed as any).
interface PdfViewport {
	width: number;
	height: number;
}
interface PdfPage {
	getViewport(options: { scale: number }): PdfViewport;
	render(options: {
		canvasContext: CanvasRenderingContext2D;
		viewport: PdfViewport;
	}): { promise: Promise<unknown> };
}
interface PdfDocument {
	getPage(pageNumber: number): Promise<PdfPage>;
}
interface PdfLoadingTask {
	promise: Promise<PdfDocument>;
	destroy(): Promise<void>;
}
interface PdfJsLib {
	getDocument(source: {
		url: string;
		disableAutoFetch: boolean;
		disableStream: boolean;
	}): PdfLoadingTask;
}

/** Renders the first page of a PDF, scaled to a small JPEG data URL. */
async function pdfPageThumb(url: string, edge: number): Promise<string> {
	const pdfjs = (await loadPdfJs()) as PdfJsLib;
	const task = pdfjs.getDocument({
		url,
		disableAutoFetch: true,
		disableStream: true,
	});
	try {
		const doc = await task.promise;
		const page = await doc.getPage(1);
		const natural = page.getViewport({ scale: 1 });
		const size = fitThumbSize(natural.width, natural.height, edge);
		if (size.width === 0) return "";
		const viewport = page.getViewport({ scale: size.width / natural.width });
		const canvas = activeDocument.createElement("canvas");
		canvas.width = Math.max(1, Math.round(viewport.width));
		canvas.height = Math.max(1, Math.round(viewport.height));
		const ctx = canvas.getContext("2d");
		if (!ctx) return "";
		ctx.fillStyle = "#ffffff";
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		await page.render({ canvasContext: ctx, viewport }).promise;
		return canvas.toDataURL("image/jpeg", MEDIA_THUMB_JPEG_QUALITY);
	} finally {
		await task.destroy();
	}
}
