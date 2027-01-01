// Pure logic for "Pin to top" and folder sorting. No Obsidian imports, so it
// can be unit-tested (tests/pins.test.ts).

export type SortOrder =
	| "alphabetical"
	| "alphabeticalReverse"
	| "byModifiedTime"
	| "byModifiedTimeReverse"
	| "byCreatedTime"
	| "byCreatedTimeReverse"
	| "bySize"
	| "bySizeReverse"
	| "byType"
	| "byTypeReverse"
	| "manual";

export function isSizeOrder(order: SortOrder): boolean {
	return order === "bySize" || order === "bySizeReverse";
}

/**
 * The extension of a file name, lowercase, without the dot ("md" for "Note.MD").
 * A name with no dot, or a dot file such as ".gitignore", has no extension: "".
 */
export function fileExtension(name: string): string {
	const dot = name.lastIndexOf(".");
	if (dot <= 0) return "";
	return name.slice(dot + 1).toLowerCase();
}

export interface Entry {
	path: string;
	name: string;
	isFolder: boolean;
	mtime: number;
	ctime: number;
	/** Bytes; for a folder, the total of the files inside it. Only read by the size sorts. */
	size?: number;
}

export function isPathAtOrUnder(path: string, ancestor: string): boolean {
	return path === ancestor || path.startsWith(ancestor + "/");
}

export function rebasePath(path: string, oldPrefix: string, newPrefix: string): string {
	return newPrefix + path.slice(oldPrefix.length);
}

export function rebasePins(pins: string[], oldPath: string, newPath: string): string[] {
	if (!pins.some((p) => isPathAtOrUnder(p, oldPath))) return pins;
	return pins.map((p) => (isPathAtOrUnder(p, oldPath) ? rebasePath(p, oldPath, newPath) : p));
}

export function prunePins(pins: string[], deletedPath: string): string[] {
	if (!pins.some((p) => isPathAtOrUnder(p, deletedPath))) return pins;
	return pins.filter((p) => !isPathAtOrUnder(p, deletedPath));
}

// Numbers compare by value ("Note 2" before "Note 10"), like Obsidian's own
// file explorer. One collator, because sorting calls this a lot.
const nameCollator = new Intl.Collator(undefined, { numeric: true });

export function compareNames(a: string, b: string): number {
	return nameCollator.compare(a, b);
}

/** By extension, then by name inside the same extension (1.0.92, sort by type). */
function compareByType(a: string, b: string): number {
	return compareNames(fileExtension(a), fileExtension(b)) || compareNames(a, b);
}

/** Shortcuts follow a renamed or moved folder, like pins and the home folder. */
export function rebaseShortcuts<T extends { folder: string }>(
	shortcuts: T[],
	oldPath: string,
	newPath: string
): T[] {
	const hit = (s: T) => s.folder !== "" && isPathAtOrUnder(s.folder, oldPath);
	if (!shortcuts.some(hit)) return shortcuts;
	return shortcuts.map((s) =>
		hit(s) ? { ...s, folder: rebasePath(s.folder, oldPath, newPath) } : s
	);
}

export function sortEntries<T extends Entry>(
	items: T[],
	order: SortOrder,
	pinned: ReadonlySet<string>,
	pinnedAboveFolders = false,
	manualRank?: ReadonlyMap<string, number>
): T[] {
	const byName = (a: T, b: T) => compareNames(a.name, b.name);
	const bySize = (a: T, b: T) => (a.size ?? 0) - (b.size ?? 0);
	// Manual (1.0.92): a saved position per path. Items with no saved position
	// (new ones) rank first, in name order, until they are moved.
	const byManual = (a: T, b: T) =>
		(manualRank?.get(a.path) ?? -1) - (manualRank?.get(b.path) ?? -1) || byName(a, b);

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
			case "bySize":
				return bySize(b, a) || byName(a, b);
			case "bySizeReverse":
				return bySize(a, b) || byName(a, b);
			case "byType":
				return compareByType(a.name, b.name);
			case "byTypeReverse":
				// Z to A: the whole order is reversed, folders keep their own rule.
				return compareByType(b.name, a.name);
			case "manual":
				return byManual(a, b);
			default:
				return byName(a, b);
		}
	};

	const compareFolders = (a: T, b: T): number => {
		if (isSizeOrder(order)) return compareNotes(a, b);
		if (order === "manual") return byManual(a, b);
		return order === "alphabeticalReverse" ? byName(b, a) : byName(a, b);
	};

	const group = (e: T): number => {
		if (pinnedAboveFolders && !e.isFolder && pinned.has(e.path)) return 0;
		if (e.isFolder) return 1;
		return 2;
	};

	return [...items].sort((a, b) => {
		const ga = group(a);
		const gb = group(b);
		if (ga !== gb) return ga - gb;
		if (a.isFolder) {
			// Pinned folders go to the top of the folder list (1.0.87), then the
			// folders follow the normal folder order.
			const af = pinned.has(a.path);
			const bf = pinned.has(b.path);
			if (af !== bf) return af ? -1 : 1;
			return compareFolders(a, b);
		}
		if (!pinnedAboveFolders) {
			const ap = pinned.has(a.path);
			const bp = pinned.has(b.path);
			if (ap !== bp) return ap ? -1 : 1;
		}
		return compareNotes(a, b);
	});
}

/**
 * Splits the notes of a folder (already sorted, folders excluded) into the
 * pinned section shown above the folders and the rest. With the option off
 * nothing is split out, so the notes keep their single list.
 */
export function splitPinnedNotes<T extends { path: string }>(
	notes: readonly T[],
	pinned: ReadonlySet<string>,
	pinnedAboveFolders: boolean
): { pinnedNotes: T[]; otherNotes: T[] } {
	const pinnedNotes: T[] = [];
	const otherNotes: T[] = [];
	for (const note of notes) {
		if (pinnedAboveFolders && pinned.has(note.path)) pinnedNotes.push(note);
		else otherNotes.push(note);
	}
	return { pinnedNotes, otherNotes };
}
