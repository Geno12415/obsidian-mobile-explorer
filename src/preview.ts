/**
 * Pure helpers for the note preview in the list (#1).
 * No Obsidian imports — unit-tested in tests/preview.test.ts.
 * Excerpt pipeline and property formatting adapted from File Tree
 * Alternative 2.6.7 utils/previewCache.ts (MIT, ozntel/file-tree-alternative).
 */

const IMAGE_EXTENSIONS = new Set([
	"png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif",
]);

// Plain-text files that get an excerpt too (#1, TXT and JSON are required).
const PLAIN_TEXT_EXTENSIONS = new Set([
	"txt", "json", "csv", "log", "yaml", "yml", "ini",
]);

const EXCERPT_MAX_LENGTH = 300;
// Only the beginning of a note is needed for the excerpt; this bounds the
// regex work for long notes.
const CONTENT_SCAN_LENGTH = 3000;
// Text files: only the first 4 KB is turned into an excerpt.
const PLAIN_TEXT_SCAN_LENGTH = 4000;
/** Text files bigger than this are not read for the preview at all. */
export const PLAIN_TEXT_MAX_BYTES = 1024 * 1024;

export function isImageExtension(extension: string): boolean {
	return IMAGE_EXTENSIONS.has(extension.toLowerCase());
}

export function isPlainTextExtension(extension: string): boolean {
	return PLAIN_TEXT_EXTENSIONS.has(extension.toLowerCase());
}

/** Whether a file of this size is small enough to read for its excerpt. */
export function canPreviewTextSize(sizeBytes: number): boolean {
	return (
		Number.isFinite(sizeBytes) &&
		sizeBytes >= 0 &&
		sizeBytes <= PLAIN_TEXT_MAX_BYTES
	);
}

/**
 * Excerpt of a plain-text file (TXT, JSON and similar). Only the first
 * 4 KB is used, whitespace runs collapse to one space, and nothing is
 * parsed, so JSON shows as its raw text. Content with NUL bytes looks
 * binary and gives an empty excerpt.
 */
export function extractPlainTextExcerpt(content: string): string {
	const head = content.slice(0, PLAIN_TEXT_SCAN_LENGTH);
	if (head.includes("\u0000")) return "";
	const excerpt = head.replace(/\s+/g, " ").trim();
	return excerpt.length > EXCERPT_MAX_LENGTH
		? excerpt.slice(0, EXCERPT_MAX_LENGTH)
		: excerpt;
}

/** Plain text from Markdown: links keep their text, embeds and markup drop. */
export function stripMarkdown(text: string): string {
	return text
		.replace(/```[\s\S]*?(```|$)/g, " ") // code blocks
		.replace(/%%[\s\S]*?(%%|$)/g, " ") // obsidian comments
		.replace(/<!--[\s\S]*?(-->|$)/g, " ") // html comments
		.replace(/!\[\[[^\]]*\]\]/g, " ") // wiki embeds
		.replace(/!\[[^\]]*\]\([^)]*\)/g, " ") // markdown images
		.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1") // wiki links -> alias or name
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // markdown links -> text
		.replace(/<[^>]+>/g, " ") // html tags
		.replace(/^\s*>\s*\[![^\]]*\][+-]?/gm, "") // callout markers
		.replace(/^\s*([-*_]\s*){3,}$/gm, " ") // horizontal rules
		.replace(/^\s*\|?(\s*:?-+:?\s*\|)+\s*:?-*:?\s*$/gm, " ") // table separators
		.replace(/^\s{0,3}(#{1,6}\s+|>+\s?|[-*+]\s+(\[.\]\s+)?|\d+[.)]\s+)/gm, "") // headings, quotes, lists, tasks
		.replace(/\s\^[\w-]+$/gm, "") // block ids
		.replace(/(\*\*|__|~~|==|`)/g, "") // emphasis
		.replace(/\|/g, " ") // table pipes
		.replace(/\s+/g, " ")
		.trim();
}

/**
 * First lines of a note as plain text. `frontmatterEnd` is the offset just
 * past the YAML block (from the metadata cache), or null to fall back to
 * locating it in the text. A leading H1 that only repeats the file name is
 * dropped so the preview does not echo the row title.
 */
export function extractExcerpt(
	content: string,
	frontmatterEnd: number | null,
	basename: string
): string {
	let body = frontmatterEnd
		? content.slice(frontmatterEnd)
		: content.replace(/^---\r?\n[\s\S]*?\r?\n---(\r?\n|$)/, "");
	body = body.slice(0, CONTENT_SCAN_LENGTH);

	const lines = body.split(/\r?\n/);
	const firstLineIndex = lines.findIndex((line) => line.trim() !== "");
	if (firstLineIndex !== -1) {
		const heading = lines[firstLineIndex].match(/^#\s+(.*)$/);
		if (heading && heading[1].trim() === basename.trim()) {
			lines.splice(firstLineIndex, 1);
		}
	}

	const excerpt = stripMarkdown(lines.join("\n"));
	return excerpt.length > EXCERPT_MAX_LENGTH
		? excerpt.slice(0, EXCERPT_MAX_LENGTH)
		: excerpt;
}

/** Frontmatter value as display text: lists join, links show their alias or name, objects skip. */
export function formatPropertyValue(value: unknown): string {
	if (Array.isArray(value)) {
		return value
			.map(formatPropertyValue)
			.filter((v) => v !== "")
			.join(", ");
	}
	if (typeof value === "string") {
		return value
			.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
			.trim();
	}
	if (typeof value === "number" || typeof value === "boolean") {
		return String(value);
	}
	return "";
}

/** Property names are case insensitive in Obsidian. */
export function getPropertyValue(
	frontmatter: Record<string, unknown> | null,
	key: string
): string {
	if (!frontmatter || !key) return "";
	const matchingKey = Object.keys(frontmatter).find(
		(k) => k.toLowerCase() === key.toLowerCase()
	);
	return matchingKey ? formatPropertyValue(frontmatter[matchingKey]) : "";
}

/**
 * Where each preview bit goes in a note row (#1, FTA order): the property
 * and aliases sit directly under the title; tags become chips on the bottom
 * line, next to the meta text. Each part is shown only when its sub-setting
 * is on.
 */
export function splitPreviewParts(
	input: { property: string; aliases: string[]; tags: string[] },
	options: { showAliases: boolean; showTags: boolean }
): { titleLine: string[]; tagChips: string[] } {
	const titleLine: string[] = [];
	if (input.property) titleLine.push(input.property);
	if (options.showAliases) titleLine.push(...input.aliases.slice(0, 2));
	const tagChips = options.showTags ? input.tags.slice(0, 3) : [];
	return { titleLine, tagChips };
}

export const PREVIEW_LINES_DEFAULT = 2;
export const PREVIEW_LINES_MIN = 1;
export const PREVIEW_LINES_MAX = 3;
/** Thumbnails per note row: a whole number from 1 to 4, default 4 (#1). */
export const PREVIEW_THUMBNAIL_DEFAULT = 4;
export const PREVIEW_THUMBNAIL_MIN = 1;
export const PREVIEW_THUMBNAIL_MAX = 4;

/** Lines of excerpt per row: a whole number from 1 to 3, default 2. */
export function clampPreviewLines(value: unknown): number {
	const n = typeof value === "number" ? Math.round(value) : NaN;
	if (!Number.isFinite(n)) return PREVIEW_LINES_DEFAULT;
	return Math.min(PREVIEW_LINES_MAX, Math.max(PREVIEW_LINES_MIN, n));
}

/** Max thumbnails per row: a whole number from 1 to 4, default 4 (#1). */
export function clampThumbnailMax(value: unknown): number {
	const n = typeof value === "number" ? Math.round(value) : NaN;
	if (!Number.isFinite(n)) return PREVIEW_THUMBNAIL_DEFAULT;
	return Math.min(PREVIEW_THUMBNAIL_MAX, Math.max(PREVIEW_THUMBNAIL_MIN, n));
}

/** Markdown image target: drops <> brackets, the title and the #fragment; decodes %20 etc. */
function markdownImageTarget(raw: string): string {
	let target = raw.trim();
	if (target.startsWith("<")) {
		const end = target.indexOf(">");
		target = end === -1 ? target.slice(1) : target.slice(1, end);
	} else {
		target = target.split(/\s+["']/)[0];
	}
	target = target.split("#")[0].trim();
	try {
		return decodeURIComponent(target);
	} catch {
		return target;
	}
}

/**
 * Every image link in a note's text, in document order: wiki embeds
 * (![[a.png|200]]) and Markdown images (![alt](a%20b.png)). Code blocks are
 * skipped, external URLs and non-image files are dropped. Links are not
 * resolved here (see previewCache.ts).
 */
export function extractImageLinks(content: string): string[] {
	const text = content.replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, "");
	const found: { index: number; target: string }[] = [];
	const wiki = /!\[\[([^\]\r\n]+)\]\]/g;
	const markdown = /!\[[^\]\r\n]*\]\(([^)\r\n]+)\)/g;
	let m: RegExpExecArray | null;
	while ((m = wiki.exec(text)) !== null) {
		found.push({
			index: m.index,
			target: m[1].split("|")[0].split("#")[0].trim(),
		});
	}
	while ((m = markdown.exec(text)) !== null) {
		found.push({ index: m.index, target: markdownImageTarget(m[1]) });
	}
	found.sort((a, b) => a.index - b.index);
	const targets: string[] = [];
	for (const { target } of found) {
		if (target === "" || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
		const dot = target.lastIndexOf(".");
		if (dot === -1 || !isImageExtension(target.slice(dot + 1))) continue;
		targets.push(target);
	}
	return targets;
}

/**
 * Distinct image paths of a note, in document order. Unresolved (null) links,
 * repeats and non-image paths are skipped.
 */
export function collectImagePaths(paths: (string | null | undefined)[]): string[] {
	const picked: string[] = [];
	for (const path of paths) {
		if (!path || picked.includes(path)) continue;
		const dot = path.lastIndexOf(".");
		if (dot === -1 || !isImageExtension(path.slice(dot + 1))) continue;
		picked.push(path);
	}
	return picked;
}

/**
 * Indexes of `k` images spread evenly over `n` images, the first and the last
 * included: round(i * (n - 1) / (k - 1)) for i in 0..k-1, with k = min(k, n).
 * n=16, k=4 gives 0, 5, 10, 15. Fewer images than k gives all of them.
 */
export function spreadIndexes(n: number, k: number): number[] {
	const count = Math.min(Math.floor(k), Math.floor(n));
	if (!(count >= 1)) return [];
	if (count === 1) return [0];
	const indexes: number[] = [];
	for (let i = 0; i < count; i++) {
		const index = Math.round((i * (n - 1)) / (count - 1));
		if (!indexes.includes(index)) indexes.push(index);
	}
	return indexes;
}

/** The `max` images of a note picked evenly across the whole note (#1). */
export function pickSpreadImages<T>(images: T[], max: number): T[] {
	return spreadIndexes(images.length, max).map((index) => images[index]);
}

/**
 * Preview cache keyed by file path. An entry only counts while the file's
 * modification time still matches. Bounded: the oldest entry goes first.
 */
export class PreviewCacheStore<T> {
	private entries = new Map<string, { mtime: number; value: T }>();

	constructor(private readonly limit: number = 500) {}

	get(path: string, mtime: number): T | null {
		const hit = this.entries.get(path);
		if (!hit || hit.mtime !== mtime) return null;
		return hit.value;
	}

	set(path: string, mtime: number, value: T) {
		this.entries.delete(path);
		this.entries.set(path, { mtime, value });
		while (this.entries.size > this.limit) {
			const oldest: IteratorResult<string> = this.entries.keys().next();
			if (oldest.done) break;
			this.entries.delete(oldest.value);
		}
	}

	delete(path: string) {
		this.entries.delete(path);
	}

	clear() {
		this.entries.clear();
	}

	get size(): number {
		return this.entries.size;
	}
}
