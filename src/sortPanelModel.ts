// Pure rules for the sort and view menu (the sort button in the header).
// No Obsidian imports here, so these run under plain vitest.
//
// The menu lists the sort fields, each with its two directions. The active
// field shows a check and its direction. Tapping the active field flips the
// direction; tapping another field picks it with its default direction (the
// first of its pair). The eight stored sort orders of 1.0.90 are unchanged;
// "Type" adds two more and "Manual" one (1.0.92).

import type { SortOrder } from "./pins";
import type { ViewMode } from "./viewMode";
import { GRID_COLUMNS_MAX, GRID_COLUMNS_MIN } from "./gridLayout";

export type SortField = "name" | "modified" | "created" | "size" | "type" | "manual";

/** Which direction of a field is on: the first of the pair, or the second. */
export type SortSide = "first" | "second";

export interface SortChoice {
	order: SortOrder;
	/** Short English text shown on the active row, e.g. "A → Z" or "Newest first". */
	text: string;
	/** Accessible name of the direction, e.g. "Name: A → Z". */
	title: string;
}

export interface SortRow {
	id: SortField;
	/** Row label, one line in the menu. */
	label: string;
	first: SortChoice;
	/** Absent for a field with one direction only (Manual, 1.0.92). */
	second?: SortChoice;
}

export const SORT_ROWS: readonly SortRow[] = [
	{
		id: "name",
		label: "Name",
		first: { order: "alphabetical", text: "A → Z", title: "Name: A → Z" },
		second: { order: "alphabeticalReverse", text: "Z → A", title: "Name: Z → A" },
	},
	{
		id: "modified",
		label: "Modified time",
		first: {
			order: "byModifiedTime",
			text: "Newest first",
			title: "Modified time: newest first",
		},
		second: {
			order: "byModifiedTimeReverse",
			text: "Oldest first",
			title: "Modified time: oldest first",
		},
	},
	{
		id: "created",
		label: "Created time",
		first: {
			order: "byCreatedTime",
			text: "Newest first",
			title: "Created time: newest first",
		},
		second: {
			order: "byCreatedTimeReverse",
			text: "Oldest first",
			title: "Created time: oldest first",
		},
	},
	{
		id: "size",
		label: "File size",
		first: { order: "bySize", text: "Largest first", title: "File size: largest first" },
		second: {
			order: "bySizeReverse",
			text: "Smallest first",
			title: "File size: smallest first",
		},
	},
	{
		id: "type",
		label: "Type",
		first: { order: "byType", text: "A → Z", title: "Type: A → Z" },
		second: { order: "byTypeReverse", text: "Z → A", title: "Type: Z → A" },
	},
	{
		id: "manual",
		label: "Manual",
		first: { order: "manual", text: "Custom", title: "Manual order" },
	},
];

/** Which field and direction a sort order is. */
export function sortRowSide(order: SortOrder): { row: SortRow; side: SortSide } | null {
	for (const row of SORT_ROWS) {
		if (row.first.order === order) return { row, side: "first" };
		if (row.second?.order === order) return { row, side: "second" };
	}
	return null;
}

/** The active direction of a field for the current sort order, or null if the order is not in this field. */
export function activeSortSide(current: SortOrder, row: SortRow): SortSide | null {
	if (row.first.order === current) return "first";
	if (row.second?.order === current) return "second";
	return null;
}

/**
 * The sort order to store after a tap on a field. On the active field the
 * direction flips; on any other field the default (first) direction is used.
 */
export function nextSortOrder(current: SortOrder, field: SortField): SortOrder {
	const row = SORT_ROWS.find((r) => r.id === field);
	if (!row) return current;
	// A field with one direction stays on it: tapping it again changes nothing.
	if (!row.second) return row.first.order;
	return activeSortSide(current, row) === "first" ? row.second.order : row.first.order;
}

/** Every sort order the menu can store, in row order (first, then second). */
export function allSortOrders(): SortOrder[] {
	const out: SortOrder[] = [];
	for (const row of SORT_ROWS) {
		out.push(row.first.order);
		if (row.second) out.push(row.second.order);
	}
	return out;
}

/** Column counts for the Columns row: 2 to 5 (same limits as the setting). */
export function columnChoices(): number[] {
	const out: number[] = [];
	for (let n = GRID_COLUMNS_MIN; n <= GRID_COLUMNS_MAX; n++) out.push(n);
	return out;
}

/** The Columns row is shown only while "List + image grid" is the view (1.0.90). */
export function columnsRowVisible(mode: ViewMode): boolean {
	return mode === "grid" || mode === "tiles";
}

/** Id of the icon for the "List + image grid" view: list rows with small square thumbnails. */
export const LIST_THUMBS_ICON_ID = "mobile-explorer-list-thumbs";

/** SVG for that icon, on the 100x100 viewBox addIcon expects. */
export const LIST_THUMBS_ICON_SVG =
	'<g fill="currentColor">' +
	'<rect x="8" y="14" width="24" height="22" rx="3"/><rect x="42" y="21" width="50" height="8" rx="4"/>' +
	'<rect x="8" y="39" width="24" height="22" rx="3"/><rect x="42" y="46" width="50" height="8" rx="4"/>' +
	'<rect x="8" y="64" width="24" height="22" rx="3"/><rect x="42" y="71" width="50" height="8" rx="4"/>' +
	"</g>";
