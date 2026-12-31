// Pure migration of saved plugin settings (settings reorganisation).
// No Obsidian imports here, so these run under plain vitest.

/** Keys that were removed or merged. Dropped from data.json on load. */
export const REMOVED_SETTING_KEYS = [
	"showMediaThumbnails",
	"showNotePreviewTextFiles",
	"newNoteH1AndCreated",
	"autoRenameUntitled",
] as const;

/**
 * One master thumbnails switch. Kept if saved. Otherwise it is off only when
 * an old thumbnail toggle was explicitly saved as false; a missing value is on.
 */
export function resolveShowThumbnails(saved: Record<string, unknown>): boolean {
	if (typeof saved.showThumbnails === "boolean") return saved.showThumbnails;
	if (
		saved.showNotePreviewThumbnails === false ||
		saved.showMediaThumbnails === false
	) {
		return false;
	}
	return true;
}

/**
 * Merged "Titles for new notes" switch. Kept if saved. Otherwise it follows
 * the old rename toggle: on unless that toggle was explicitly saved false.
 * The old "Add title and created date" toggle (newNoteH1AndCreated) is not
 * used here, so an explicit false on it alone leaves the merged switch on.
 */
export function resolveNewNoteTitles(saved: Record<string, unknown>): boolean {
	if (typeof saved.newNoteTitles === "boolean") return saved.newNoteTitles;
	return saved.autoRenameUntitled !== false;
}

/**
 * Turn a raw saved object into the current shape. Resolves the master
 * thumbnails switch and the merged title switch, then drops removed keys
 * so they are not written back.
 */
export function migrateSettings(
	saved: Record<string, unknown> | null | undefined
): Record<string, unknown> {
	const raw: Record<string, unknown> = saved ?? {};
	const out: Record<string, unknown> = { ...raw };
	out.showThumbnails = resolveShowThumbnails(raw);
	out.newNoteTitles = resolveNewNoteTitles(raw);
	for (const key of REMOVED_SETTING_KEYS) delete out[key];
	return out;
}
