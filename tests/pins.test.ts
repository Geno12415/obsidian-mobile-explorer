import { describe, expect, it } from "vitest";
import { rebasePins, prunePins, sortEntries, type Entry } from "../src/pins";

const f = (path: string, mtime = 0, ctime = 0): Entry => ({ path, name: path.split("/").pop()!, isFolder: false, mtime, ctime });
const d = (path: string): Entry => ({ path, name: path.split("/").pop()!, isFolder: true, mtime: 0, ctime: 0 });
const names = (es: Entry[]) => es.map((e) => e.name);

describe("sorting a folder with pinned notes", () => {
	const items = [f("b.md", 3, 1), d("Z"), f("a.md", 1, 3), f("c.md", 2, 2), d("A")];

	it("keeps folders first, then pinned notes, then the rest A to Z", () => {
		expect(names(sortEntries(items, "alphabetical", new Set(["c.md"])))).toEqual(["A", "Z", "c.md", "a.md", "b.md"]);
	});
	it("applies the chosen order inside pinned and inside unpinned", () => {
		const pinned = new Set(["a.md", "b.md"]);
		expect(names(sortEntries(items, "byModifiedTime", pinned))).toEqual(["A", "Z", "b.md", "a.md", "c.md"]);
		expect(names(sortEntries(items, "byCreatedTimeReverse", pinned))).toEqual(["A", "Z", "b.md", "a.md", "c.md"]);
		expect(names(sortEntries(items, "alphabeticalReverse", pinned))).toEqual(["Z", "A", "b.md", "a.md", "c.md"]);
		expect(names(sortEntries(items, "byModifiedTimeReverse", pinned))).toEqual(["A", "Z", "a.md", "b.md", "c.md"]);
		expect(names(sortEntries(items, "byCreatedTime", pinned))).toEqual(["A", "Z", "a.md", "b.md", "c.md"]);
	});
	it("ignores a pin on a folder path", () => {
		expect(names(sortEntries(items, "alphabetical", new Set(["Z"])))).toEqual(["A", "Z", "a.md", "b.md", "c.md"]);
	});
});

describe("pin store", () => {
	it("follows a renamed or moved note", () => {
		expect(rebasePins(["x/a.md", "b.md"], "x/a.md", "y/a.md")).toEqual(["y/a.md", "b.md"]);
	});
	it("follows notes inside a renamed folder, without touching look-alike folders", () => {
		expect(rebasePins(["x/a.md", "xy/b.md"], "x", "z")).toEqual(["z/a.md", "xy/b.md"]);
	});
	it("returns the same array when nothing changed", () => {
		const pins = ["a.md"];
		expect(rebasePins(pins, "q.md", "r.md")).toBe(pins);
		expect(prunePins(pins, "q.md")).toBe(pins);
	});
	it("drops a deleted note and notes inside a deleted folder", () => {
		expect(prunePins(["x/a.md", "x/b/c.md", "xy.md", "d.md"], "x")).toEqual(["xy.md", "d.md"]);
		expect(prunePins(["a.md", "d.md"], "d.md")).toEqual(["a.md"]);
	});
});
