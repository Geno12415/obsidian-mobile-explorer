/**
 * Video length for list rows (#41). A hidden video element loads only the
 * metadata of the file and its length is shown after the date in the row's
 * meta line. Results are cached per path, modification time and size in
 * memory; a failed read is cached as "" so a broken file is not retried on
 * every scroll. Reads share the thumbnail concurrency limit and never block
 * scrolling. Pure rules are in formatVideoDuration and videoDurationKey.
 */
import type { App, TFile } from "obsidian";
import { MEDIA_THUMB_CONCURRENCY, MEDIA_THUMB_TIMEOUT_MS, TaskLimiter, mediaThumbKind } from "./mediaThumb";

const CACHE_LIMIT = 1000;
// Value "" means the read failed; null (not in the cache) means not read yet.
const cache = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();
const limiter = new TaskLimiter(MEDIA_THUMB_CONCURRENCY);

/**
 * "2:35" for under an hour, "1:02:03" from an hour up. Seconds are rounded
 * down. Null when the length is unknown (NaN, infinite) or shorter than a second.
 */
export function formatVideoDuration(seconds: number): string | null {
	if (!Number.isFinite(seconds) || seconds < 1) return null;
	const total = Math.floor(seconds);
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const secs = String(total % 60).padStart(2, "0");
	if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${secs}`;
	return `${minutes}:${secs}`;
}

/** Cache key for one version of a file. A new modification time or size means a new read. */
export function videoDurationKey(path: string, mtime: number, size: number): string {
	return `${path}|${mtime}|${size}`;
}

/**
 * Cached length for this file version: the text, "" when an earlier read
 * failed, or null when nothing is known yet.
 */
export function peekVideoDuration(file: TFile): string | null {
	return cache.get(videoDurationKey(file.path, file.stat.mtime, file.stat.size)) ?? null;
}

/**
 * Reads (or reuses) the length of a video. Resolves to the text, "" on
 * failure, or null when the row was no longer wanted before the read started.
 */
export function loadVideoDuration(
	file: TFile,
	app: App,
	isWanted: () => boolean,
): Promise<string | null> {
	const cached = peekVideoDuration(file);
	if (cached !== null) return Promise.resolve(cached);
	if (mediaThumbKind(file.extension) !== "video") return Promise.resolve("");
	const key = videoDurationKey(file.path, file.stat.mtime, file.stat.size);
	const inFlight = pending.get(key);
	if (inFlight) return inFlight;

	const promise: Promise<string | null> = limiter
		.run(async () => {
			if (!isWanted()) return null;
			return readDuration(app.vault.getResourcePath(file));
		})
		.then((text) => {
			if (text !== null) remember(key, text);
			return text;
		})
		.finally(() => {
			if (pending.get(key) === promise) pending.delete(key);
		});
	pending.set(key, promise);
	return promise;
}

function remember(key: string, text: string) {
	if (!cache.has(key) && cache.size >= CACHE_LIMIT) {
		const oldest = cache.keys().next();
		if (!oldest.done) cache.delete(oldest.value);
	}
	cache.set(key, text);
}

/**
 * Loads only the metadata of the video at `url` in a hidden element and reads
 * its length. Resolves to "" on any error or when the time runs out.
 */
function readDuration(url: string): Promise<string> {
	return new Promise<string>((resolve) => {
		const video = activeDocument.createElement("video");
		video.muted = true;
		video.preload = "metadata";
		video.setAttribute("aria-hidden", "true");
		video.addClass("mobile-explorer-video-probe");
		let finished = false;

		const finish = (text: string) => {
			if (finished) return;
			finished = true;
			window.clearTimeout(timer);
			video.onloadedmetadata = null;
			video.onerror = null;
			video.removeAttribute("src");
			video.load();
			video.remove();
			resolve(text);
		};

		const timer = window.setTimeout(() => finish(""), MEDIA_THUMB_TIMEOUT_MS);
		video.onloadedmetadata = () => finish(formatVideoDuration(video.duration) ?? "");
		video.onerror = () => finish("");
		activeDocument.body.appendChild(video);
		video.src = url;
	});
}
