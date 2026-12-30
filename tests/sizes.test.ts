import { describe, expect, it } from "vitest";
import { isSizeOrder, sortEntries, type Entry } from "../src/pins";
import { attachmentCount, folderSize, formatSize, metaExtension, showsFileStats, type SizeNode } from "../src/sizes";
import { isShownFile } from "../src/filters";

describe("folder size (#5)", () => {
	const tree: SizeNode = {
		files: [{ name: "a.md", size: 100 }, { name: "pic.png", size: 5000 }],
		folders: [{ files: [{ name: "b.md", size: 20 }], folders: [{ files: [{ name: "c.pdf", size: 300 }], folders: [] }] }],
	};
	it("adds every file in the folder and its subfolders", () => {
		expect(folderSize(tree, false)).toBe(5420);
	});
	it("counts only visible files when hide attachments is on", () => {
		expect(folderSize(tree, true)).toBe(120);
	});
	it("is 0 for an empty folder", () => {
		expect(folderSize({ files: [], folders: [] }, false)).toBe(0);
	});
});

describe("file size text (#5)", () => {
	it.each<[number, string]>([
		[0, "0 B"],
		[512, "512 B"],
		[1024, "1 KB"],
		[12_800, "12.5 KB"],
		[1_468_006, "1.4 MB"],
		[3_221_225_472, "3 GB"],
	])("%i bytes reads %s", (bytes, text) => {
		expect(formatSize(bytes)).toBe(text);
	});
});

describe("attachment count (#5)", () => {
	it("counts each embedded non-Markdown file once, by the file the link opens", () => {
		expect(attachmentCount(["img/pic.png", "Other note.md", "doc.pdf", "img/pic.png", "Board.canvas", "Tasks.base"])).toBe(4);
	});
	it("skips embeds that point to no file", () => {
		expect(attachmentCount([null, "doc.pdf", null])).toBe(1);
	});
	it("is 0 with no embeds", () => {
		expect(attachmentCount([])).toBe(0);
	});
});

describe("extension in the meta line (#22)", () => {
	it("off: Markdown notes show no extension", () => {
		expect(metaExtension("md", false)).toBeNull();
	});
	it("on: Markdown notes show MD", () => {
		expect(metaExtension("md", true)).toBe("MD");
	});
	it("other files never show their type in the meta line (#25), on or off", () => {
		expect(metaExtension("pdf", false)).toBeNull();
		expect(metaExtension("canvas", false)).toBeNull();
		expect(metaExtension("txt", false)).toBeNull();
		expect(metaExtension("json", true)).toBeNull();
		expect(metaExtension("pdf", true)).toBeNull();
		expect(metaExtension("canvas", true)).toBeNull();
	});
	it("files with no extension show nothing, on or off", () => {
		expect(metaExtension("", false)).toBeNull();
		expect(metaExtension("", true)).toBeNull();
	});
	it("with hide attachments on, attachments stay hidden and notes still get MD", () => {
		expect(isShownFile("photo.png", true)).toBe(false);
		expect(isShownFile("Aug 30.md", true)).toBe(true);
		expect(metaExtension("md", true)).toBe("MD");
	});
});

const sized = (name: string, size: number, isFolder = false): Entry => ({ path: name, name, isFolder, mtime: 0, ctime: 0, size });
const names = (entries: Entry[]) => entries.map((e) => e.name);

describe("sort by size (#5)", () => {
	const items = [sized("a.md", 10), sized("B", 900, true), sized("b.md", 500), sized("A", 5, true), sized("c.md", 100)];
	it("largest first: folders by size, then notes by size", () => {
		expect(names(sortEntries(items, "bySize", new Set()))).toEqual(["B", "A", "b.md", "c.md", "a.md"]);
	});
	it("smallest first", () => {
		expect(names(sortEntries(items, "bySizeReverse", new Set()))).toEqual(["A", "B", "a.md", "c.md", "b.md"]);
	});
	it("keeps pinned notes above the rest", () => {
		expect(names(sortEntries(items, "bySize", new Set(["a.md"])))).toEqual(["B", "A", "a.md", "b.md", "c.md"]);
	});
	it("breaks size ties by name", () => {
		expect(names(sortEntries([sized("b.md", 1), sized("a.md", 1)], "bySize", new Set()))).toEqual(["a.md", "b.md"]);
	});
});

describe("size sort orders", () => {
	it("knows which orders sort by size", () => {
		expect([isSizeOrder("bySize"), isSizeOrder("bySizeReverse"), isSizeOrder("alphabetical")]).toEqual([true, true, false]);
	});
});

describe("refresh after leaving an edited note", () => {
	const off = { showFileSize: false, showAttachmentCount: false, sortOrder: "alphabetical" as const };
	it.each<[string, Parameters<typeof showsFileStats>[0], boolean]>([
		["nothing size-related is on", off, false],
		["file size is shown", { ...off, showFileSize: true }, true],
		["attachment count is shown", { ...off, showAttachmentCount: true }, true],
		["a size sort is active", { ...off, sortOrder: "bySizeReverse" }, true],
	])("when %s", (_label, settings, expected) => {
		expect(showsFileStats(settings)).toBe(expected);
	});
});
