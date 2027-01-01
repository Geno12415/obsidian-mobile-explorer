// Name a new note from its first heading (#24). Pure logic, no Obsidian
// imports, so it is unit-testable (tests/autoRename.test.ts). The Obsidian
// wiring (editor events, debounce, renameFile) lives in main.ts.

// Obsidian's default name for a new note: "Untitled" or "Untitled N".
const DEFAULT_NAME = /^Untitled( \d+)?$/;

// Characters Obsidian refuses in file names.
const ILLEGAL_CHARS = /[\\/:*?"<>|#^[\]]/g;

// Keeps the name well under the 255-byte file name limit on Android.
const MAX_NAME_CHARS = 100;

// Searching this many " N" suffixes is plenty; past it, give up quietly.
const MAX_SUFFIX = 999;

/** True while a note still has Obsidian's default name. */
export function isDefaultNoteName(basename: string): boolean {
	return DEFAULT_NAME.test(basename);
}

/**
 * Text of the first heading in the note body, skipping the YAML block and
 * code fences. Returns null when there is no heading yet, and "" when the
 * first heading is empty (for example a bare "# " from #7).
 */
export function firstHeadingText(content: string): string | null {
	return firstHeading(content)?.text ?? null;
}

/** The first heading and the (0-based) line it is on, or null. */
export function firstHeading(
	content: string
): { text: string; line: number } | null {
	const lines = content.split(/\r?\n/);
	let start = 0;
	if (lines[0] !== undefined && lines[0].trim() === "---") {
		for (let i = 1; i < lines.length; i++) {
			const t = lines[i].trim();
			if (t === "---" || t === "...") {
				start = i + 1;
				break;
			}
		}
	}
	let inFence = false;
	for (let i = start; i < lines.length; i++) {
		const line = lines[i];
		if (/^\s*(```|~~~)/.test(line)) {
			inFence = !inFence;
			continue;
		}
		if (inFence) continue;
		const m = /^#{1,6}(?:\s+(.*))?$/.exec(line);
		if (m) return { text: (m[1] ?? "").trim(), line: i };
	}
	return null;
}

/**
 * A safe file name (without .md) from heading text: illegal characters
 * removed, spaces collapsed, leading and trailing dots removed, and length
 * capped. "" when nothing usable is left.
 */
export function fileNameFromHeading(text: string): string {
	let name = Array.from(text.replace(ILLEGAL_CHARS, ""))
		.filter((ch) => ch.charCodeAt(0) >= 32)
		.join("")
		.replace(/\s+/g, " ")
		.trim();
	name = name.replace(/^\.+|\.+$/g, "").trim();
	const chars = Array.from(name);
	if (chars.length > MAX_NAME_CHARS)
		name = chars.slice(0, MAX_NAME_CHARS).join("").trim();
	return name;
}

/**
 * `base` if free, otherwise "base 2", "base 3", and so on. Null when no
 * free name is found within the limit.
 */
export function uniqueBaseName(
	base: string,
	exists: (name: string) => boolean
): string | null {
	if (!exists(base)) return base;
	for (let n = 2; n <= MAX_SUFFIX + 1; n++) {
		const candidate = `${base} ${n}`;
		if (!exists(candidate)) return candidate;
	}
	return null;
}

/**
 * The new base name for a note, or null when it must not be renamed. Only
 * a note still named Untitled (or Untitled N) is ever renamed, and only from
 * its first heading, and only when that heading has usable text. A heading
 * that is itself a default name does not count, so the note is not left
 * with another default name.
 */
export function autoRenameTarget(
	basename: string,
	content: string,
	exists: (name: string) => boolean
): string | null {
	if (!isDefaultNoteName(basename)) return null;
	const heading = firstHeadingText(content);
	if (heading === null) return null;
	const wanted = fileNameFromHeading(heading);
	if (wanted === "" || isDefaultNoteName(wanted)) return null;
	return uniqueBaseName(wanted, exists);
}
