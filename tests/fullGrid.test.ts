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
