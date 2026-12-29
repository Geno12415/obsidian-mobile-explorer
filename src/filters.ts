/**
 * Pure helpers for "Hide attachments and non-Markdown files" (#3).
 * No Obsidian imports — unit-tested in tests/filters.test.ts.
 */

/** Extensions treated as attachments / media (lowercase, no dot). */
const ATTACHMENT_EXTENSIONS = new Set([
	// images
	"png",
	"jpg",
	"jpeg",
	"gif",
	"webp",
	"svg",
	"bmp",
	"ico",
	"tif",
	"tiff",
	"heic",
	"heif",
	"avif",
	// video
	"mp4",
	"mov",
	"webm",
	"mkv",
	"avi",
	"m4v",
	// audio
	"mp3",
	"wav",
	"ogg",
	"m4a",
	"flac",
	"aac",
	"opus",
	// documents / archives treated as attachments
	"pdf",
	"zip",
	"rar",
	"7z",
	"tar",
	"gz",
	"tgz",
]);

/** Note-like extensions that stay visible when the option is on. */
const NOTE_EXTENSIONS = new Set(["md", "canvas", "base"]);

export function fileExtension(name: string): string {
	const i = name.lastIndexOf(".");
	if (i <= 0 || i === name.length - 1) return "";
	return name.slice(i + 1).toLowerCase();
}

/**
 * Whether a file (not a folder) should appear in the explorer list.
 * Folders are always visible; callers skip them before calling this.
 *
 * When `hideAttachments` is false, everything is shown.
 * When true: keep Markdown / Canvas / Base; hide attachment extensions
 * and any other non-note file.
 */
export function isShownFile(name: string, hideAttachments: boolean): boolean {
	if (!hideAttachments) return true;
	const ext = fileExtension(name);
	if (NOTE_EXTENSIONS.has(ext)) return true;
	if (ATTACHMENT_EXTENSIONS.has(ext)) return false;
	// Other non-note files (e.g. .json, .css, .js) also hidden
	return false;
}
