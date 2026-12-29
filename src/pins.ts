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
 * Sort a folder's children.
 *
 * Default (`pinnedAboveFolders` false): folders first (by name, Z→A when
 * alphabeticalReverse), then pinned notes, then the rest. The chosen order
 * applies within each group of notes.
 *
 * With `pinnedAboveFolders` true (#14): pinned notes first, then folders,
 * then unpinned notes.
 */
export function sortEntries<T extends Entry>(
	items: T[],
	order: SortOrder,
	pinned: ReadonlySet<string>,
	pinnedAboveFolders = false
): T[] {
	const byName = (a: T, b: T) => a.name.localeCompare(b.name);

	const compareNotes = (a: T, b: T): number => {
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
	};

	const compareFolders = (a: T, b: T): number =>
		order === "alphabeticalReverse" ? byName(b, a) : byName(a, b);

	/** 0 = pinned notes (when above folders), 1 = folders, 2 = notes otherwise */
	const group = (e: T): number => {
		if (pinnedAboveFolders && !e.isFolder && pinned.has(e.path)) return 0;
		if (e.isFolder) return 1;
		return 2;
	};

	return [...items].sort((a, b) => {
		const ga = group(a);
		const gb = group(b);
		if (ga !== gb) return ga - gb;

		if (a.isFolder) return compareFolders(a, b);

		// Same group of notes: pinned before unpinned when folders-first mode
		if (!pinnedAboveFolders) {
			const ap = pinned.has(a.path);
			const bp = pinned.has(b.path);
			if (ap !== bp) return ap ? -1 : 1;
		}
		return compareNotes(a, b);
	});
}
