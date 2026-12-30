// New-note content and the last-modified label (#7). Pure logic, no
// Obsidian imports, so it is unit-testable (tests/newFile.test.ts).
// Content shape adapted from File Tree Alternative 2.6.7 (MIT, ozntel),
// utils/newFile.ts getFileCreateString; 24-hour time instead of its 12-hour
// format, and a trailing newline so typing starts below the heading.

const pad = (n: number): string => String(n).padStart(2, "0");

/** Local time as "YYYY-MM-DD HH:mm:ss". */
function formatTimestamp(date: Date): string {
	return (
		`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
		`${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
	);
}

/**
 * The content a new note starts with. Empty when the setting is off, so
 * creation behaves exactly as before. Only new notes ever get this; old
 * notes are never touched.
 */
export function newNoteContent(
	fileName: string,
	now: Date,
	enabled: boolean
): string {
	if (!enabled) return "";
	return `---\ncreated: ${formatTimestamp(now)}\n---\n\n# ${fileName}\n`;
}

/** The note's file name without its folder or .md extension, for the H1. */
export function noteTitleFromPath(path: string): string {
	return path.slice(path.lastIndexOf("/") + 1, -".md".length);
}

/** The banner text shown at the top of a note: "Modified YYYY-MM-DD HH:mm". */
export function modifiedLabel(mtime: number): string {
	return `Modified ${formatTimestamp(new Date(mtime)).slice(0, 16)}`;
}
