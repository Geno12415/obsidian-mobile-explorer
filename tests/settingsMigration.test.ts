import { describe, expect, it } from "vitest";
import {
	migrateSettings,
	REMOVED_SETTING_KEYS,
	resolveNewNoteTitles,
	resolveShowThumbnails,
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
		expect(migrateSettings(null)).toEqual({ showThumbnails: true, newNoteTitles: true });
		expect(migrateSettings(undefined)).toEqual({ showThumbnails: true, newNoteTitles: true });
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
		expect(out.showThumbnails).toBe(false);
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
