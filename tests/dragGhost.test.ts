import { describe, expect, it } from "vitest";
import {
	GHOST_BADGE_MAX,
	GHOST_STACK_BOX_PX,
	GHOST_STACK_MARGIN_PX,
	GHOST_STACK_MAX,
	GHOST_STACK_POSES,
	GHOST_TILE_PX,
	GHOST_ROW_MAX_VW,
	ghostBadgeText,
	ghostPlan,
	ghostRowWidthPx,
	ghostTileShowsPicture,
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

