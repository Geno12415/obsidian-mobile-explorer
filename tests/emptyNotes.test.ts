import { describe, expect, it } from "vitest";
import { isEmptyNewNoteContent, isTrashableEmptyNote } from "../src/emptyNotes";
import { newNoteContent } from "../src/newFile";

const created = newNoteContent(new Date(2027, 0, 2, 3, 4, 5), true);

describe("empty new note content (#59)", () => {
	it("counts the untouched template as empty", () => {
		expect(isEmptyNewNoteContent(created)).toBe(true);
	});
	it("counts a totally empty note as empty (setting was off)", () => {
		expect(isEmptyNewNoteContent("")).toBe(true);
		expect(isEmptyNewNoteContent("\n\n  \n")).toBe(true);
	});
	it("counts only whitespace and a bare # as empty", () => {
		expect(isEmptyNewNoteContent("# ")).toBe(true);
		expect(isEmptyNewNoteContent("#")).toBe(true);
		expect(isEmptyNewNoteContent("\r\n# \r\n")).toBe(true);
		expect(isEmptyNewNoteContent("---\ncreated: 2027-01-02 03:04:05\n---\n\n# \n")).toBe(true);
	});
	it("never counts any real text as empty", () => {
		expect(isEmptyNewNoteContent("# Hello")).toBe(false);
		expect(isEmptyNewNoteContent("# \nhi")).toBe(false);
		expect(isEmptyNewNoteContent("hi")).toBe(false);
		expect(isEmptyNewNoteContent("## ")).toBe(false);
		expect(isEmptyNewNoteContent("# h")).toBe(false);
		expect(isEmptyNewNoteContent("# \n\n#")).toBe(false);
	});
	it("keeps a note whose YAML the user changed (any property counts)", () => {
		expect(isEmptyNewNoteContent("---\ncreated: 2027-01-02 03:04:05\ntags: x\n---\n# \n")).toBe(false);
		expect(isEmptyNewNoteContent("---\ncreated: 2027-01-02 03:04:05\n---\n# \n# Title\n")).toBe(false);
		expect(isEmptyNewNoteContent("---\ncreated: 02-01-2027\n---\n# \n")).toBe(false);
	});
	it("keeps a note that has only a property block and no title (not our template)", () => {
		expect(isEmptyNewNoteContent("---\ntags: [a]\n---\n")).toBe(false);
	});
});

describe("trashable empty note (#59)", () => {
	it("trashes an empty Untitled note and Untitled N notes", () => {
		expect(isTrashableEmptyNote("Untitled", created)).toBe(true);
		expect(isTrashableEmptyNote("Untitled 1", "")).toBe(true);
		expect(isTrashableEmptyNote("Untitled 12", "# ")).toBe(true);
	});
	it("never trashes a note with a real name", () => {
		expect(isTrashableEmptyNote("Ideas", "")).toBe(false);
		expect(isTrashableEmptyNote("Untitled of mine", "")).toBe(false);
		expect(isTrashableEmptyNote("Untitled-2", "")).toBe(false);
		expect(isTrashableEmptyNote("untitled", "")).toBe(false);
	});
	it("never trashes an Untitled note that has text", () => {
		expect(isTrashableEmptyNote("Untitled 3", "# \nbuy milk")).toBe(false);
		expect(isTrashableEmptyNote("Untitled", "# Later title\n")).toBe(false);
	});
});
