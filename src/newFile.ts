// New-note content and the last-modified label (#7). Pure logic, no
// Obsidian imports, so it is unit-testable (tests/newFile.test.ts).
// Content shape adapted from File Tree Alternative 2.6.7 (MIT, ozntel),
// utils/newFile.ts getFileCreateString; 24-hour time instead of its 12-hour
// format, and a trailing newline so typing starts below the heading. The H1
// is empty (#7 change, 2026-12-31): the file name is not written into it.
// No blank line between the YAML block and the H1 (GitHub #58, 2027-01-02):
// the phone showed an empty gap between the "Modified" line and the title.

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
 * creation behaves exactly as before. When on, the H1 is left empty for the
 * user to type (the file name is never written into the note, #24). Only new
 * notes ever get this; old notes are never touched.
 */
export function newNoteContent(now: Date, enabled: boolean): string {
	if (!enabled) return "";
	return `---\ncreated: ${formatTimestamp(now)}\n---\n# \n`;
}

/** The banner text shown at the top of a note: "Modified YYYY-MM-DD HH:mm". */
export function modifiedLabel(mtime: number): string {
	return `Modified ${formatTimestamp(new Date(mtime)).slice(0, 16)}`;
}

/**
 * Where the caret starts in a new note: right after the "# " of the empty
 * H1, ready to type the title. Null when the content has no empty H1 (the
 * setting is off, so the note is empty and the caret stays at the top).
 */
export function newNoteTitleCursor(content: string): { line: number; ch: number } | null {
	const lines = content.split("\n");
	// The title is the first empty H1 after the frontmatter. No closed
	// frontmatter means no known title line, so no caret is placed.
	if (lines[0] !== "---") return null;
	const close = lines.indexOf("---", 1);
	if (close < 0) return null;
	const line = lines.indexOf("# ", close + 1);
	return line < 0 ? null : { line, ch: 2 };
}

/**
 * The capital to put in place of the first letter of a title, when the
 * heading line is "# " followed by a lowercase Latin letter. Null for
 * anything else, so Arabic and other scripts without case are never touched.
 */
export function capitalTitleLetter(lineText: string): string | null {
	const m = /^# ([a-z])/.exec(lineText);
	return m ? m[1].toUpperCase() : null;
}
