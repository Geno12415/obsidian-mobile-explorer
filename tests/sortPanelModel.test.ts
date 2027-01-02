import { describe, expect, it } from "vitest";
import {
	FILE_SEARCH_ICON_ID,
	FILE_SEARCH_ICON_SVG,
	GRID_ICON_ID,
	GRID_ICON_SVG,
	LIST_ICON_ID,
	LIST_ICON_SVG,
	LIST_THUMBS_ICON_ID,
	LIST_THUMBS_ICON_SVG,
	MENU_ICONS,
	PIN_ICON_ID,
	PIN_ICON_SVG,
	SORT_ICON_IDS,
	SORT_ROWS,
	activeSortSide,
	allSortOrders,
	columnChoices,
	columnsRowVisible,
	nextSortOrder,
	sortRowSide,
} from "../src/sortPanelModel";
import { DEFAULT_GRID_COLUMNS, GRID_COLUMNS_MAX, GRID_COLUMNS_MIN } from "../src/gridLayout";
import type { SortOrder } from "../src/pins";

// The eight orders of 1.0.90 (stored values must not change), plus the two of
// Type and the one of Manual (1.0.92). EIGHT_ORDERS is the name kept from 1.0.90.
const EIGHT_ORDERS: SortOrder[] = [
	"alphabetical",
	"alphabeticalReverse",
	"byModifiedTime",
	"byModifiedTimeReverse",
	"byCreatedTime",
	"byCreatedTimeReverse",
	"bySize",
	"bySizeReverse",
	"byType",
	"byTypeReverse",
	"manual",
];

const TITLES: Record<string, string> = {
	alphabetical: "Name: A → Z",
	alphabeticalReverse: "Name: Z → A",
	byModifiedTime: "Modified time: newest first",
	byModifiedTimeReverse: "Modified time: oldest first",
	byCreatedTime: "Created time: newest first",
	byCreatedTimeReverse: "Created time: oldest first",
	bySize: "File size: largest first",
	bySizeReverse: "File size: smallest first",
	byType: "Type: A → Z",
	byTypeReverse: "Type: Z → A",
	manual: "Manual order",
};

describe("sort menu fields", () => {
	it("has six fields, one per criterion, Manual last", () => {
		expect(SORT_ROWS.map((r) => r.label)).toEqual([
			"Name",
			"Modified time",
			"Created time",
			"File size",
			"Type",
			"Manual",
		]);
	});

	it("offers each of the eleven sort orders exactly once", () => {
		const offered = allSortOrders();
		expect(offered).toHaveLength(11);
		expect([...offered].sort()).toEqual([...EIGHT_ORDERS].sort());
	});

	it("gives every order its accessible name", () => {
		const titles: Record<string, string> = {};
		for (const row of SORT_ROWS) {
			titles[row.first.order] = row.first.title;
			if (row.second) titles[row.second.order] = row.second.title;
		}
		expect(titles).toEqual(TITLES);
	});

	it("shows the meaning of each direction in English", () => {
		const texts: Record<string, string> = {};
		for (const row of SORT_ROWS) {
			texts[row.first.order] = row.first.text;
			if (row.second) texts[row.second.order] = row.second.text;
		}
		expect(texts).toEqual({
			alphabetical: "A → Z",
			alphabeticalReverse: "Z → A",
			byModifiedTime: "Newest first",
			byModifiedTimeReverse: "Oldest first",
			byCreatedTime: "Newest first",
			byCreatedTimeReverse: "Oldest first",
			bySize: "Largest first",
			bySizeReverse: "Smallest first",
			byType: "A → Z",
			byTypeReverse: "Z → A",
			manual: "Custom",
		});
	});

	it("puts the two directions of one field in the same field", () => {
		for (const order of EIGHT_ORDERS) {
			expect(sortRowSide(order)).not.toBeNull();
		}
		expect(sortRowSide("alphabetical")?.row.id).toBe("name");
		expect(sortRowSide("alphabeticalReverse")?.row.id).toBe("name");
		expect(sortRowSide("bySizeReverse")?.row.id).toBe("size");
	});

	it("marks the active direction of the matching field only", () => {
		for (const order of EIGHT_ORDERS) {
			let activeCount = 0;
			for (const row of SORT_ROWS) {
				const side = activeSortSide(order, row);
				if (side !== null) {
					activeCount++;
					expect(row.id).toBe(sortRowSide(order)?.row.id);
					expect(side).toBe(sortRowSide(order)?.side);
				}
			}
			expect(activeCount).toBe(1);
		}
	});

	it("gives no active side for a field that does not hold the order", () => {
		expect(activeSortSide("bySize", SORT_ROWS[0])).toBeNull();
	});

	it("flips the direction when the active field is tapped again", () => {
		expect(nextSortOrder("alphabetical", "name")).toBe("alphabeticalReverse");
		expect(nextSortOrder("alphabeticalReverse", "name")).toBe("alphabetical");
		expect(nextSortOrder("byModifiedTime", "modified")).toBe("byModifiedTimeReverse");
		expect(nextSortOrder("bySizeReverse", "size")).toBe("bySize");
	});

	it("selects another field with its default (first) direction", () => {
		expect(nextSortOrder("alphabeticalReverse", "modified")).toBe("byModifiedTime");
		expect(nextSortOrder("byModifiedTimeReverse", "created")).toBe("byCreatedTime");
		expect(nextSortOrder("byCreatedTimeReverse", "size")).toBe("bySize");
		expect(nextSortOrder("bySize", "name")).toBe("alphabetical");
	});

	it("keeps Manual on its one direction when tapped again", () => {
		expect(nextSortOrder("manual", "manual")).toBe("manual");
		expect(nextSortOrder("alphabetical", "manual")).toBe("manual");
		expect(nextSortOrder("manual", "name")).toBe("alphabetical");
		expect(sortRowSide("manual")?.row.id).toBe("manual");
	});

	it("flips the type direction and selects Type with A → Z first", () => {
		expect(nextSortOrder("byType", "type")).toBe("byTypeReverse");
		expect(nextSortOrder("byTypeReverse", "type")).toBe("byType");
		expect(nextSortOrder("bySizeReverse", "type")).toBe("byType");
		expect(nextSortOrder("byType", "size")).toBe("bySize");
	});
});

describe("view rules", () => {
	it("shows the Columns row only in the grid view", () => {
		expect(columnsRowVisible("grid")).toBe(true);
		expect(columnsRowVisible("list")).toBe(false);
	});

	it("has an icon for each of the three views, and the list icon is the old list", () => {
		expect(LIST_ICON_ID).toMatch(/^[a-z-]+$/);
		expect(LIST_ICON_SVG).toContain('<path d="M8 6h13"/>');
		expect(GRID_ICON_ID).toMatch(/^[a-z-]+$/);
		expect(GRID_ICON_SVG.match(/<rect/g)).toHaveLength(4);
		expect(LIST_THUMBS_ICON_ID).toMatch(/^[a-z-]+$/);
		expect(LIST_THUMBS_ICON_SVG).toContain("<rect");
	});

	it("draws the List + image grid icon like the owner's picture (1.0.98, #66)", () => {
		// Two rows on top: a round dot and a line, each row; two equal squares under them.
		expect(LIST_THUMBS_ICON_SVG.match(/<circle/g)).toHaveLength(2);
		expect(LIST_THUMBS_ICON_SVG.match(/<path d="M9\.85 /g)).toHaveLength(2);
		const squares = LIST_THUMBS_ICON_SVG.match(/<rect [^>]*>/g) ?? [];
		expect(squares).toHaveLength(2);
		for (const sq of squares) {
			expect(sq).toContain('width="4.8" height="4.7"');
			expect(sq).toContain('rx="1"');
		}
		// Same stroke style as the List and Grid icons.
		expect(LIST_THUMBS_ICON_SVG).toContain('stroke-width="1.75"');
		expect(LIST_THUMBS_ICON_SVG).toContain('stroke-linecap="round"');
		expect(LIST_THUMBS_ICON_SVG).toContain('stroke-linejoin="round"');
	});
});

describe("toggle row icons", () => {
	it("has a pin icon and a file-search icon, each with its own id", () => {
		expect(PIN_ICON_ID).toMatch(/^[a-z-]+$/);
		expect(FILE_SEARCH_ICON_ID).toMatch(/^[a-z-]+$/);
		expect(PIN_ICON_ID).not.toBe(FILE_SEARCH_ICON_ID);
		expect(PIN_ICON_SVG).toContain("<path");
		expect(FILE_SEARCH_ICON_SVG).toContain("<circle");
		expect(FILE_SEARCH_ICON_SVG).toContain("<path");
	});
});

describe("sort field icons", () => {
	it("has one icon per sort field, with unique ids", () => {
		const fields = SORT_ROWS.map((r) => r.id);
		const ids = fields.map((f) => SORT_ICON_IDS[f]);
		for (const id of ids) expect(id).toMatch(/^[a-z-]+$/);
		expect(new Set(ids).size).toBe(fields.length);
	});

	it("registers every menu icon once, with a drawn svg", () => {
		const ids = MENU_ICONS.map((i) => i.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const id of Object.values(SORT_ICON_IDS)) expect(ids).toContain(id);
		for (const icon of MENU_ICONS) {
			expect(icon.svg).toContain('stroke-width="1.75"');
			expect(icon.svg).toContain("<");
		}
	});
});

describe("columns row", () => {
	it("offers 2, 3, 4 and 5 columns", () => {
		expect(columnChoices()).toEqual([2, 3, 4, 5]);
	});

	it("matches the setting limits and includes the default", () => {
		const choices = columnChoices();
		expect(choices[0]).toBe(GRID_COLUMNS_MIN);
		expect(choices[choices.length - 1]).toBe(GRID_COLUMNS_MAX);
		expect(choices).toContain(DEFAULT_GRID_COLUMNS);
	});
});
