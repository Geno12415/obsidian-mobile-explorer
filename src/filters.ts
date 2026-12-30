/**
 * Pure helpers for "Hide attachments and non-Markdown files" (#3).
 * No Obsidian imports — unit-tested in tests/filters.test.ts.
 */

const ATTACHMENT_EXTENSIONS = new Set([
	"png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico", "tif", "tiff",
	"heic", "heif", "avif",
	"mp4", "mov", "webm", "mkv", "avi", "m4v",
	"mp3", "wav", "ogg", "m4a", "flac", "aac", "opus",
	"pdf", "zip", "rar", "7z", "tar", "gz", "tgz",
]);

const NOTE_EXTENSIONS = new Set(["md", "canvas", "base"]);

export function fileExtension(name: string): string {
	const i = name.lastIndexOf(".");
	if (i <= 0 || i === name.length - 1) return "";
	return name.slice(i + 1).toLowerCase();
}

export function isShownFile(name: string, hideAttachments: boolean): boolean {
	if (!hideAttachments) return true;
	const ext = fileExtension(name);
	if (NOTE_EXTENSIONS.has(ext)) return true;
	if (ATTACHMENT_EXTENSIONS.has(ext)) return false;
	return false;
}
