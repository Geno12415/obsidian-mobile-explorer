// Pure rules for the sort and view popup (the sort button in the header).
// No Obsidian imports here, so these run under plain vitest.
//
// The popup packs the eight sort orders into four rows, one per criterion,
// with the two directions side by side (#16, 1.0.78). Every order keeps its
// old full title, which is used as the button's accessible name.

import type { SortOrder } from "./pins";
import { GRID_COLUMNS_MAX, GRID_COLUMNS_MIN } from "./gridLayout";

export interface SortChoice {
	order: SortOrder;
	/** Short button text inside the row. */
	label: string;
	/** The full title from before the popup was packed (accessible name). */
	title: string;
}

export interface SortPair {
	id: string;
	/** Row label, shown on the left of the two buttons. */
	label: string;
	first: SortChoice;
	second: SortChoice;
}

export const SORT_PAIRS: readonly SortPair[] = [
	{
		id: "name",
		label: "File name",
		first: { order: "alphabetical", label: "A to Z", title: "File name (A to Z)" },
		second: {
			order: "alphabeticalReverse",
			label: "Z to A",
			title: "File name (Z to A)",
		},
	},
	{
		id: "modified",
		label: "Modified time",
		first: {
			order: "byModifiedTime",
			label: "New to old",
			title: "Modified time (new to old)",
		},
		second: {
			order: "byModifiedTimeReverse",
			label: "Old to new",
			title: "Modified time (old to new)",
		},
	},
	{
		id: "created",
		label: "Created time",
		first: {
			order: "byCreatedTime",
			label: "New to old",
			title: "Created time (new to old)",
		},
		second: {
			order: "byCreatedTimeReverse",
			label: "Old to new",
			title: "Created time (old to new)",
		},
	},
	{
		id: "size",
		label: "File size",
		first: {
			order: "bySize",
			label: "Largest first",
			title: "File size (largest first)",
		},
		second: {
			order: "bySizeReverse",
			label: "Smallest first",
			title: "File size (smallest first)",
		},
	},
];

export type PairSide = "first" | "second";

/** Which side of which row a sort order sits on. */
export function sortPairSide(
	order: SortOrder
): { pair: SortPair; side: PairSide } | null {
	for (const pair of SORT_PAIRS) {
		if (pair.first.order === order) return { pair, side: "first" };
		if (pair.second.order === order) return { pair, side: "second" };
	}
	return null;
}

/** The active side of a row for the current sort order, or null if the order is not in this row. */
export function activeSortSide(current: SortOrder, pair: SortPair): PairSide | null {
	if (pair.first.order === current) return "first";
	if (pair.second.order === current) return "second";
	return null;
}

/** Every sort order the popup offers, in row order (first, then second). */
export function allSortOrders(): SortOrder[] {
	const out: SortOrder[] = [];
	for (const pair of SORT_PAIRS) out.push(pair.first.order, pair.second.order);
	return out;
}

/** Column counts for the Columns row: 2 to 5 (same limits as the setting). */
export function columnChoices(): number[] {
	const out: number[] = [];
	for (let n = GRID_COLUMNS_MIN; n <= GRID_COLUMNS_MAX; n++) out.push(n);
	return out;
}
