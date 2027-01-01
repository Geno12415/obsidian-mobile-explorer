import { describe, expect, it } from "vitest";
import {
	folderNotePath,
	isFolderNoteName,
	moveFolderNoteFirst,
} from "../src/folderNotes";

describe("folderNotePath", () => {
	it("puts the note inside its folder, named like the folder", () => {
		expect(folderNotePath("Projects/Ideas", "Ideas")).toBe("Projects/Ideas/Ideas.md");
	});

	it("works for a folder at the top of the vault", () => {
		expect(folderNotePath("Inbox", "Inbox")).toBe("Inbox/Inbox.md");
	});

	it("keeps Arabic and spaces in the name", () => {
		expect(folderNotePath("ملفات/مشروع جديد", "مشروع جديد")).toBe(
			"ملفات/مشروع جديد/مشروع جديد.md"
		);
	});
});

describe("isFolderNoteName", () => {
	it("matches a Markdown note with the folder's name", () => {
		expect(isFolderNoteName("Ideas", "md", "Ideas")).toBe(true);
	});

	it("does not match other names, other extensions or other case", () => {
		expect(isFolderNoteName("Notes", "md", "Ideas")).toBe(false);
		expect(isFolderNoteName("Ideas", "canvas", "Ideas")).toBe(false);
		expect(isFolderNoteName("ideas", "md", "Ideas")).toBe(false);
	});

	it("never matches the root folder, which has no name", () => {
		expect(isFolderNoteName("", "md", "")).toBe(false);
	});
});

describe("moveFolderNoteFirst", () => {
	const isNote = (name: string) => name === "Ideas";

	it("moves the folder note to the front and keeps the rest in order", () => {
		expect(moveFolderNoteFirst(["A", "B", "Ideas", "C"], isNote)).toEqual([
			"Ideas",
			"A",
			"B",
			"C",
		]);
	});

	it("leaves the list alone when the note is already first", () => {
		const list = ["Ideas", "A"];
		expect(moveFolderNoteFirst(list, isNote)).toBe(list);
	});

	it("leaves the list alone when there is no folder note", () => {
		const list = ["A", "B"];
		expect(moveFolderNoteFirst(list, isNote)).toBe(list);
	});

	it("does not change the input array", () => {
		const list = ["A", "Ideas", "B"];
		moveFolderNoteFirst(list, isNote);
		expect(list).toEqual(["A", "Ideas", "B"]);
	});
});
