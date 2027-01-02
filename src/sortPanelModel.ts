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

/**
 * The icons of the menu (#64, and 1.0.97 for #65). They are drawn on the 24-unit
 * grid that Obsidian's own icons use, in one stroke style (1.75 units, round
 * ends), and scaled to the 100-unit viewBox that addIcon expects.
 */
const ICON_STROKE_OPEN =
	'<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">';
const ICON_STROKE_CLOSE = "</g>";

/**
 * Id of the icon for the "List + image grid" view, drawn as the owner's picture (1.0.98, #66):
 * two list rows on top (a round dot, then a long rounded line to its right), and under them
 * two equal outlined rounded squares side by side across the full width.
 */
export const LIST_THUMBS_ICON_ID = "mobile-explorer-list-thumbs";

/** SVG for that icon, on the 100x100 viewBox addIcon expects. */
export const LIST_THUMBS_ICON_SVG =
	ICON_STROKE_OPEN +
	'<circle cx="5.67" cy="5.4" r="1.02" fill="currentColor" stroke="none"/>' +
	'<circle cx="5.67" cy="9.65" r="1.02" fill="currentColor" stroke="none"/>' +
	'<path d="M9.85 5.4H18.3"/><path d="M9.85 9.65H18.3"/>' +
	'<rect x="5.6" y="14.05" width="4.8" height="4.7" rx="1"/>' +
	'<rect x="13.65" y="14.05" width="4.8" height="4.7" rx="1"/>' +
	ICON_STROKE_CLOSE;

/** Id of the "List" view icon: the old list icon (bullets and lines). */
export const LIST_ICON_ID = "mobile-explorer-list";

/** SVG for the List view icon (the same shape as Obsidian's list icon). */
export const LIST_ICON_SVG =
	ICON_STROKE_OPEN +
	'<path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>' +
	'<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/>' +
	ICON_STROKE_CLOSE;

/** Id of the "Grid" view icon: four squares in a 2x2 layout. */
export const GRID_ICON_ID = "mobile-explorer-grid";

/** SVG for the Grid view icon. */
export const GRID_ICON_SVG =
	ICON_STROKE_OPEN +
	'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>' +
	'<rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>' +
	ICON_STROKE_CLOSE;

/** Id of the pin icon in front of "Pinned notes above folders". */
export const PIN_ICON_ID = "mobile-explorer-pin";

/** SVG for the pin icon (lucide-style pin). */
export const PIN_ICON_SVG =
	ICON_STROKE_OPEN +
	'<line x1="12" x2="12" y1="17" y2="22"/>' +
	'<path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/>' +
	ICON_STROKE_CLOSE;

/** Id of the icon in front of "Auto-reveal active file": a document with a magnifier. */
export const FILE_SEARCH_ICON_ID = "mobile-explorer-file-search";

/** SVG for the file-search icon (document with a magnifying glass). */
export const FILE_SEARCH_ICON_SVG =
	ICON_STROKE_OPEN +
	'<path d="M14 2v4a2 2 0 0 0 2 2h4"/>' +
	'<path d="M4.27 21a2 2 0 0 0 1.73 1H18a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v3.13"/>' +
	'<path d="m9 18-1.5-1.5"/><circle cx="5" cy="14" r="3"/>' +
	ICON_STROKE_CLOSE;

/** Icon ids of the sort fields, shown at the start of each "Sort by" row. */
export const SORT_ICON_IDS: Record<SortField, string> = {
	name: "mobile-explorer-sort-name",
	modified: "mobile-explorer-sort-modified",
	created: "mobile-explorer-sort-created",
	size: "mobile-explorer-sort-size",
	type: "mobile-explorer-sort-type",
	manual: "mobile-explorer-sort-manual",
};

/** Every icon of the menu, for registration with addIcon. */
export const MENU_ICONS: readonly { id: string; svg: string }[] = [
	{ id: LIST_ICON_ID, svg: LIST_ICON_SVG },
	{ id: GRID_ICON_ID, svg: GRID_ICON_SVG },
	{ id: LIST_THUMBS_ICON_ID, svg: LIST_THUMBS_ICON_SVG },
	{ id: PIN_ICON_ID, svg: PIN_ICON_SVG },
	{ id: FILE_SEARCH_ICON_ID, svg: FILE_SEARCH_ICON_SVG },
	{ id: SORT_ICON_IDS.name, svg: ICON_STROKE_OPEN + '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>' + ICON_STROKE_CLOSE },
	{
		id: SORT_ICON_IDS.modified,
		svg: ICON_STROKE_OPEN +
			'<path d="M12 20h9"/><path d="M16.38 3.62a1 1 0 0 1 3 3L7.37 18.63a2 2 0 0 1-.86.51l-2.87.84a.5.5 0 0 1-.62-.62l.84-2.87a2 2 0 0 1 .51-.86z"/>' +
			ICON_STROKE_CLOSE,
	},
	{
		id: SORT_ICON_IDS.created,
		svg: ICON_STROKE_OPEN +
			'<path d="M16 19h6"/><path d="M19 16v6"/><path d="M21 12.6V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8.5"/>' +
			'<path d="M16 2v4"/><path d="M3 10h18"/><path d="M8 2v4"/>' +
			ICON_STROKE_CLOSE,
	},
	{
		id: SORT_ICON_IDS.size,
		svg: ICON_STROKE_OPEN +
			'<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/>' +
			'<path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>' +
			ICON_STROKE_CLOSE,
	},
	{
		id: SORT_ICON_IDS.type,
		svg: ICON_STROKE_OPEN +
			'<path d="M8.3 10a.7.7 0 0 1-.63-1.08L11.4 3a.7.7 0 0 1 1.2-.04L16.3 8.9a.7.7 0 0 1-.57 1.1Z"/>' +
			'<rect x="3" y="14" width="7" height="7" rx="1"/><circle cx="17.5" cy="17.5" r="3.5"/>' +
			ICON_STROKE_CLOSE,
	},
	{
		id: SORT_ICON_IDS.manual,
		svg: ICON_STROKE_OPEN +
			'<path d="M10 6h11"/><path d="M10 12h11"/><path d="M10 18h11"/>' +
			'<path d="M4 6h1v4"/><path d="M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>' +
			ICON_STROKE_CLOSE,
	},
];
