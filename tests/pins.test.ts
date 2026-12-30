import { describe, expect, it } from "vitest";
import { prunePins, rebasePath, rebasePins, sortEntries, splitPinnedNotes, type Entry, type SortOrder } from "../src/pins";

const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const file = (path: string, mtime = 0, ctime = 0): Entry => ({ path, name: baseName(path), isFolder: false, mtime, ctime });
const folder = (path: string): Entry => ({ path, name: baseName(path), isFolder: true, mtime: 0, ctime: 0 });
const names = (entries: Entry[]) => entries.map((e) => e.name);

describe("sorting a folder with pinned notes", () => {
	const items = [file("b.md", 3, 1), folder("Z"), file("a.md", 1, 3), file("c.md", 2, 2), folder("A")];
	it("keeps folders first, then pinned notes, then the rest A to Z", () => {
		expect(names(sortEntries(items, "alphabetical", new Set(["c.md"])))).toEqual(["A", "Z", "c.md", "a.md", "b.md"]);
	});
	const pinned = new Set(["a.md", "b.md"]);
	it.each<[SortOrder, string[]]>([
		["alphabeticalReverse", ["Z", "A", "b.md", "a.md", "c.md"]],
		["byModifiedTime", ["A", "Z", "b.md", "a.md", "c.md"]],
		["byModifiedTimeReverse", ["A", "Z", "a.md", "b.md", "c.md"]],
		["byCreatedTime", ["A", "Z", "a.md", "b.md", "c.md"]],
		["byCreatedTimeReverse", ["A", "Z", "b.md", "a.md", "c.md"]],
	])("applies %s inside pinned and inside unpinned", (order, expected) => {
		expect(names(sortEntries(items, order, pinned))).toEqual(expected);
	});
	it("ignores a pin on a folder path", () => {
		expect(names(sortEntries(items, "alphabetical", new Set(["Z"])))).toEqual(["A", "Z", "a.md", "b.md", "c.md"]);
	});
});

describe("pinned notes above folders (#14)", () => {
	const items = [file("b.md", 3, 1), folder("Z"), file("a.md", 1, 3), file("c.md", 2, 2), folder("A")];
	it("puts pinned notes first, then folders, then the rest", () => {
		expect(names(sortEntries(items, "alphabetical", new Set(["c.md"]), true))).toEqual(["c.md", "A", "Z", "a.md", "b.md"]);
	});
	it("keeps folders-first when the option is off", () => {
		expect(names(sortEntries(items, "alphabetical", new Set(["c.md"]), false))).toEqual(["A", "Z", "c.md", "a.md", "b.md"]);
	});
	const pinned = new Set(["a.md", "b.md"]);
	it.each<[SortOrder, string[]]>([
		["alphabetical", ["a.md", "b.md", "A", "Z", "c.md"]],
		["alphabeticalReverse", ["b.md", "a.md", "Z", "A", "c.md"]],
		["byModifiedTime", ["b.md", "a.md", "A", "Z", "c.md"]],
		["byModifiedTimeReverse", ["a.md", "b.md", "A", "Z", "c.md"]],
		["byCreatedTime", ["a.md", "b.md", "A", "Z", "c.md"]],
		["byCreatedTimeReverse", ["b.md", "a.md", "A", "Z", "c.md"]],
	])("applies %s when above folders", (order, expected) => {
		expect(names(sortEntries(items, order, pinned, true))).toEqual(expected);
	});
});

describe("pinned notes section above folders (#14 fix)", () => {
	const notes = [{ path: "b.md" }, { path: "a.md" }, { path: "c.md" }];
	it("moves pinned notes out of the notes list, keeping their order", () => {
		const out = splitPinnedNotes(notes, new Set(["c.md", "a.md"]), true);
		expect(out.pinnedNotes.map((n) => n.path)).toEqual(["a.md", "c.md"]);
		expect(out.otherNotes.map((n) => n.path)).toEqual(["b.md"]);
	});
	it("keeps everything in the notes list when the option is off", () => {
		const out = splitPinnedNotes(notes, new Set(["c.md"]), false);
		expect(out.pinnedNotes).toEqual([]);
		expect(out.otherNotes.map((n) => n.path)).toEqual(["b.md", "a.md", "c.md"]);
	});
	it("returns no pinned section when nothing is pinned", () => {
		const out = splitPinnedNotes(notes, new Set(["gone.md"]), true);
		expect(out.pinnedNotes).toEqual([]);
		expect(out.otherNotes).toHaveLength(3);
	});
});

describe("pin store", () => {
	it("rebases under renamed ancestor", () => {
		expect(rebasePath("Notes/Daily/today.md", "Notes", "Archive")).toBe("Archive/Daily/today.md");
	});
	it("follows rename/move", () => {
		expect(rebasePins(["x/a.md", "b.md"], "x/a.md", "y/a.md")).toEqual(["y/a.md", "b.md"]);
	});
	it("follows folder rename without look-alikes", () => {
		expect(rebasePins(["x/a.md", "xy/b.md"], "x", "z")).toEqual(["z/a.md", "xy/b.md"]);
	});
	it("same array when unchanged", () => {
		const pins = ["a.md"];
		expect(rebasePins(pins, "q.md", "r.md")).toBe(pins);
		expect(prunePins(pins, "q.md")).toBe(pins);
	});
	it("prunes deleted", () => {
		expect(prunePins(["x/a.md", "x/b/c.md", "xy.md", "d.md"], "x")).toEqual(["xy.md", "d.md"]);
		expect(prunePins(["a.md", "d.md"], "d.md")).toEqual(["a.md"]);
	});
});
