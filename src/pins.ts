// Pure logic for "Pin to top" and folder sorting. No Obsidian imports, so it
// can be unit-tested (tests/pins.test.ts).

export type SortOrder =
	| "alphabetical"
	| "alphabeticalReverse"
	| "byModifiedTime"
	| "byModifiedTimeReverse"
	| "byCreatedTime"
	| "byCreatedTimeReverse";

/** What sorting needs to know about a folder child. */
export interface Entry {
	path: string;
	name: string;
	isFolder: boolean;
	mtime: number;
	ctime: number;
}

export function isPathAtOrUnder(path: string, ancestor: string): boolean {
	return path === ancestor || path.startsWith(ancestor + "/");
}

/** `path` with its `oldPrefix` ancestor (or itself) renamed to `newPrefix`. */
export function rebasePath(path: string, oldPrefix: string, newPrefix: string): string {
	return newPrefix + path.slice(oldPrefix.length);
}

/** Pins after `oldPath` was renamed or moved to `newPath`. Same array if unchanged. */
export function rebasePins(pins: string[], oldPath: string, newPath: string): string[] {
	if (!pins.some((p) => isPathAtOrUnder(p, oldPath))) return pins;
	return pins.map((p) => (isPathAtOrUnder(p, oldPath) ? rebasePath(p, oldPath, newPath) : p));
}

/** Pins after `deletedPath` (a note or a folder) was deleted. Same array if unchanged. */
export function prunePins(pins: string[], deletedPath: string): string[] {
	if (!pins.some((p) => isPathAtOrUnder(p, deletedPath))) return pins;
	return pins.filter((p) => !isPathAtOrUnder(p, deletedPath));
}

/**
 * Folders first (by name, reversed for Z to A, like the core File explorer),
 * then pinned files, then the rest; the chosen order applies within each group.
 */
export function sortEntries<T extends Entry>(items: T[], order: SortOrder, pinned: ReadonlySet<string>): T[] {
	const byName = (a: T, b: T) => a.name.localeCompare(b.name);
	return [...items].sort((a, b) => {
		if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
		if (order === "alphabeticalReverse" && a.isFolder) return byName(b, a);
		if (a.isFolder) return byName(a, b);
		const ap = pinned.has(a.path);
		const bp = pinned.has(b.path);
		if (ap !== bp) return ap ? -1 : 1;
		switch (order) {
			case "alphabeticalReverse":
				return byName(b, a);
			case "byModifiedTime":
				return b.mtime - a.mtime || byName(a, b);
			case "byModifiedTimeReverse":
				return a.mtime - b.mtime || byName(a, b);
			case "byCreatedTime":
				return b.ctime - a.ctime || byName(a, b);
			case "byCreatedTimeReverse":
				return a.ctime - b.ctime || byName(a, b);
			default:
				return byName(a, b);
		}
	});
}
