import { describe, expect, it } from "vitest";
import { capitalTitleLetter, modifiedLabel, newNoteContent, newNoteTitleCursor } from "../src/newFile";

describe("new note content (#7)", () => {
	const now = new Date(2026, 11, 30, 9, 5, 7);
	it("stays empty when the setting is off (current behaviour)", () => {
		expect(newNoteContent(now, false)).toBe("");
	});
	it("starts with created YAML, then an empty H1, when on", () => {
		expect(newNoteContent(now, true)).toBe(
			"---\ncreated: 2026-12-30 09:05:07\n---\n# \n"
		);
	});
	it("has no blank line between the YAML block and the H1 (#58)", () => {
		expect(newNoteContent(now, true)).not.toContain("\n\n");
		expect(newNoteContent(now, true).split("\n")[3]).toBe("# ");
	});
	it("never writes a file name into the H1", () => {
		expect(newNoteContent(now, true)).not.toContain("Untitled");
	});
	it("pads single-digit months, days and times", () => {
		expect(newNoteContent(new Date(2027, 0, 2, 3, 4, 5), true)).toBe(
			"---\ncreated: 2027-01-02 03:04:05\n---\n# \n"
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

describe("new note caret and title capital (new-note request)", () => {
	it("puts the caret after the # of the empty H1", () => {
		const content = newNoteContent(new Date(2026, 11, 30, 9, 5, 7), true);
		expect(newNoteTitleCursor(content)).toEqual({ line: 3, ch: 2 });
	});
	it("finds the empty title after the closing fence, not at a fixed line", () => {
		const content = "---\ncreated: 2027-01-02 09:00:00\ntags: a\n---\n# \n";
		expect(newNoteTitleCursor(content)).toEqual({ line: 4, ch: 2 });
	});
	it("has no caret position when the frontmatter is not closed", () => {
		expect(newNoteTitleCursor("---\ncreated: x\n# \n")).toBeNull();
	});
	it("has no caret position when the note is empty (setting off)", () => {
		expect(newNoteTitleCursor(newNoteContent(new Date(), false))).toBeNull();
	});
	it("capitalises a lowercase Latin first letter of the title", () => {
		expect(capitalTitleLetter("# hello")).toBe("H");
		expect(capitalTitleLetter("# z")).toBe("Z");
	});
	it("leaves everything else alone", () => {
		expect(capitalTitleLetter("# Hello")).toBeNull();
		expect(capitalTitleLetter("# 1abc")).toBeNull();
		expect(capitalTitleLetter("# ")).toBeNull();
		expect(capitalTitleLetter("#hello")).toBeNull();
		expect(capitalTitleLetter("# مرحبا")).toBeNull();
		expect(capitalTitleLetter("## hello")).toBeNull();
	});
});
