// Auto-delete of empty untitled notes (GitHub #59). Pure logic, no Obsidian
// imports, so it is unit-testable (tests/emptyNotes.test.ts). The wiring
// (which notes the plugin made, when the user moves off them, the trash call)
// lives in main.ts.
import { isDefaultNoteName } from "./autoRename";

// The created block exactly as newNoteContent (newFile.ts) writes it. Only
// this block is allowed to sit above the title; any other property means the
// user wrote something, so the note is not empty.
const CREATED_BLOCK =
	/^---\ncreated: \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\n---\n/;

/**
 * True when a note has no content: nothing at all, or only the untouched
 * empty title "# " (with the created block above it, or without it).
 */
export function isEmptyNewNoteContent(content: string): boolean {
	const body = content.replace(/\r\n/g, "\n").replace(CREATED_BLOCK, "").trim();
	return body === "" || body === "#";
}

/**
 * True when a note may be moved to the trash: it still has one of Obsidian's
 * default names (Untitled or Untitled N), and it is empty. A note that was
 * renamed from its heading, or that has any text, is never trashed.
 */
export function isTrashableEmptyNote(basename: string, content: string): boolean {
	return isDefaultNoteName(basename) && isEmptyNewNoteContent(content);
}
