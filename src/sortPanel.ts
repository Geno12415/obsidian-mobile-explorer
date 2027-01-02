// The sort and view menu opened from the header's sort button (#16, 1.0.90).
//
// Our own menu, not Obsidian's Menu class: it is a body-level fixed box placed
// from the button's rectangle, the same approach as the drag ghost (no popover
// API). It is one solid surface (Obsidian's secondary background, soft shadow,
// rounded corners), 280px wide, and uses theme variables only, so it follows
// light and dark themes. Rows are not boxed: every row shares the same inset
// from the edges, and thin dividers only separate sections. Layout uses logical
// properties, so it mirrors for RTL.
//
// Sections: "Sort by" (four fields, each with its direction), "View" (list or
// list with image grid, plus the Columns row only in the grid view), and two
// check rows (pinned notes, auto-reveal).
//
// Dismiss: a tap outside the menu and outside the button, Escape, or a window
// resize closes it. Tapping the button again closes it too. Choosing any item
// applies it and closes the menu.

import { setIcon } from "obsidian";
import type { SortOrder } from "./pins";
import type { ViewMode } from "./viewMode";
import {
	FILE_SEARCH_ICON_ID,
	GRID_ICON_ID,
	LIST_ICON_ID,
	LIST_THUMBS_ICON_ID,
	PIN_ICON_ID,
	SORT_ICON_IDS,
	SORT_ROWS,
	activeSortSide,
	columnChoices,
	columnsRowVisible,
	nextSortOrder,
	type SortRow,
} from "./sortPanelModel";

export interface SortPanelState {
	sortOrder: SortOrder;
	viewMode: ViewMode;
	columns: number;
	pinnedAboveFolders: boolean;
	autoReveal: boolean;
}

export interface SortPanelActions {
	setSortOrder(order: SortOrder): void;
	setViewMode(mode: ViewMode): void;
	setGridColumns(n: number): void;
	setPinnedAboveFolders(on: boolean): void;
	setAutoReveal(on: boolean): void;
}

/** Gap between the button and the menu, and the margin to the screen edge (px). */
const GAP_PX = 6;
const EDGE_PX = 8;

export class SortPanel {
	private el: HTMLElement | null = null;
	private anchor: HTMLElement | null = null;
	private doc: Document | null = null;

	isOpen(): boolean {
		return this.el !== null;
	}

	/** Open under `anchor`, or close if it is already open for that anchor. */
	toggle(anchor: HTMLElement, state: SortPanelState, actions: SortPanelActions): void {
		const wasOpenHere = this.el !== null && this.anchor === anchor;
		this.close();
		if (!wasOpenHere) this.open(anchor, state, actions);
	}

	close(): void {
		const el = this.el;
		const doc = this.doc;
		this.el = null;
		this.anchor = null;
		this.doc = null;
		if (!el) return;
		el.remove();
		doc?.removeEventListener("pointerdown", this.onOutside, true);
		doc?.removeEventListener("keydown", this.onKey, true);
		doc?.defaultView?.removeEventListener("resize", this.onResize);
	}

	private open(anchor: HTMLElement, state: SortPanelState, actions: SortPanelActions) {
		const doc = anchor.ownerDocument;
		const el = doc.body.createDiv({ cls: "mobile-explorer-sort-panel" });
		el.setAttribute("role", "dialog");
		el.setAttribute("aria-label", "Sort and view");
		this.el = el;
		this.anchor = anchor;
		this.doc = doc;

		// Each item closes the menu first, then applies the change.
		const pick = (apply: () => void) => () => {
			this.close();
			apply();
		};

		this.heading(el, "Sort by");
		for (const row of SORT_ROWS) {
			this.sortRow(el, row, state.sortOrder, pick(() => actions.setSortOrder(nextSortOrder(state.sortOrder, row.id))));
		}

		el.createDiv({ cls: "mobile-explorer-sort-sep" });

		this.heading(el, "View");
		this.viewRow(el, state.viewMode, (mode) => pick(() => actions.setViewMode(mode))());
		if (columnsRowVisible(state.viewMode)) {
			this.columnsRow(el, state.columns, (n) => pick(() => actions.setGridColumns(n))());
		}

		el.createDiv({ cls: "mobile-explorer-sort-sep" });

		this.checkRow(
			el,
			"Pinned notes above folders",
			PIN_ICON_ID,
			state.pinnedAboveFolders,
			pick(() => actions.setPinnedAboveFolders(!state.pinnedAboveFolders))
		);
		this.checkRow(
			el,
			"Auto-reveal active file",
			FILE_SEARCH_ICON_ID,
			state.autoReveal,
			pick(() => actions.setAutoReveal(!state.autoReveal))
		);

		this.place(anchor, el);
		doc.addEventListener("pointerdown", this.onOutside, true);
		doc.addEventListener("keydown", this.onKey, true);
		doc.defaultView?.addEventListener("resize", this.onResize);
	}

	/** Small muted section title. */
	private heading(parent: HTMLElement, text: string) {
		parent.createDiv({ cls: "mobile-explorer-sort-heading", text });
	}

	/**
	 * One sort field. A fixed icon column sits at the start (1.0.97, #65). The
	 * active field shows its direction at the end ("A → Z", "Newest first"), and
	 * a check at the very end. Tapping the active field flips the direction;
	 * tapping another selects it with its default direction.
	 */
	private sortRow(parent: HTMLElement, row: SortRow, current: SortOrder, onPick: () => void) {
		const side = activeSortSide(current, row);
		const item = parent.createEl("button", {
			cls: side === null ? "mobile-explorer-sort-item" : "mobile-explorer-sort-item is-active",
			attr: { type: "button" },
		});
		item.setAttribute("aria-label", side === null ? row.label : (side === "second" && row.second ? row.second : row.first).title);
		item.setAttribute("aria-checked", String(side !== null));
		item.setAttribute("role", "menuitemradio");

		setIcon(item.createSpan({ cls: "mobile-explorer-sort-icon" }), SORT_ICON_IDS[row.id]);
		item.createSpan({ cls: "mobile-explorer-sort-item-text", text: row.label });

		if (side !== null) {
			const choice = side === "second" && row.second ? row.second : row.first;
			const meaning = item.createSpan({ cls: "mobile-explorer-sort-meaning" });
			// A one-direction field (Manual) shows its text without an arrow.
			if (row.second) {
				setIcon(meaning.createSpan({ cls: "mobile-explorer-sort-meaning-icon" }), side === "first" ? "arrow-down" : "arrow-up");
			}
			meaning.createSpan({ cls: "mobile-explorer-sort-meaning-text", text: choice.text });
		}
		const check = item.createSpan({ cls: "mobile-explorer-sort-check is-end" });
		if (side !== null) setIcon(check, "check");
		item.addEventListener("click", onPick);
	}

	/** The two view buttons: a plain list, and the list with image thumbnails. */
	private viewRow(parent: HTMLElement, active: ViewMode, onPick: (mode: ViewMode) => void) {
		const row = parent.createDiv({ cls: "mobile-explorer-sort-views" });
		const choices: { value: ViewMode; label: string; icon: string }[] = [
			{ value: "list", label: "List", icon: LIST_ICON_ID },
			{ value: "grid", label: "List + image grid", icon: LIST_THUMBS_ICON_ID },
			{ value: "tiles", label: "Grid", icon: GRID_ICON_ID },
		];
		for (const choice of choices) {
			const on = choice.value === active;
			const btn = row.createEl("button", {
				cls: on ? "mobile-explorer-sort-view is-active" : "mobile-explorer-sort-view",
				attr: { type: "button" },
			});
			btn.setAttribute("aria-label", choice.label);
			btn.setAttribute("aria-pressed", String(on));
			setIcon(btn.createSpan({ cls: "mobile-explorer-sort-view-icon" }), choice.icon);
			btn.createSpan({ cls: "mobile-explorer-sort-view-text", text: choice.label });
			btn.addEventListener("click", () => onPick(choice.value));
		}
	}

	/** Compact segmented row of column counts, shown only in the grid view. */
	private columnsRow(parent: HTMLElement, active: number, onPick: (n: number) => void) {
		const row = parent.createDiv({ cls: "mobile-explorer-sort-columns" });
		row.createDiv({ cls: "mobile-explorer-sort-columns-label", text: "Columns" });
		const seg = row.createDiv({ cls: "mobile-explorer-sort-seg" });
		seg.setAttribute("role", "group");
		seg.setAttribute("aria-label", "Columns");
		for (const n of columnChoices()) {
			const on = n === active;
			const btn = seg.createEl("button", {
				cls: on ? "mobile-explorer-sort-seg-btn is-active" : "mobile-explorer-sort-seg-btn",
				text: String(n),
				attr: { type: "button" },
			});
			btn.setAttribute("aria-label", `${n} columns`);
			btn.setAttribute("aria-pressed", String(on));
			btn.addEventListener("click", () => onPick(n));
		}
	}

	/**
	 * A full-width toggle row. A fixed icon column sits at the start, and the
	 * check for the on-state sits at the end (right edge), so the row reads
	 * icon, text, check.
	 */
	private checkRow(parent: HTMLElement, title: string, iconId: string, on: boolean, onClick: () => void) {
		const item = parent.createEl("button", {
			cls: "mobile-explorer-sort-item is-toggle",
			attr: { type: "button", role: "menuitemcheckbox" },
		});
		item.setAttribute("aria-checked", String(on));
		item.setAttribute("aria-label", title);
		const icon = item.createSpan({ cls: "mobile-explorer-sort-icon" });
		setIcon(icon, iconId);
		item.createSpan({ cls: "mobile-explorer-sort-item-text", text: title });
		const check = item.createSpan({ cls: "mobile-explorer-sort-check is-end" });
		if (on) setIcon(check, "check");
		item.addEventListener("click", onClick);
	}

	/** Right edge lined up with the button, kept on screen, and as tall as the screen allows. */
	private place(anchor: HTMLElement, el: HTMLElement) {
		const win = el.ownerDocument.defaultView ?? activeWindow;
		const r = anchor.getBoundingClientRect();
		const width = Math.min(el.offsetWidth, win.innerWidth - EDGE_PX * 2);
		const left = Math.max(
			EDGE_PX,
			Math.min(r.right - width, win.innerWidth - width - EDGE_PX)
		);
		const top = r.bottom + GAP_PX;
		const maxHeight = Math.max(160, win.innerHeight - top - EDGE_PX);
		// setCssStyles takes camelCase style names (maxHeight), unlike setCssProps.
		el.setCssStyles({
			left: `${left}px`,
			top: `${top}px`,
			maxHeight: `${maxHeight}px`,
		});
	}

	private readonly onOutside = (e: PointerEvent) => {
		const target = e.target as Node | null;
		if (this.el?.contains(target)) return;
		if (this.anchor?.contains(target)) return;
		this.close();
	};

	private readonly onKey = (e: KeyboardEvent) => {
		if (e.key !== "Escape") return;
		e.preventDefault();
		const anchor = this.anchor;
		this.close();
		anchor?.focus();
	};

	private readonly onResize = () => this.close();
}
