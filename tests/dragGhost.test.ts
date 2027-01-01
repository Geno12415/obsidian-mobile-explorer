import { describe, expect, it } from "vitest";
import {
	GHOST_BADGE_MAX,
	GHOST_STACK_BOX_PX,
	GHOST_STACK_MARGIN_PX,
	GHOST_STACK_MAX,
	GHOST_STACK_POSES,
	GHOST_TILE_PX,
	GHOST_ROW_MAX_PX,
	GHOST_ROW_MAX_VW,
	GHOST_ROW_PAD_PX,
	ghostBadgeText,
	ghostFitWidthPx,
	ghostPlan,
	ghostRowCapPx,
	ghostRowWidthPx,
	ghostTileShowsPicture,
	ghostTopPx,
	gridGhostPlacement,
	tileInsertAfter,
	touchDragHoldsScroll,
} from "../src/dragGhost";

describe("grid drag ghost sizes", () => {
	it("keeps a tile at 70 px and the stack box one tile plus both margins", () => {
		expect(GHOST_TILE_PX).toBe(70);
		expect(GHOST_STACK_BOX_PX).toBe(GHOST_TILE_PX + 2 * GHOST_STACK_MARGIN_PX);
	});

	it("has a pose for every tile the stack can show", () => {
		expect(GHOST_STACK_POSES).toHaveLength(GHOST_STACK_MAX);
		expect(GHOST_STACK_MAX).toBe(3);
	});
});

describe("ghostBadgeText", () => {
	it("has no badge for one item or none", () => {
		expect(ghostBadgeText(0)).toBe("");
		expect(ghostBadgeText(1)).toBe("");
	});

	it("shows the count from two up to the cap", () => {
		expect(ghostBadgeText(2)).toBe("2");
		expect(ghostBadgeText(GHOST_BADGE_MAX)).toBe("99");
	});

	it("reads 99+ above the cap", () => {
		expect(ghostBadgeText(GHOST_BADGE_MAX + 1)).toBe("99+");
		expect(ghostBadgeText(1200)).toBe("99+");
	});

	it("treats a bad count as no badge", () => {
		expect(ghostBadgeText(Number.NaN)).toBe("");
		expect(ghostBadgeText(Number.POSITIVE_INFINITY)).toBe("");
	});
});

describe("ghostPlan", () => {
	it("gives one square tile and no badge for one item", () => {
		const plan = ghostPlan(["a.png"]);
		expect(plan.count).toBe(1);
		expect(plan.badge).toBe("");
		expect(plan.boxPx).toBe(GHOST_TILE_PX);
		expect(plan.insetPx).toBe(0);
		expect(plan.tiles.map((t) => t.path)).toEqual(["a.png"]);
		expect(plan.tiles[0].pose).toEqual({ dxPx: 0, dyPx: 0, deg: 0 });
	});

	it("gives an empty plan for no items", () => {
		const plan = ghostPlan([]);
		expect(plan.count).toBe(0);
		expect(plan.tiles).toEqual([]);
		expect(plan.badge).toBe("");
	});

	it("stacks the first three paths in drag order with a count badge", () => {
		const plan = ghostPlan(["a", "b", "c", "d", "e"]);
		expect(plan.count).toBe(5);
		expect(plan.badge).toBe("5");
		expect(plan.boxPx).toBe(GHOST_STACK_BOX_PX);
		expect(plan.insetPx).toBe(GHOST_STACK_MARGIN_PX);
		expect(plan.tiles.map((t) => t.path)).toEqual(["a", "b", "c"]);
	});

	it("puts the first item on top of the stack", () => {
		const plan = ghostPlan(["a", "b", "c"]);
		const depths = plan.tiles.map((t) => t.depth);
		expect(depths).toEqual([3, 2, 1]);
		expect(plan.tiles[0].pose).toEqual(GHOST_STACK_POSES[0]);
	});

	it("shows two items as a two-tile stack", () => {
		const plan = ghostPlan(["x", "y"]);
		expect(plan.tiles.map((t) => t.path)).toEqual(["x", "y"]);
		expect(plan.badge).toBe("2");
	});

	it("keeps the badge count for a selection larger than the stack", () => {
		const paths = Array.from({ length: 120 }, (_, i) => `f${i}`);
		const plan = ghostPlan(paths);
		expect(plan.tiles).toHaveLength(GHOST_STACK_MAX);
		expect(plan.badge).toBe("99+");
	});

	it("does not mutate the caller's poses", () => {
		const plan = ghostPlan(["a", "b"]);
		plan.tiles[0].pose.deg = 45;
		expect(GHOST_STACK_POSES[0].deg).toBe(0);
	});
});

describe("ghostTileShowsPicture", () => {
	it("uses a cached picture", () => {
		expect(ghostTileShowsPicture("data:image/jpeg;base64,AA==")).toBe(true);
	});

	it("falls back to the icon when not cached or failed", () => {
		expect(ghostTileShowsPicture(null)).toBe(false);
		expect(ghostTileShowsPicture(undefined)).toBe(false);
		expect(ghostTileShowsPicture("")).toBe(false);
	});
});

describe("row drag ghost width (1.0.83, #16)", () => {
	const vw = 360;
	const cap = vw * GHOST_ROW_MAX_VW;

	it("keeps a short title at its natural width", () => {
		expect(ghostRowWidthPx(120, vw)).toBe(120);
	});

	it("caps a long full title at 70% of the view, so it wraps inside", () => {
		expect(ghostRowWidthPx(900, vw)).toBe(cap);
		expect(ghostRowWidthPx(cap + 1, vw)).toBe(cap);
	});

	it("uses the cap when the natural width is not known", () => {
		expect(ghostRowWidthPx(0, vw)).toBe(cap);
		expect(ghostRowWidthPx(Number.NaN, vw)).toBe(cap);
	});

	it("never goes below one pixel", () => {
		expect(ghostRowWidthPx(0, 0)).toBe(1);
	});
});


describe("row ghost cap and fit (1.0.88, #16)", () => {
	it("caps at 70% of the view on a small phone and at 280px on a wider view", () => {
		expect(ghostRowCapPx(360)).toBe(360 * GHOST_ROW_MAX_VW);
		expect(ghostRowCapPx(412)).toBe(GHOST_ROW_MAX_PX);
		expect(ghostRowCapPx(600)).toBe(GHOST_ROW_MAX_PX);
	});

	it("never goes below one pixel for a missing view", () => {
		expect(ghostRowCapPx(0)).toBe(1);
		expect(ghostRowCapPx(Number.NaN)).toBe(1);
	});

	it("fits the box to the widest line plus the side padding, rounded up", () => {
		expect(ghostFitWidthPx(100.2, 360)).toBe(Math.ceil(100.2) + 2 * GHOST_ROW_PAD_PX);
		expect(ghostFitWidthPx(100, 360)).toBe(100 + 2 * GHOST_ROW_PAD_PX);
	});

	it("a wrapped title with short lines gets a box that ends at its text, not the cap", () => {
		const cap = ghostRowCapPx(360);
		const fitted = ghostFitWidthPx(150, 360);
		expect(fitted).toBeLessThan(cap);
		expect(fitted).toBe(150 + 2 * GHOST_ROW_PAD_PX);
	});

	it("a widest line at or beyond the cap keeps the cap", () => {
		const cap = ghostRowCapPx(360);
		expect(ghostFitWidthPx(cap, 360)).toBe(cap);
		expect(ghostFitWidthPx(cap * 3, 360)).toBe(cap);
	});

	it("a missing widest line uses the cap", () => {
		expect(ghostFitWidthPx(0, 360)).toBe(ghostRowCapPx(360));
		expect(ghostFitWidthPx(Number.NaN, 360)).toBe(ghostRowCapPx(360));
	});
});

describe("row ghost top (1.0.88, #16; no flip in 1.0.90)", () => {
	const h = 40;
	const headerBottom = 56;
	const vh = 640;

	it("sits above the finger when there is room under the header", () => {
		expect(ghostTopPx(300, h, headerBottom, vh)).toBe(300 - h - 16);
	});

	it("stops at the header's bottom edge instead of flipping below the finger", () => {
		// Finger just under the header: above would reach up into the bar, so
		// the ghost stays at the row's bottom edge plus the margin.
		expect(ghostTopPx(70, h, headerBottom, vh)).toBe(headerBottom + 8);
		expect(ghostTopPx(10, h, headerBottom, vh)).toBe(headerBottom + 8);
	});

	it("never goes above the top margin or below the bottom margin", () => {
		expect(ghostTopPx(0, h, 0, vh)).toBeGreaterThanOrEqual(8);
		expect(ghostTopPx(vh + 50, h, headerBottom, vh)).toBe(vh - h - 8);
	});
});

describe("row ghost follows the finger at one offset (1.0.90)", () => {
	// Phone numbers from the 1.0.88 screenshot, CSS px: the buttons row ends
	// at 90, the subtitle line under it ends near 137, a 45 px ghost, and the
	// first folder row is under a finger at about 189.
	const buttonsBottom = 90;
	const ghostH = 45;
	const viewH = 640;

	it("keeps the fixed 16 px gap above a finger on the first list rows", () => {
		expect(ghostTopPx(189, ghostH, buttonsBottom, viewH)).toBe(189 - ghostH - 16);
	});

	it("keeps the same gap for every finger that does not reach the buttons row", () => {
		for (const y of [170, 200, 250, 400, 600]) {
			expect(ghostTopPx(y, ghostH, buttonsBottom, viewH)).toBe(y - ghostH - 16);
		}
	});

	it("moves in step with the finger across the buttons row: no jump", () => {
		// One finger pixel never moves the ghost by more than one pixel, so
		// there is no flip from above to below the finger.
		for (let y = 60; y < 300; y += 1) {
			const a = ghostTopPx(y, ghostH, buttonsBottom, viewH);
			const b = ghostTopPx(y + 1, ghostH, buttonsBottom, viewH);
			expect(Math.abs(b - a)).toBeLessThanOrEqual(1);
		}
		// Where the gap would run into the buttons row, the ghost rests on
		// the row's bottom margin instead.
		expect(ghostTopPx(158, ghostH, buttonsBottom, viewH)).toBe(buttonsBottom + 8);
		expect(ghostTopPx(160, ghostH, buttonsBottom, viewH)).toBe(160 - ghostH - 16);
	});

	it("keeps the gap with the buttons row bottom (the subtitle is not passed in)", () => {
		// The 1.0.88 bug passed the whole header bottom (137) here and pushed
		// the ghost down. With the buttons row bottom (90) the same finger
		// keeps the ghost above it.
		expect(ghostTopPx(189, ghostH, buttonsBottom, viewH)).toBe(128);
	});
});

describe("list scroll lock during a row drag (1.0.89)", () => {
	it("blocks the list from scrolling while the hold and the drag run", () => {
		expect(touchDragHoldsScroll("pressed")).toBe(true);
		expect(touchDragHoldsScroll("dragging")).toBe(true);
	});

	it("lets the list scroll before the hold completes and when idle", () => {
		expect(touchDragHoldsScroll("idle")).toBe(false);
		expect(touchDragHoldsScroll("pending")).toBe(false);
	});
});

describe("row ghost width from one line (1.0.89)", () => {
	it("a short title keeps its full one-line width plus the padding", () => {
		expect(ghostFitWidthPx(60, 360)).toBe(60 + 2 * GHOST_ROW_PAD_PX);
	});

	it("a title longer than the cap is capped, then wraps inside", () => {
		expect(ghostFitWidthPx(500, 360)).toBe(ghostRowCapPx(360));
	});
});

describe("grid ghost follows the finger (#48)", () => {
	it("centres the ghost on the finger", () => {
		const p = gridGhostPlacement(200, 400, 70, 90, 360, 700);
		expect(p.left).toBe(200 - 35);
		expect(p.top).toBe(400 - 45);
	});

	it("moves by exactly the finger's movement", () => {
		const a = gridGhostPlacement(200, 400, 70, 90, 360, 700);
		const b = gridGhostPlacement(230, 420, 70, 90, 360, 700);
		expect(b.left - a.left).toBe(30);
		expect(b.top - a.top).toBe(20);
	});

	it("stays inside the viewport at the left, top, right and bottom", () => {
		const topLeft = gridGhostPlacement(0, 0, 70, 90, 360, 700);
		expect(topLeft).toEqual({ left: 8, top: 8 });
		const bottomRight = gridGhostPlacement(360, 700, 70, 90, 360, 700);
		expect(bottomRight.left).toBe(360 - 70 - 8);
		expect(bottomRight.top).toBe(700 - 90 - 8);
	});
});

describe("grid tile drop side (#48)", () => {
	it("left-to-right: the right half means after", () => {
		expect(tileInsertAfter(109, 100, false)).toBe(true);
		expect(tileInsertAfter(100, 100, false)).toBe(true);
		expect(tileInsertAfter(99, 100, false)).toBe(false);
	});

	it("right-to-left: the left half means after", () => {
		expect(tileInsertAfter(91, 100, true)).toBe(true);
		expect(tileInsertAfter(101, 100, true)).toBe(false);
	});
});
