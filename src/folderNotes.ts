/**
 * Folder notes (#9). A note named like its folder (Projects/Projects.md) is
 * the folder's note. When the setting is on, that note is listed first inside
 * its folder, and the folder row shows a marker that opens it. Tapping the
 * folder still goes into it. Off by default. Pure helpers: the view does the
 * Obsidian calls (lookup, create, open).
 */

export const FOLDER_NOTE_EXTENSION = "md";

/** Path of a folder's note: ("Projects/Ideas", "Ideas") -> "Projects/Ideas/Ideas.md". */
export function folderNotePath(folderPath: string, folderName: string): string {
	const file = `${folderName}.${FOLDER_NOTE_EXTENSION}`;
	return folderPath ? `${folderPath}/${file}` : file;
}

/**
 * Whether a file with this basename and extension is the note of a folder with
 * this name. Exact match, like the core Obsidian convention; only Markdown counts.
 */
export function isFolderNoteName(
	basename: string,
	extension: string,
	folderName: string
): boolean {
	return (
		folderName !== "" &&
		extension === FOLDER_NOTE_EXTENSION &&
		basename === folderName
	);
}

/**
 * Moves the first item that `isNote` accepts to the front of the list. The
 * other items keep their order. Returns the same array when there is no match.
 */
export function moveFolderNoteFirst<T>(items: T[], isNote: (item: T) => boolean): T[] {
	const index = items.findIndex(isNote);
	if (index <= 0) return items;
	return [items[index], ...items.slice(0, index), ...items.slice(index + 1)];
}
