import { describe, expect, it } from "vitest";
import {
	migrateSettings,
	REMOVED_SETTING_KEYS,
	resolveNewNoteTitles,
	resolveShowThumbnails,
	resolveThumbnailLevel,
} from "../src/settingsMigration";

describe("resolveShowThumbnails", () => {
	it("keeps a saved master value", () => {
		expect(resolveShowThumbnails({ showThumbnails: false })).toBe(false);
		expect(resolveShowThumbnails({ showThumbnails: true, showNotePreviewThumbnails: false })).toBe(true);
	});

	it("is on for a fresh install", () => {
		expect(resolveShowThumbnails({})).toBe(true);
	});

	it("is on for existing users who kept thumbnails on", () => {
		expect(resolveShowThumbnails({ showNotePreviewThumbnails: true, showMediaThumbnails: true })).toBe(true);
	});

	it("is off when an old thumbnail toggle was explicitly false", () => {
		expect(resolveShowThumbnails({ showNotePreviewThumbnails: false })).toBe(false);
		expect(resolveShowThumbnails({ showMediaThumbnails: false })).toBe(false);
	});

	it("ignores non-boolean old values", () => {
		expect(resolveShowThumbnails({ showNotePreviewThumbnails: "false" })).toBe(true);
	});
});

describe("resolveNewNoteTitles", () => {
	it("is on for a fresh install", () => {
		expect(resolveNewNoteTitles({})).toBe(true);
	});

	it("keeps a saved merged value", () => {
		expect(resolveNewNoteTitles({ newNoteTitles: false, autoRenameUntitled: true })).toBe(false);
		expect(resolveNewNoteTitles({ newNoteTitles: true, autoRenameUntitled: false })).toBe(true);
	});

	it("is on when the old rename toggle is on, even if the old new-note toggle is off", () => {
		expect(resolveNewNoteTitles({ autoRenameUntitled: true, newNoteH1AndCreated: false })).toBe(true);
	});

	it("is off when only the old rename toggle was explicitly false", () => {
		expect(resolveNewNoteTitles({ autoRenameUntitled: false, newNoteH1AndCreated: false })).toBe(false);
		expect(resolveNewNoteTitles({ autoRenameUntitled: false, newNoteH1AndCreated: true })).toBe(false);
	});

	it("is on when only the old new-note toggle was explicitly false", () => {
		expect(resolveNewNoteTitles({ newNoteH1AndCreated: false })).toBe(true);
		expect(resolveNewNoteTitles({ autoRenameUntitled: true, newNoteH1AndCreated: false })).toBe(true);
	});
});

describe("migrateSettings", () => {
	it("handles null and undefined saved data", () => {
		expect(migrateSettings(null)).toEqual({ thumbnailLevel: 2, newNoteTitles: true, gridColumns: 3 });
		expect(migrateSettings(undefined)).toEqual({ thumbnailLevel: 2, newNoteTitles: true, gridColumns: 3 });
	});

	it("drops every removed key so it is not written back", () => {
		const saved = {
			showNotePreview: true,
			showMediaThumbnails: true,
			showNotePreviewTextFiles: false,
			newNoteH1AndCreated: true,
			autoRenameUntitled: true,
		};
		const out = migrateSettings(saved);
		for (const key of REMOVED_SETTING_KEYS) {
			expect(out).not.toHaveProperty(key);
		}
		expect(out.showNotePreview).toBe(true);
	});

	it("builds the new keys from the old ones", () => {
		const out = migrateSettings({
			showNotePreviewThumbnails: false,
			autoRenameUntitled: false,
		});
		expect(out.thumbnailLevel).toBe(3);
		expect(out.newNoteTitles).toBe(false);
	});

	it("keeps existing users' other settings untouched", () => {
		const out = migrateSettings({ showLastModified: true, notePreviewLines: 3, pinned: ["a.md"] });
		expect(out).toMatchObject({ showLastModified: true, notePreviewLines: 3, pinned: ["a.md"] });
	});

	it("does not mutate the input", () => {
		const saved = { autoRenameUntitled: false };
		migrateSettings(saved);
		expect(saved).toEqual({ autoRenameUntitled: false });
	});
});

describe("resolveThumbnailLevel", () => {
	it("is level 2 for a fresh install", () => {
		expect(resolveThumbnailLevel({})).toBe(2);
	});

	it("maps an old saved on to level 2", () => {
		expect(resolveThumbnailLevel({ showThumbnails: true })).toBe(2);
	});

	it("maps an old saved off to level 3", () => {
		expect(resolveThumbnailLevel({ showThumbnails: false })).toBe(3);
	});

	it("maps an old thumbnail toggle saved as false to level 3", () => {
		expect(resolveThumbnailLevel({ showNotePreviewThumbnails: false })).toBe(3);
		expect(resolveThumbnailLevel({ showMediaThumbnails: false })).toBe(3);
	});

	it("keeps a saved level 1, 2 or 3", () => {
		expect(resolveThumbnailLevel({ thumbnailLevel: 1, showThumbnails: false })).toBe(1);
		expect(resolveThumbnailLevel({ thumbnailLevel: 2 })).toBe(2);
		expect(resolveThumbnailLevel({ thumbnailLevel: 3, showThumbnails: true })).toBe(3);
	});

	it("ignores a saved level that is not 1, 2 or 3", () => {
		expect(resolveThumbnailLevel({ thumbnailLevel: 4 })).toBe(2);
		expect(resolveThumbnailLevel({ thumbnailLevel: "3", showThumbnails: false })).toBe(3);
	});
});

describe("migrateSettings thumbnail level", () => {
	it("drops the old master switch after converting it", () => {
		const out = migrateSettings({ showThumbnails: false });
		expect(out).not.toHaveProperty("showThumbnails");
		expect(out.thumbnailLevel).toBe(3);
	});
});

describe("migrateSettings grid columns (#16)", () => {
	it("defaults to 3 when no value is saved", () => {
		expect(migrateSettings({ viewMode: "grid" }).gridColumns).toBe(3);
	});

	it("keeps a valid saved count", () => {
		expect(migrateSettings({ gridColumns: 5 }).gridColumns).toBe(5);
		expect(migrateSettings({ gridColumns: 2 }).gridColumns).toBe(2);
	});

	it("clamps an out of range saved count", () => {
		expect(migrateSettings({ gridColumns: 9 }).gridColumns).toBe(5);
		expect(migrateSettings({ gridColumns: 0 }).gridColumns).toBe(2);
	});

	it("falls back to 3 for a bad saved value", () => {
		expect(migrateSettings({ gridColumns: "many" }).gridColumns).toBe(3);
	});
});
