import { describe, expect, it } from "vitest";
import {
	SORT_PAIRS,
	activeSortSide,
	allSortOrders,
	columnChoices,
	sortPairSide,
} from "../src/sortPanelModel";
import { DEFAULT_GRID_COLUMNS, GRID_COLUMNS_MAX, GRID_COLUMNS_MIN } from "../src/gridLayout";
import type { SortOrder } from "../src/pins";

const EIGHT_ORDERS: SortOrder[] = [
	"alphabetical",
	"alphabeticalReverse",
	"byModifiedTime",
	"byModifiedTimeReverse",
	"byCreatedTime",
	"byCreatedTimeReverse",
	"bySize",
	"bySizeReverse",
];

// The eight full titles the Menu used before the popup packed them (1.0.77).
const OLD_TITLES: Record<string, string> = {
	alphabetical: "File name (A to Z)",
	alphabeticalReverse: "File name (Z to A)",
	byModifiedTime: "Modified time (new to old)",
	byModifiedTimeReverse: "Modified time (old to new)",
	byCreatedTime: "Created time (new to old)",
	byCreatedTimeReverse: "Created time (old to new)",
	bySize: "File size (largest first)",
	bySizeReverse: "File size (smallest first)",
};

describe("sort popup rows", () => {
	it("has four rows, one per criterion", () => {
		expect(SORT_PAIRS).toHaveLength(4);
	});

	it("offers each of the eight sort orders exactly once", () => {
		const offered = allSortOrders();
		expect(offered).toHaveLength(8);
		expect([...offered].sort()).toEqual([...EIGHT_ORDERS].sort());
	});

	it("keeps the old full title for every order", () => {
		const titles: Record<string, string> = {};
		for (const pair of SORT_PAIRS) {
			titles[pair.first.order] = pair.first.title;
			titles[pair.second.order] = pair.second.title;
		}
		expect(titles).toEqual(OLD_TITLES);
	});

	it("puts the two directions of one criterion in the same row", () => {
		for (const order of EIGHT_ORDERS) {
			const found = sortPairSide(order);
			expect(found).not.toBeNull();
		}
		expect(sortPairSide("alphabetical")?.pair.id).toBe("name");
		expect(sortPairSide("alphabeticalReverse")?.pair.id).toBe("name");
		expect(sortPairSide("bySizeReverse")?.pair.id).toBe("size");
	});

	it("marks the active side of the matching row only", () => {
		for (const order of EIGHT_ORDERS) {
			let activeCount = 0;
			for (const pair of SORT_PAIRS) {
				const side = activeSortSide(order, pair);
				if (side !== null) {
					activeCount++;
					expect(pair.id).toBe(sortPairSide(order)?.pair.id);
					expect(side).toBe(sortPairSide(order)?.side);
				}
			}
			expect(activeCount).toBe(1);
		}
	});

	it("gives no active side for a row that does not hold the order", () => {
		const nameRow = SORT_PAIRS[0];
		expect(activeSortSide("bySize", nameRow)).toBeNull();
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
