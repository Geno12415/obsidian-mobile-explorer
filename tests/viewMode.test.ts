import { describe, expect, it } from "vitest";
import { sortEntries, type Entry, type SortOrder } from "../src/pins";
import {
	gridCellShowsPicture,
	isGridMediaExtension,
	normalizeThumbnailLevel,
	normalizeViewMode,
	splitForViewMode,
	thumbnailLevelAllows,
	thumbnailLevelForViewChange,
} from "../src/viewMode";

interface Item extends Entry {
	ext: string | null;
}

const file = (name: string, ext: string | null, mtime = 0, size = 0): Item => ({
	path: `Notes/${name}`,
	name,
	isFolder: false,
	mtime,
	ctime: mtime,
	size,
	ext,
});
const folder = (name: string): Item => ({
	path: `Notes/${name}`,
	name,
	isFolder: true,
	mtime: 0,
	ctime: 0,
	ext: null,
});
const extOf = (item: Item) => item.ext;
const names = (items: Item[]) => items.map((i) => i.name);

describe("normalizeViewMode", () => {
	it("keeps grid and falls back to list for anything else", () => {
		expect(normalizeViewMode("grid")).toBe("grid");
		expect(normalizeViewMode("list")).toBe("list");
		expect(normalizeViewMode("cards")).toBe("list");
		expect(normalizeViewMode(undefined)).toBe("list");
	});
});

describe("normalizeThumbnailLevel", () => {
	it("keeps 1, 2 and 3 and defaults to 2", () => {
		expect(normalizeThumbnailLevel(1)).toBe(1);
		expect(normalizeThumbnailLevel(2)).toBe(2);
		expect(normalizeThumbnailLevel(3)).toBe(3);
		expect(normalizeThumbnailLevel(0)).toBe(2);
		expect(normalizeThumbnailLevel("3")).toBe(2);
		expect(normalizeThumbnailLevel(undefined)).toBe(2);
	});
});

describe("thumbnailLevelForViewChange (mode switch rule)", () => {
	it("moves level 3 to 2 when switching to List + image grid", () => {
		expect(thumbnailLevelForViewChange("grid", 3)).toBe(2);
	});

	it("keeps levels 1 and 2 when switching to the grid", () => {
		expect(thumbnailLevelForViewChange("grid", 1)).toBe(1);
		expect(thumbnailLevelForViewChange("grid", 2)).toBe(2);
	});

	it("does not change the level when switching back to the list", () => {
		expect(thumbnailLevelForViewChange("list", 3)).toBe(3);
		expect(thumbnailLevelForViewChange("list", 1)).toBe(1);
	});
});

describe("isGridMediaExtension", () => {
	it("takes images and videos only", () => {
		expect(isGridMediaExtension("png")).toBe(true);
		expect(isGridMediaExtension("JPG")).toBe(true);
		expect(isGridMediaExtension("mp4")).toBe(true);
		expect(isGridMediaExtension("MOV")).toBe(true);
		expect(isGridMediaExtension("pdf")).toBe(false);
		expect(isGridMediaExtension("md")).toBe(false);
		expect(isGridMediaExtension("zip")).toBe(false);
	});
});

describe("splitForViewMode", () => {
	const items: Item[] = [
		file("b.png", "png"),
		folder("Archive"),
		file("c.md", "md"),
		file("clip.mp4", "mp4"),
		file("doc.pdf", "pdf"),
		file("a.jpg", "jpg"),
	];

	it("keeps every item as a row in the list mode", () => {
		const { rows, grid } = splitForViewMode(items, "list", extOf);
		expect(names(rows)).toEqual(names(items));
		expect(grid).toEqual([]);
	});

	it("moves images and videos to the grid in the grid mode", () => {
		const { rows, grid } = splitForViewMode(items, "grid", extOf);
		expect(names(grid)).toEqual(["b.png", "clip.mp4", "a.jpg"]);
		expect(names(rows)).toEqual(["Archive", "c.md", "doc.pdf"]);
	});

	it("never moves folders, notes or PDFs into the grid", () => {
		const { rows, grid } = splitForViewMode(
			[folder("F"), file("n.md", "md"), file("p.pdf", "pdf")],
			"grid",
			extOf
		);
		expect(grid).toEqual([]);
		expect(names(rows)).toEqual(["F", "n.md", "p.pdf"]);
	});

	it("does not change the input", () => {
		const copy = [...items];
		splitForViewMode(items, "grid", extOf);
		expect(items).toEqual(copy);
	});
});

describe("grid order follows the sort menu", () => {
	const items: Item[] = [
		file("photo-b.png", "png", 300, 40),
		file("photo-a.jpg", "jpg", 100, 900),
		file("clip.mp4", "mp4", 200, 500),
		file("note.md", "md", 150, 10),
		file("scan.pdf", "pdf", 50, 700),
	];

	it.each<[SortOrder, string[]]>([
		["alphabetical", ["clip.mp4", "photo-a.jpg", "photo-b.png"]],
		["alphabeticalReverse", ["photo-b.png", "photo-a.jpg", "clip.mp4"]],
		["byModifiedTime", ["photo-b.png", "clip.mp4", "photo-a.jpg"]],
		["byModifiedTimeReverse", ["photo-a.jpg", "clip.mp4", "photo-b.png"]],
		["bySize", ["photo-a.jpg", "clip.mp4", "photo-b.png"]],
		["bySizeReverse", ["photo-b.png", "clip.mp4", "photo-a.jpg"]],
	])("keeps %s inside the grid", (order, expected) => {
		const sorted = sortEntries(items, order, new Set());
		const { grid } = splitForViewMode(sorted, "grid", extOf);
		expect(names(grid)).toEqual(expected);
	});

	it("keeps pinned media first in the grid when pinned sorts first", () => {
		const sorted = sortEntries(items, "alphabetical", new Set(["Notes/photo-b.png"]));
		const { grid } = splitForViewMode(sorted, "grid", extOf);
		expect(names(grid)).toEqual(["photo-b.png", "clip.mp4", "photo-a.jpg"]);
	});
});

describe("large folders", () => {
	it("puts every image in the grid with no cap", () => {
		const many: Item[] = [];
		for (let i = 0; i < 1000; i++) {
			many.push(file(`img-${String(i).padStart(4, "0")}.jpg`, "jpg", i));
		}
		many.push(file("note.md", "md"));
		const sorted = sortEntries(many, "byModifiedTime", new Set());
		const { rows, grid } = splitForViewMode(sorted, "grid", extOf);
		expect(grid).toHaveLength(1000);
		expect(names(rows)).toEqual(["note.md"]);
	});
});

describe("gridCellShowsPicture", () => {
	it("shows a picture for images and videos at levels 1 and 2", () => {
		expect(gridCellShowsPicture(1, "png")).toBe(true);
		expect(gridCellShowsPicture(2, "mp4")).toBe(true);
	});

	it("shows the icon and name at level 3", () => {
		expect(gridCellShowsPicture(3, "png")).toBe(false);
		expect(gridCellShowsPicture(3, "mp4")).toBe(false);
	});

	it("never shows a picture for other files", () => {
		expect(gridCellShowsPicture(2, "pdf")).toBe(false);
		expect(gridCellShowsPicture(2, "md")).toBe(false);
	});
});

describe("thumbnailLevelAllows", () => {
	it("adds PDF at level 2 only", () => {
		expect(thumbnailLevelAllows(1, "pdf")).toBe(false);
		expect(thumbnailLevelAllows(2, "pdf")).toBe(true);
		expect(thumbnailLevelAllows(3, "pdf")).toBe(false);
	});

	it("allows images and video at levels 1 and 2 only", () => {
		for (const kind of ["image", "video"] as const) {
			expect(thumbnailLevelAllows(1, kind)).toBe(true);
			expect(thumbnailLevelAllows(2, kind)).toBe(true);
			expect(thumbnailLevelAllows(3, kind)).toBe(false);
		}
	});
});
