import { describe, expect, it } from "vitest";
import {
	countCurrent,
	countRecursive,
	folderBadgeText,
	headerSubtitle,
	type CountNode,
} from "../src/counters";

const leaf = (files: string[]): CountNode => ({ folders: [], files });
const node = (folders: CountNode[], files: string[]): CountNode => ({ folders, files });

describe("countCurrent", () => {
	it("counts only direct children", () => {
		const root = node([leaf(["a.md", "b.md"])], ["c.md"]);
		expect(countCurrent(root)).toEqual({ folders: 1, files: 1 });
	});
});

describe("countRecursive", () => {
	it("sums every nested folder and file", () => {
		// root: 1 file + 1 folder; child folder: 2 files + 1 folder; grandchild: 1 file
		const deep = leaf(["z.md"]);
		const mid = node([deep], ["x.md", "y.md"]);
		const root = node([mid], ["c.md"]);
		expect(countRecursive(root)).toEqual({ folders: 2, files: 4 });
	});
});

describe("folderBadgeText", () => {
	it("shows sum for current/recursive, empty for hidden", () => {
		expect(folderBadgeText("current", { folders: 2, files: 3 })).toBe("5");
		expect(folderBadgeText("recursive", { folders: 2, files: 3 })).toBe("5");
		expect(folderBadgeText("hidden", { folders: 2, files: 3 })).toBe("");
	});
});

describe("headerSubtitle", () => {
	it("current: folders and notes", () => {
		expect(headerSubtitle("current", { folders: 2, files: 3 }, false)).toBe("2 folders, 3 notes");
		expect(headerSubtitle("current", { folders: 1, files: 0 }, false)).toBe("1 folder");
		expect(headerSubtitle("current", { folders: 0, files: 1 }, false)).toBe("1 note");
	});
	it("recursive with nesting: N notes in M folders", () => {
		expect(headerSubtitle("recursive", { folders: 5, files: 15 }, true)).toBe("15 notes in 5 folders");
		expect(headerSubtitle("recursive", { folders: 1, files: 1 }, true)).toBe("1 note in 1 folder");
	});
	it("recursive without nesting matches current shape", () => {
		expect(headerSubtitle("recursive", { folders: 0, files: 3 }, false)).toBe("3 notes");
	});
	it("hidden is empty", () => {
		expect(headerSubtitle("hidden", { folders: 2, files: 3 }, true)).toBe("");
	});
});
