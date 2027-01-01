// Full Grid (#43, step 1 of #44): the "tiles" view mode puts every item in
// the grid, and the Columns row shows for it too.
import { describe, expect, it } from "vitest";
import {
	isTilesMode,
	normalizeViewMode,
	splitForViewMode,
	thumbnailLevelForViewChange,
} from "../src/viewMode";
import { columnsRowVisible } from "../src/sortPanelModel";

describe("full Grid view mode (#43)", () => {
	it("keeps tiles as a view value and falls back to list for unknown values", () => {
		expect(normalizeViewMode("tiles")).toBe("tiles");
		expect(normalizeViewMode("grid")).toBe("grid");
		expect(normalizeViewMode("list")).toBe("list");
		expect(normalizeViewMode("cards")).toBe("list");
		expect(normalizeViewMode(undefined)).toBe("list");
	});

	it("only the tiles value is the full Grid", () => {
		expect(isTilesMode("tiles")).toBe(true);
		expect(isTilesMode("grid")).toBe(false);
		expect(isTilesMode("list")).toBe(false);
	});

	it("puts every item in the grid in tiles mode, in sort order, with no rows", () => {
		const items = [
			{ name: "Folder", ext: null },
			{ name: "a.md", ext: "md" },
			{ name: "b.png", ext: "png" },
			{ name: "c.pdf", ext: "pdf" },
		];
		const out = splitForViewMode(items, "tiles", (i) => i.ext);
		expect(out.rows).toEqual([]);
		expect(out.grid).toEqual(items);
	});

	it("keeps the list and image grid split unchanged", () => {
		const items = [
			{ name: "a.md", ext: "md" },
			{ name: "b.png", ext: "png" },
		];
		expect(splitForViewMode(items, "list", (i) => i.ext).rows).toEqual(items);
		const grid = splitForViewMode(items, "grid", (i) => i.ext);
		expect(grid.rows).toEqual([items[0]]);
		expect(grid.grid).toEqual([items[1]]);
	});

	it("leaves thumbnail level 3 alone when switching to the full Grid", () => {
		expect(thumbnailLevelForViewChange("tiles", 3)).toBe(3);
		expect(thumbnailLevelForViewChange("grid", 3)).toBe(2);
	});

	it("shows the Columns row for the full Grid as well as the image grid", () => {
		expect(columnsRowVisible("tiles")).toBe(true);
		expect(columnsRowVisible("grid")).toBe(true);
		expect(columnsRowVisible("list")).toBe(false);
	});
});

// Full Grid tile rules (#44, #45): what each tile shows in its square.
import {
	TILES_FOLLOW_DISPLAY_SIZE,
	mediaTileShowsPicture,
	noteTileShowsExcerpt,
	tileContentFor,
} from "../src/fullGrid";

describe("full Grid tile content (#44, #45)", () => {
	it("keeps tiles on the Columns size, not the display size (#28, #46)", () => {
		expect(TILES_FOLLOW_DISPLAY_SIZE).toBe(false);
	});

	it("shows a note's text only when note preview is on and the level is not 3 (#44)", () => {
		expect(noteTileShowsExcerpt(1, true)).toBe(true);
		expect(noteTileShowsExcerpt(2, true)).toBe(true);
		expect(noteTileShowsExcerpt(3, true)).toBe(false);
		expect(noteTileShowsExcerpt(1, false)).toBe(false);
		expect(noteTileShowsExcerpt(2, false)).toBe(false);
	});

	it("gives pictures to images and videos on levels 1 and 2 (#45)", () => {
		expect(mediaTileShowsPicture(1, "png")).toBe(true);
		expect(mediaTileShowsPicture(2, "JPG")).toBe(true);
		expect(mediaTileShowsPicture(2, "mp4")).toBe(true);
		expect(mediaTileShowsPicture(3, "png")).toBe(false);
		expect(mediaTileShowsPicture(3, "mp4")).toBe(false);
	});

	it("gives a PDF its picture only on level 2 (#45)", () => {
		expect(mediaTileShowsPicture(2, "pdf")).toBe(true);
		expect(mediaTileShowsPicture(2, "PDF")).toBe(true);
		expect(mediaTileShowsPicture(1, "pdf")).toBe(false);
		expect(mediaTileShowsPicture(3, "pdf")).toBe(false);
	});

	it("picks the tile square: picture, note text, or icon and name (#44, #45)", () => {
		expect(tileContentFor(1, "md", true)).toBe("excerpt");
		expect(tileContentFor(1, "MD", true)).toBe("excerpt");
		expect(tileContentFor(1, "md", false)).toBe("icon");
		expect(tileContentFor(3, "md", true)).toBe("icon");
		expect(tileContentFor(1, "jpg", false)).toBe("picture");
		expect(tileContentFor(2, "pdf", false)).toBe("picture");
		expect(tileContentFor(1, "pdf", true)).toBe("icon");
		expect(tileContentFor(3, "mp4", true)).toBe("icon");
		expect(tileContentFor(2, "docx", true)).toBe("icon");
		expect(tileContentFor(2, "zip", true)).toBe("icon");
	});
});
