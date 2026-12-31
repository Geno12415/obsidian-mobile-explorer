// The sort and view popup opened from the header's sort button (#16).
//
// Why not the Obsidian Menu: Menu only adds single rows (addItem), so it
// cannot put the two directions of a sort, or the four column counts, side
// by side. This popup is a body-level fixed box placed from the button's
// rectangle, the same approach as the drag ghost (no popover API).
//
// Dismiss: a tap outside the popup and outside the button, Escape, or a window
// resize closes it. Tapping the button again closes it too. Choosing any item
// applies it and closes the popup, as the old Menu did.

import { setIcon } from "obsidian";
import type { SortOrder } from "./pins";
import type { ViewMode } from "./viewMode";
import {
	SORT_PAIRS,
	activeSortSide,
	columnChoices,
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

/** Gap between the button and the popup, and the margin to the screen edge (px). */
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

		// Each item closes the popup first, then applies the change.
		const pick = (apply: () => void) => () => {
			this.close();
			apply();
		};

		// One row per criterion: the two directions side by side.
		for (const pair of SORT_PAIRS) {
			const row = el.createDiv({ cls: "mobile-explorer-sort-row" });
			row.createDiv({ cls: "mobile-explorer-sort-label", text: pair.label });
			const seg = row.createDiv({ cls: "mobile-explorer-sort-seg is-equal" });
			seg.setAttribute("role", "group");
			seg.setAttribute("aria-label", pair.label);
			const side = activeSortSide(state.sortOrder, pair);
			const choices = [
				{ key: "first", choice: pair.first },
				{ key: "second", choice: pair.second },
			] as const;
			for (const { key, choice } of choices) {
				const active = side === key;
				const btn = seg.createEl("button", {
					cls: active ? "mobile-explorer-sort-btn is-active" : "mobile-explorer-sort-btn",
					text: choice.label,
					attr: { type: "button" },
				});
				btn.setAttribute("aria-label", choice.title);
				btn.setAttribute("aria-pressed", String(active));
				btn.addEventListener("click", pick(() => actions.setSortOrder(choice.order)));
			}
		}

		el.createDiv({ cls: "mobile-explorer-sort-sep" });

		// View (#16, #17): one choice for every folder.
		this.segmentRow<ViewMode>(el, "View", [
			{ value: "list", label: "List", title: "List" },
			{ value: "grid", label: "List + image grid", title: "List + image grid" },
		], state.viewMode, (mode) => pick(() => actions.setViewMode(mode))());

		// Grid columns (#16): 2 to 5 per row, used by the grid only.
		this.segmentRow<number>(
			el,
			"Columns",
			columnChoices().map((n) => ({
				value: n,
				label: String(n),
				title: `${n} columns`,
			})),
			state.columns,
			(n) => pick(() => actions.setGridColumns(n))()
		);

		el.createDiv({ cls: "mobile-explorer-sort-sep" });

		this.toggleRow(
			el,
			"lucide-pin",
			"Pinned notes above folders",
			state.pinnedAboveFolders,
			pick(() => actions.setPinnedAboveFolders(!state.pinnedAboveFolders))
		);
		this.toggleRow(
			el,
			"lucide-gallery-vertical",
			"Auto-reveal active file",
			state.autoReveal,
			pick(() => actions.setAutoReveal(!state.autoReveal))
		);

		this.place(anchor, el);
		doc.addEventListener("pointerdown", this.onOutside, true);
		doc.addEventListener("keydown", this.onKey, true);
		doc.defaultView?.addEventListener("resize", this.onResize);
	}

	/** A labelled row with one button per value; the active value is highlighted. */
	private segmentRow<T extends string | number>(
		parent: HTMLElement,
		title: string,
		choices: { value: T; label: string; title: string }[],
		active: T,
		onPick: (value: T) => void
	) {
		const row = parent.createDiv({ cls: "mobile-explorer-sort-row" });
		row.createDiv({ cls: "mobile-explorer-sort-label", text: title });
		const seg = row.createDiv({ cls: "mobile-explorer-sort-seg is-equal" });
		seg.setAttribute("role", "group");
		seg.setAttribute("aria-label", title);
		for (const choice of choices) {
			const on = choice.value === active;
			const btn = seg.createEl("button", {
				cls: on ? "mobile-explorer-sort-btn is-active" : "mobile-explorer-sort-btn",
				text: choice.label,
				attr: { type: "button" },
			});
			btn.setAttribute("aria-label", choice.title);
			btn.setAttribute("aria-pressed", String(on));
			btn.addEventListener("click", () => onPick(choice.value));
		}
	}

	/** A full-width row with an icon, the label and a check when on. */
	private toggleRow(
		parent: HTMLElement,
		icon: string,
		title: string,
		on: boolean,
		onClick: () => void
	) {
		const btn = parent.createEl("button", {
			cls: "mobile-explorer-sort-toggle",
			attr: { type: "button" },
		});
		btn.setAttribute("aria-pressed", String(on));
		const iconEl = btn.createSpan({ cls: "mobile-explorer-sort-toggle-icon" });
		setIcon(iconEl, icon);
		btn.createSpan({ cls: "mobile-explorer-sort-toggle-text", text: title });
		const check = btn.createSpan({ cls: "mobile-explorer-sort-check" });
		if (on) setIcon(check, "check");
		btn.addEventListener("click", onClick);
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
