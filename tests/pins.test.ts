import { describe, expect, it } from "vitest";
import { fileExtension, prunePins, rebasePath, rebasePins, sortEntries, splitPinnedNotes, type Entry, type SortOrder } from "../src/pins";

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
	it("puts a pinned folder first among the folders (1.0.87)", () => {
		expect(names(sortEntries(items, "alphabetical", new Set(["Z"])))).toEqual(["Z", "A", "a.md", "b.md", "c.md"]);
	});
});

describe("pinned folders at the top of the folder list (1.0.87)", () => {
	const items = [folder("Alpha"), folder("Beta"), folder("Gamma"), file("note.md", 1, 1)];
	it("keeps pinned folders above the other folders, each group A to Z", () => {
		expect(names(sortEntries(items, "alphabetical", new Set(["Gamma", "Beta"])))).toEqual(["Beta", "Gamma", "Alpha", "note.md"]);
	});
	it("still puts the folders above the notes when pinned notes are above folders", () => {
		const mixed = [folder("Alpha"), folder("Beta"), file("p.md", 1, 1), file("q.md", 1, 1)];
		expect(names(sortEntries(mixed, "alphabetical", new Set(["Beta", "p.md"]), true))).toEqual(["p.md", "Beta", "Alpha", "q.md"]);
	});
	it("follows the reverse order inside the pinned and unpinned folders", () => {
		expect(names(sortEntries(items, "alphabeticalReverse", new Set(["Alpha", "Beta"])))).toEqual(["Beta", "Alpha", "Gamma", "note.md"]);
	});
	it("does not change the order when nothing is pinned", () => {
		expect(names(sortEntries(items, "alphabetical", new Set()))).toEqual(["Alpha", "Beta", "Gamma", "note.md"]);
	});
	it("keeps the old file pins working in the same set (backward compatible)", () => {
		expect(names(sortEntries(items, "alphabetical", new Set(["note.md", "Gamma"])))).toEqual(["Gamma", "Alpha", "Beta", "note.md"]);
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

describe("natural name order", () => {
	it("sorts Note 2 before Note 10, both directions", () => {
		const items = ["Note 10", "Note 2", "Note 1"].map((name) => ({
			path: name,
			name,
			isFolder: false,
			mtime: 0,
			ctime: 0,
		}));
		const names = (order: "alphabetical" | "alphabeticalReverse") =>
			sortEntries(items, order, new Set()).map((e) => e.name);
		expect(names("alphabetical")).toEqual(["Note 1", "Note 2", "Note 10"]);
		expect(names("alphabeticalReverse")).toEqual(["Note 10", "Note 2", "Note 1"]);
	});
});

describe("file extension (1.0.92)", () => {
	it("reads the extension in lowercase, without the dot", () => {
		expect(fileExtension("Note.MD")).toBe("md");
		expect(fileExtension("photo.final.png")).toBe("png");
		expect(fileExtension("archive.tar.gz")).toBe("gz");
	});
	it("has no extension for a name without a dot or a dot file", () => {
		expect(fileExtension("README")).toBe("");
		expect(fileExtension(".gitignore")).toBe("");
		expect(fileExtension("trailing.")).toBe("");
	});
});

describe("sorting by type (1.0.92)", () => {
	const items = [
		file("b.png"),
		file("zeta.md"),
		file("a.pdf"),
		file("alpha.md"),
		file("README"),
		file("c.PNG"),
		folder("Folder B"),
		folder("Folder A"),
	];
	it("orders the notes by extension, then by name inside the same extension", () => {
		expect(names(sortEntries(items, "byType", new Set()))).toEqual([
			"Folder A",
			"Folder B",
			"README",
			"alpha.md",
			"zeta.md",
			"a.pdf",
			"b.png",
			"c.PNG",
		]);
	});
	it("reverses the whole order for Z to A and keeps folders by name A to Z", () => {
		expect(names(sortEntries(items, "byTypeReverse", new Set()))).toEqual([
			"Folder A",
			"Folder B",
			"c.PNG",
			"b.png",
			"a.pdf",
			"zeta.md",
			"alpha.md",
			"README",
		]);
	});
	it("keeps pinned notes first inside the type order", () => {
		expect(names(sortEntries(items, "byType", new Set(["zeta.md"])))).toEqual([
			"Folder A",
			"Folder B",
			"zeta.md",
			"README",
			"alpha.md",
			"a.pdf",
			"b.png",
			"c.PNG",
		]);
	});
});
