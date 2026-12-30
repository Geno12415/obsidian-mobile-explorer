import { describe, expect, it } from "vitest";
import { modifiedLabel, newNoteContent, noteTitleFromPath } from "../src/newFile";

describe("note title from path (#7)", () => {
	it("strips the folder and the .md extension", () => {
		expect(noteTitleFromPath("Notes/Deep/My note 1.md")).toBe("My note 1");
	});
	it("handles a note at the vault root", () => {
		expect(noteTitleFromPath("Untitled.md")).toBe("Untitled");
	});
});

describe("new note content (#7)", () => {
	const now = new Date(2026, 11, 30, 9, 5, 7);
	it("stays empty when the setting is off (current behaviour)", () => {
		expect(newNoteContent("My note", now, false)).toBe("");
	});
	it("starts with created YAML, then the file name as H1, when on", () => {
		expect(newNoteContent("My note", now, true)).toBe(
			"---\ncreated: 2026-12-30 09:05:07\n---\n\n# My note\n"
		);
	});
	it("pads single-digit months, days and times", () => {
		expect(newNoteContent("Untitled", new Date(2027, 0, 2, 3, 4, 5), true)).toBe(
			"---\ncreated: 2027-01-02 03:04:05\n---\n\n# Untitled\n"
		);
	});
	it("uses the file name as typed, including spaces and Arabic", () => {
		expect(newNoteContent("ملاحظة 1", now, true)).toBe(
			"---\ncreated: 2026-12-30 09:05:07\n---\n\n# ملاحظة 1\n"
		);
	});
});

describe("last modified label (#7)", () => {
	it("reads 'Modified' plus date and time to the minute", () => {
		expect(modifiedLabel(new Date(2026, 11, 30, 14, 5).getTime())).toBe(
			"Modified 2026-12-30 14:05"
		);
	});
	it("pads single-digit parts", () => {
		expect(modifiedLabel(new Date(2027, 0, 2, 3, 4).getTime())).toBe(
			"Modified 2027-01-02 03:04"
		);
	});
});
