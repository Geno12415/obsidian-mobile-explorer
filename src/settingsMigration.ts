// Pure migration of saved plugin settings (settings reorganisation).
// No Obsidian imports here, so these run under plain vitest.

import { normalizeGridColumns } from "./gridLayout";

/** Keys that were removed or merged. Dropped from data.json on load. */
export const REMOVED_SETTING_KEYS = [
	"showThumbnails",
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
 * The thumbnail level (#26, #16). Kept if already saved as 1, 2 or 3. Otherwise
 * it comes from the old master switch: on becomes level 2, off becomes level 3.
 */
export function resolveThumbnailLevel(saved: Record<string, unknown>): 1 | 2 | 3 {
	const level = saved.thumbnailLevel;
	if (level === 1 || level === 2 || level === 3) return level;
	return resolveShowThumbnails(saved) ? 2 : 3;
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
 * Turn a raw saved object into the current shape. Resolves the thumbnail level
 * (from the old master switch when needed) and the merged title switch, then
 * drops removed keys so they are not written back.
 */
export function migrateSettings(
	saved: Record<string, unknown> | null | undefined
): Record<string, unknown> {
	const raw: Record<string, unknown> = saved ?? {};
	const out: Record<string, unknown> = { ...raw };
	out.thumbnailLevel = resolveThumbnailLevel(raw);
	out.newNoteTitles = resolveNewNoteTitles(raw);
	// Grid columns (#16): saved value kept if valid, otherwise 3.
	out.gridColumns = normalizeGridColumns(raw.gridColumns);
	for (const key of REMOVED_SETTING_KEYS) delete out[key];
	return out;
}
