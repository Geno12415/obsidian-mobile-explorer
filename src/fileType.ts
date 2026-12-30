/**
 * File type on a file row's title line (#25): a small icon at the start side
 * and, for files that are not Markdown notes, an uppercase label at the end
 * side (PDF, CANVAS...). No Obsidian imports, unit-tested in
 * tests/fileType.test.ts.
 */

/** Lucide icon ids for Obsidian's setIcon, by lowercase extension. */
const ICON_BY_EXTENSION: Record<string, string> = {
	md: "file-text",
	txt: "file-text",
	log: "file-text",
	pdf: "file-type",
	canvas: "layout-dashboard",
	base: "table",
	json: "file-code",
	yml: "file-code",
	yaml: "file-code",
	csv: "file-code",
	ini: "file-code",
	png: "image",
	jpg: "image",
	jpeg: "image",
	gif: "image",
	bmp: "image",
	svg: "image",
	webp: "image",
	avif: "image",
	heic: "image",
	mp3: "music",
	wav: "music",
	ogg: "music",
	m4a: "music",
	flac: "music",
	aac: "music",
	opus: "music",
	mp4: "video",
	mov: "video",
	webm: "video",
	mkv: "video",
	avi: "video",
	m4v: "video",
	"3gp": "video",
};

const FALLBACK_ICON = "file";

/** Icon id for a file's extension (case-insensitive). Unknown types get a plain file icon. */
export function fileTypeIcon(extension: string): string {
	return ICON_BY_EXTENSION[extension.toLowerCase()] ?? FALLBACK_ICON;
}

/**
 * Label shown at the end of the title line: the extension in capitals (PDF,
 * CANVAS). Markdown notes and files with no extension get no label.
 */
export function fileTypeLabel(extension: string): string | null {
	if (!extension) return null;
	const ext = extension.toLowerCase();
	if (ext === "md") return null;
	return ext.toUpperCase();
}
