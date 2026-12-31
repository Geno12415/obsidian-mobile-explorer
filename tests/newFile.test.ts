import { describe, expect, it } from "vitest";
import { modifiedLabel, newNoteContent } from "../src/newFile";

describe("new note content (#7)", () => {
	const now = new Date(2026, 11, 30, 9, 5, 7);
	it("stays empty when the setting is off (current behaviour)", () => {
		expect(newNoteContent(now, false)).toBe("");
	});
	it("starts with created YAML, then an empty H1, when on", () => {
		expect(newNoteContent(now, true)).toBe(
			"---\ncreated: 2026-12-30 09:05:07\n---\n\n# \n"
		);
	});
	it("never writes a file name into the H1", () => {
		expect(newNoteContent(now, true)).not.toContain("Untitled");
	});
	it("pads single-digit months, days and times", () => {
		expect(newNoteContent(new Date(2027, 0, 2, 3, 4, 5), true)).toBe(
			"---\ncreated: 2027-01-02 03:04:05\n---\n\n# \n"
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
