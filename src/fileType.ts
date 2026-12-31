/**
 * File type on a file row's title line (#25): a small icon at the start side
 * and, for files that are not Markdown notes, an uppercase label at the end
 * side (PDF, CANVAS...). No Obsidian imports, unit-tested in
 * tests/fileType.test.ts.
 */

/**
 * Icon ids for Obsidian's setIcon, by lowercase extension. Lucide ids are
 * bundled with Obsidian; the mobile-explorer-* ids are custom icons registered
 * with addIcon from CUSTOM_ICON_SVG (#25).
 *
 * Every family gets an icon that says what the file is, as much as the
 * available icons allow; unknown extensions fall back to a plain file.
 */
const ICON_BY_EXTENSION: Record<string, string> = {
	// Notes and plain text
	md: "file-text",
	mdx: "file-text",
	txt: "file-text",
	log: "file-text",
	// Office documents (Ant Design filled glyphs, see CUSTOM_ICON_SVG)
	pdf: "mobile-explorer-pdf",
	doc: "mobile-explorer-docx",
	docx: "mobile-explorer-docx",
	rtf: "mobile-explorer-docx",
	odt: "mobile-explorer-docx",
	xls: "mobile-explorer-xlsx",
	xlsx: "mobile-explorer-xlsx",
	ods: "mobile-explorer-xlsx",
	numbers: "mobile-explorer-xlsx",
	ppt: "mobile-explorer-pptx",
	pptx: "mobile-explorer-pptx",
	odp: "mobile-explorer-pptx",
	key: "mobile-explorer-pptx",
	// Archives
	zip: "mobile-explorer-zip",
	"7z": "mobile-explorer-zip",
	rar: "mobile-explorer-zip",
	tar: "mobile-explorer-zip",
	gz: "mobile-explorer-zip",
	tgz: "mobile-explorer-zip",
	bz2: "mobile-explorer-zip",
	xz: "mobile-explorer-zip",
	// Obsidian core file types
	canvas: "layout-dashboard",
	base: "table",
	// Data and code (JSON and HTML share the code icon, owner 2026-12-31)
	json: "file-code",
	html: "file-code",
	htm: "file-code",
	yml: "file-code",
	yaml: "file-code",
	xml: "file-code",
	toml: "file-code",
	ini: "file-code",
	conf: "file-code",
	csv: "table",
	js: "file-code",
	jsx: "file-code",
	mjs: "file-code",
	cjs: "file-code",
	ts: "file-code",
	tsx: "file-code",
	py: "file-code",
	rb: "file-code",
	rs: "file-code",
	go: "file-code",
	java: "file-code",
	c: "file-code",
	cpp: "file-code",
	h: "file-code",
	hpp: "file-code",
	cs: "file-code",
	php: "file-code",
	swift: "file-code",
	kt: "file-code",
	lua: "file-code",
	vue: "file-code",
	dart: "file-code",
	css: "file-code",
	scss: "file-code",
	less: "file-code",
	// Shell scripts
	sh: "file-code",
	bash: "file-code",
	zsh: "file-code",
	fish: "file-code",
	bat: "file-code",
	ps1: "file-code",
	// Databases
	sql: "database",
	db: "database",
	sqlite: "database",
	// Fonts
	ttf: "file",
	otf: "file",
	woff: "file",
	woff2: "file",
	// E-books
	epub: "book-open",
	mobi: "book-open",
	azw3: "book-open",
	// Images
	png: "image",
	jpg: "image",
	jpeg: "image",
	gif: "image",
	bmp: "image",
	svg: "image",
	webp: "image",
	avif: "image",
	heic: "image",
	// Audio
	mp3: "music",
	wav: "music",
	ogg: "music",
	m4a: "music",
	flac: "music",
	aac: "music",
	opus: "music",
	aiff: "music",
	mid: "music",
	// Video
	mp4: "video",
	mov: "video",
	webm: "video",
	mkv: "video",
	avi: "video",
	m4v: "video",
	"3gp": "video",
	"3g2": "video",
	// Executables and disk images
	exe: "binary",
	dll: "binary",
	so: "binary",
	dylib: "binary",
	apk: "binary",
	bin: "binary",
	iso: "binary",
	dmg: "binary",
};

/**
 * Custom icons for addIcon, drawn on the 100x100 viewBox Obsidian expects. The
 * PDF, Word, Excel, PowerPoint, and Zip glyphs are the Ant Design Icons (MIT)
 * "file-pdf", "file-word", "file-excel", "file-ppt", and "file-zip" filled
 * shapes, the same ones File Tree Alternative uses (react-icons AiFillFilePdf,
 * AiFillFileWord, AiFillFileExcel, AiFillFilePpt, and AiFillFileZip), scaled
 * from their 1024 grid by 100/1024.
 */
export const CUSTOM_ICON_SVG: Record<string, string> = {
	"mobile-explorer-pdf": `<g fill="currentColor" stroke="none" transform="scale(0.09765625)"><path d="M854.6 288.7c6 6 9.4 14.1 9.4 22.6V928c0 17.7-14.3 32-32 32H192c-17.7 0-32-14.3-32-32V96c0-17.7 14.3-32 32-32h424.7c8.5 0 16.7 3.4 22.7 9.4l215.2 215.3zM790.2 326L602 137.8V326h188.2zM633.22 637.26c-15.18-.5-31.32.67-49.65 2.96-24.3-14.99-40.66-35.58-52.28-65.83l1.07-4.38 1.24-5.18c4.3-18.13 6.61-31.36 7.3-44.7.52-10.07-.04-19.36-1.83-27.97-3.3-18.59-16.45-29.46-33.02-30.13-15.45-.63-29.65 8-33.28 21.37-5.91 21.62-2.45 50.07 10.08 98.59-15.96 38.05-37.05 82.66-51.2 107.54-18.89 9.74-33.6 18.6-45.96 28.42-16.3 12.97-26.48 26.3-29.28 40.3-1.36 6.49.69 14.97 5.36 21.92 5.3 7.88 13.28 13 22.85 13.74 24.15 1.87 53.83-23.03 86.6-79.26 3.29-1.1 6.77-2.26 11.02-3.7l11.9-4.02c7.53-2.54 12.99-4.36 18.39-6.11 23.4-7.62 41.1-12.43 57.2-15.17 27.98 14.98 60.32 24.8 82.1 24.8 17.98 0 30.13-9.32 34.52-23.99 3.85-12.88.8-27.82-7.48-36.08-8.56-8.41-24.3-12.43-45.65-13.12zM385.23 765.68v-.36l.13-.34a54.86 54.86 0 0 1 5.6-10.76c4.28-6.58 10.17-13.5 17.47-20.87 3.92-3.95 8-7.8 12.79-12.12 1.07-.96 7.91-7.05 9.19-8.25l11.17-10.4-8.12 12.93c-12.32 19.64-23.46 33.78-33 43-3.51 3.4-6.6 5.9-9.1 7.51a16.43 16.43 0 0 1-2.61 1.42c-.41.17-.77.27-1.13.3a2.2 2.2 0 0 1-1.12-.15 2.07 2.07 0 0 1-1.27-1.91zM511.17 547.4l-2.26 4-1.4-4.38c-3.1-9.83-5.38-24.64-6.01-38-.72-15.2.49-24.32 5.29-24.32 6.74 0 9.83 10.8 10.07 27.05.22 14.28-2.03 29.14-5.7 35.65zm-5.81 58.46l1.53-4.05 2.09 3.8c11.69 21.24 26.86 38.96 43.54 51.31l3.6 2.66-4.39.9c-16.33 3.38-31.54 8.46-52.34 16.85 2.17-.88-21.62 8.86-27.64 11.17l-5.25 2.01 2.8-4.88c12.35-21.5 23.76-47.32 36.05-79.77zm157.62 76.26c-7.86 3.1-24.78.33-54.57-12.39l-7.56-3.22 8.2-.6c23.3-1.73 39.8-.45 49.42 3.07 4.1 1.5 6.83 3.39 8.04 5.55a4.64 4.64 0 0 1-1.36 6.31 6.7 6.7 0 0 1-2.17 1.28z"/></g>`,
	"mobile-explorer-docx": `<g fill="currentColor" stroke="none" transform="scale(0.09765625)"><path d="M854.6 288.7c6 6 9.4 14.1 9.4 22.6V928c0 17.7-14.3 32-32 32H192c-17.7 0-32-14.3-32-32V96c0-17.7 14.3-32 32-32h424.7c8.5 0 16.7 3.4 22.7 9.4l215.2 215.3zM790.2 326L602 137.8V326h188.2zM512 566.1l52.81 197a12 12 0 0 0 11.6 8.9h31.77a12 12 0 0 0 11.6-8.88l74.37-276a12 12 0 0 0 .4-3.12 12 12 0 0 0-12-12h-35.57a12 12 0 0 0-11.7 9.31l-45.78 199.1-49.76-199.32A12 12 0 0 0 528.1 472h-32.2a12 12 0 0 0-11.64 9.1L434.6 680.01 388.5 481.3a12 12 0 0 0-11.68-9.29h-35.39a12 12 0 0 0-3.11.41 12 12 0 0 0-8.47 14.7l74.17 276A12 12 0 0 0 415.6 772h31.99a12 12 0 0 0 11.59-8.9l52.81-197z"/></g>`,
	"mobile-explorer-xlsx": `<g fill="currentColor" stroke="none" transform="scale(0.09765625)"><path d="M854.6 288.7c6 6 9.4 14.1 9.4 22.6V928c0 17.7-14.3 32-32 32H192c-17.7 0-32-14.3-32-32V96c0-17.7 14.3-32 32-32h424.7c8.5 0 16.7 3.4 22.7 9.4l215.2 215.3zM790.2 326L602 137.8V326h188.2zM575.34 477.84l-61.22 102.3L452.3 477.8a12 12 0 0 0-10.27-5.79h-38.44a12 12 0 0 0-6.4 1.85 12 12 0 0 0-3.75 16.56l82.34 130.42-83.45 132.78a12 12 0 0 0-1.84 6.39 12 12 0 0 0 12 12h34.46a12 12 0 0 0 10.21-5.7l62.7-101.47 62.3 101.45a12 12 0 0 0 10.23 5.72h37.48a12 12 0 0 0 6.48-1.9 12 12 0 0 0 3.62-16.58l-83.83-130.55 85.3-132.47a12 12 0 0 0 1.9-6.5 12 12 0 0 0-12-12h-35.7a12 12 0 0 0-10.29 5.84z"/></g>`,
	"mobile-explorer-pptx": `<g fill="currentColor" stroke="none" transform="scale(0.09765625)"><path d="M854.6 288.7c6 6 9.4 14.1 9.4 22.6V928c0 17.7-14.3 32-32 32H192c-17.7 0-32-14.3-32-32V96c0-17.7 14.3-32 32-32h424.7c8.5 0 16.7 3.4 22.7 9.4l215.2 215.3zM790.2 326L602 137.8V326h188.2zM468.53 760v-91.54h59.27c60.57 0 100.2-39.65 100.2-98.12 0-58.22-39.58-98.34-99.98-98.34H424a12 12 0 0 0-12 12v276a12 12 0 0 0 12 12h32.53a12 12 0 0 0 12-12zm0-139.33h34.9c47.82 0 67.19-12.93 67.19-50.33 0-32.05-18.12-50.12-49.87-50.12h-52.22v100.45z"/></g>`,
	"mobile-explorer-zip": `<g fill="currentColor" stroke="none" transform="scale(0.09765625)"><path d="M854.6 288.7c6 6 9.4 14.1 9.4 22.6V928c0 17.7-14.3 32-32 32H192c-17.7 0-32-14.3-32-32V96c0-17.7 14.3-32 32-32h424.7c8.5 0 16.7 3.4 22.7 9.4l215.2 215.3zM790.2 326L602 137.8V326h188.2zM296 136v64h64v-64h-64zm64 64v64h64v-64h-64zm-64 64v64h64v-64h-64zm64 64v64h64v-64h-64zm-64 64v64h64v-64h-64zm64 64v64h64v-64h-64zm-64 64v64h64v-64h-64zm0 64v160h128V584H296zm48 48h32v64h-32v-64z"/></g>`,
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
