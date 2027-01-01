import { describe, expect, it } from "vitest";
import {
	EDGE_MIN_OVERLAP_PX,
	EDGE_SPRING_DELAY_MS,
	EDGE_STRIP_PX,
	EDGE_TOUCH_PX,
	HIT_SLOP_PX,
	MIN_GHOST_OVERLAP_PX,
	dragZoneAction,
	edgeStripRect,
	ghostClaim,
	ghostTouchesEdge,
	ghostZoneAt,
	inflateRect,
	overlapArea,
	pointInRect,
	rectsOverlap,
	zoneAt,
	zoneForDrag,
	type ZoneHit,
} from "../src/dragZones";

const box = (left: number, top: number, right: number, bottom: number) => ({
	left,
	top,
	right,
	bottom,
});

// A 360px wide bar: back block on the left, three buttons on the right.
const hits: ZoneHit[] = [
	{ zone: "back", rect: box(0, 0, 200, 56) },
	{ zone: "move", rect: box(246, 10, 282, 46) },
	{ zone: "pin", rect: box(284, 10, 320, 46) },
	{ zone: "trash", rect: box(322, 10, 358, 46) },
	{ zone: "edge", rect: box(0, 56, 48, 600) },
];

describe("point in rect", () => {
	it("includes the edges", () => {
		expect(pointInRect(0, 0, box(0, 0, 10, 10))).toBe(true);
		expect(pointInRect(10, 10, box(0, 0, 10, 10))).toBe(true);
		expect(pointInRect(11, 5, box(0, 0, 10, 10))).toBe(false);
	});
});

describe("inflate rect (finger slop)", () => {
	it("grows every side", () => {
		expect(inflateRect(box(10, 10, 20, 20), 6)).toEqual(box(4, 4, 26, 26));
	});
});

describe("zone at a point", () => {
	it("is the back block over the title area", () => {
		expect(zoneAt(100, 20, hits)).toBe("back");
	});
	it("is pin, move and trash over their buttons", () => {
		expect(zoneAt(300, 28, hits)).toBe("pin");
		expect(zoneAt(264, 28, hits)).toBe("move");
		expect(zoneAt(340, 28, hits)).toBe("trash");
	});
	it("is the edge strip below the header on the left", () => {
		expect(zoneAt(20, 300, hits)).toBe("edge");
	});
	it("is none in the list area away from the strip", () => {
		expect(zoneAt(150, 300, hits)).toBe("none");
	});
	it("prefers a button over the back block where they overlap", () => {
		const overlapping: ZoneHit[] = [
			{ zone: "back", rect: box(0, 0, 300, 56) },
			{ zone: "pin", rect: box(280, 0, 320, 56) },
		];
		expect(zoneAt(290, 20, overlapping)).toBe("pin");
	});
	it("prefers the back block over the edge strip where they overlap", () => {
		const overlapping: ZoneHit[] = [
			{ zone: "edge", rect: box(0, 0, 48, 600) },
			{ zone: "back", rect: box(0, 0, 200, 56) },
		];
		expect(zoneAt(10, 10, overlapping)).toBe("back");
	});
	it("finger slop: a point just outside the button still hits it once inflated", () => {
		const padded: ZoneHit[] = [
			{ zone: "pin", rect: inflateRect(box(284, 10, 320, 46), 6) },
		];
		expect(zoneAt(280, 28, padded)).toBe("pin");
		expect(zoneAt(270, 28, padded)).toBe("none");
	});
	it("is none with no zones", () => {
		expect(zoneAt(1, 1, [])).toBe("none");
	});
});

describe("edge strip", () => {
	const view = box(0, 56, 360, 640);
	it("is the view's own left edge, from the header down to the bottom", () => {
		expect(edgeStripRect(view)).toEqual(box(0, 56, EDGE_STRIP_PX, 640));
	});
	it("runs the whole height of the view when given the whole view (1.0.90)", () => {
		// The view's box starts at the top of the header, so the band covers
		// the header's left part too.
		const wholeView = box(0, 0, 360, 640);
		expect(edgeStripRect(wholeView)).toEqual(box(0, 0, EDGE_STRIP_PX, 640));
		// Any point on the left edge, top to bottom, is in the band.
		for (const y of [2, 28, 56, 300, 638]) {
			expect(zoneAt(4, y, [{ zone: "edge", rect: edgeStripRect(wholeView) }])).toBe("edge");
		}
	});
	it("goes up at once when touched: no hover delay (1.0.90)", () => {
		expect(EDGE_SPRING_DELAY_MS).toBe(0);
	});
	it("uses the view's left edge, not the screen's", () => {
		const offset = box(80, 56, 440, 640);
		expect(edgeStripRect(offset, 48, false)).toEqual(box(80, 56, 128, 640));
	});
	it("mirrors to the right edge in RTL", () => {
		expect(edgeStripRect(view, 48, true)).toEqual(box(312, 56, 360, 640));
	});
	it("width is in the 56 to 72 px range (widened in 1.0.83)", () => {
		expect(EDGE_STRIP_PX).toBeGreaterThanOrEqual(56);
		expect(EDGE_STRIP_PX).toBeLessThanOrEqual(72);
	});
	it("in RTL a point on the left edge is not the strip", () => {
		const rtlHits: ZoneHit[] = [{ zone: "edge", rect: edgeStripRect(view, 48, true) }];
		expect(zoneAt(10, 300, rtlHits)).toBe("none");
		expect(zoneAt(350, 300, rtlHits)).toBe("edge");
	});
});

describe("drop action mapping", () => {
	it("maps buttons to their actions", () => {
		expect(dragZoneAction("pin")).toBe("pin");
		expect(dragZoneAction("move")).toBe("move");
		expect(dragZoneAction("trash")).toBe("trash");
	});
	it("maps the back block and the edge strip to going up", () => {
		expect(dragZoneAction("back")).toBe("up");
		expect(dragZoneAction("edge")).toBe("up");
	});
	it("maps none to nothing", () => {
		expect(dragZoneAction("none")).toBe("none");
	});
});

describe("edge exit and header drop buttons during a drag (#16)", () => {
	it("a finger in the left edge strip below the header goes up", () => {
		const zone = zoneAt(10, 300, hits);
		expect(zone).toBe("edge");
		expect(dragZoneAction(zone)).toBe("up");
	});

	it("a finger in the list area away from the edge is not a drop zone", () => {
		expect(zoneAt(200, 300, hits)).toBe("none");
	});

	it("the header buttons keep their drop zones over the bar during a drag", () => {
		expect(zoneAt(300, 30, hits)).toBe("pin");
		expect(dragZoneAction(zoneAt(340, 30, hits))).toBe("trash");
		expect(dragZoneAction(zoneAt(260, 30, hits))).toBe("move");
	});

	it("gives the header buttons a fingertip-sized hit area", () => {
		expect(HIT_SLOP_PX).toBeGreaterThanOrEqual(12);
		expect(HIT_SLOP_PX).toBeLessThanOrEqual(18);
		const button = { left: 300, top: 10, right: 340, bottom: 50 };
		const hitsSlop: ZoneHit[] = [{ zone: "trash", rect: inflateRect(button, HIT_SLOP_PX) }];
		expect(zoneAt(300 - HIT_SLOP_PX, 30, hitsSlop)).toBe("trash");
		expect(zoneAt(300 - HIT_SLOP_PX - 1, 30, hitsSlop)).toBe("none");
	});
});

describe("rect overlap (1.0.83, #16)", () => {
	const zone = box(100, 100, 200, 200);
	it("counts any shared area, even a 1px sliver", () => {
		expect(rectsOverlap(box(199, 150, 260, 160), zone)).toBe(true);
		expect(rectsOverlap(box(50, 50, 101, 101), zone)).toBe(true);
	});
	it("counts a rectangle that contains the zone", () => {
		expect(rectsOverlap(box(0, 0, 400, 400), zone)).toBe(true);
	});
	it("does not count edges that only touch", () => {
		expect(rectsOverlap(box(200, 100, 260, 200), zone)).toBe(false);
		expect(rectsOverlap(box(50, 200, 100, 260), zone)).toBe(false);
	});
	it("does not count a rectangle clear of the zone", () => {
		expect(rectsOverlap(box(210, 100, 260, 200), zone)).toBe(false);
	});
	it("an empty ghost overlaps nothing", () => {
		expect(rectsOverlap(box(150, 150, 150, 150), zone)).toBe(false);
	});
});

const farFinger = { x: 330, y: 600 };

describe("zone for a drag: finger or ghost (1.0.83, #16; 1.0.87 rules)", () => {
	// Ghost is a 220 x 60 note row; finger is far away from the zones.
	const ghostOver = (left: number, top: number) => box(left, top, left + 220, top + 60);
	it("the ghost over the back block counts with the finger far away", () => {
		// Left of the pin button, over the back block and the top of the edge strip.
		const zone = zoneForDrag(farFinger.x, farFinger.y, ghostOver(-100, 0), hits);
		expect(zone).toBe("back");
		expect(dragZoneAction(zone)).toBe("up");
	});

	it("the ghost over the edge strip counts by any amount", () => {
		// Ghost only 4px into the strip (strip is 0..EDGE_STRIP_PX).
		const left = EDGE_STRIP_PX - 4;
		const zone = zoneForDrag(200, 400, ghostOver(left - 200, 300), hits);
		expect(zone).toBe("edge");
	});

	it("the ghost mostly over Move and touching Pin picks Move (1.0.87 bug)", () => {
		// Ghost covers the Move button well and only reaches into Pin's slop.
		const zone = zoneForDrag(farFinger.x, farFinger.y, box(210, 0, 300, 50), hits);
		expect(zone).toBe("move");
	});

	it("the ghost mostly over Pin picks Pin", () => {
		const zone = zoneForDrag(farFinger.x, farFinger.y, box(280, 0, 340, 50), hits);
		expect(zone).toBe("pin");
	});

	it("the ghost over the trash button counts when its centre is inside", () => {
		const zone = zoneForDrag(farFinger.x, farFinger.y, box(330, 0, 360, 40), hits);
		expect(zone).toBe("trash");
	});

	it("a ghost clear of every zone gives none", () => {
		expect(zoneForDrag(200, 400, ghostOver(120, 300), hits)).toBe("none");
	});

	it("the finger alone still counts when there is no ghost", () => {
		expect(zoneForDrag(20, 300, null, hits)).toBe("edge");
		expect(zoneForDrag(150, 300, null, hits)).toBe("none");
	});

	it("the finger on a zone wins over a ghost on another zone", () => {
		// Finger on pin; ghost mostly over move.
		expect(zoneForDrag(300, 28, box(210, 0, 300, 50), hits)).toBe("pin");
	});

	it("when the ghost claims several zones, the largest overlap wins, not priority", () => {
		// Ghost spans the back block, move, pin and the edge strip.
		const wide = box(0, 0, 360, 300);
		expect(zoneForDrag(farFinger.x, farFinger.y, wide, hits)).toBe("edge");
	});

	it("when the ghost hits back and edge, the larger overlap wins", () => {
		const tall = box(0, 20, 120, 300);
		expect(zoneForDrag(farFinger.x, farFinger.y, tall, hits)).toBe("edge");
		// Both zones go up, so the drop action is the same either way.
		expect(dragZoneAction(zoneForDrag(farFinger.x, farFinger.y, tall, hits))).toBe("up");
	});

	it("a ghost with no overlap and a finger on a button still gives the button", () => {
		expect(zoneForDrag(300, 28, box(0, 400, 40, 440), hits)).toBe("pin");
	});

	it("matches zoneAt when the ghost is null", () => {
		for (const [x, y] of [[100, 20], [300, 28], [20, 300], [150, 300]]) {
			expect(zoneForDrag(x, y, null, hits)).toBe(zoneAt(x, y, hits));
		}
	});
});

describe("minimum ghost overlap (1.0.87, #16)", () => {
	it("a sliver of a button under the ghost does not claim it", () => {
		// Pin's hit area starts at 270; the ghost only reaches 270 + 3.
		const sliver = box(-100, 0, 273, 40);
		expect(ghostClaim("pin", sliver, hits[2].rect)).toBeNull();
	});

	it("a sliver must be short of the minimum in one direction too", () => {
		expect(MIN_GHOST_OVERLAP_PX).toBeGreaterThanOrEqual(6);
		expect(MIN_GHOST_OVERLAP_PX).toBeLessThanOrEqual(12);
		const shortStrip = box(240, 55, 300, 200);
		expect(ghostClaim("move", shortStrip, hits[1].rect)).toBeNull();
	});

	it("a ghost with enough overlap claims the button", () => {
		expect(ghostClaim("move", box(210, 0, 300, 50), hits[1].rect)).toBeGreaterThan(0);
	});

	it("the ghost in a trash button with only a sliver of overlap does not claim it", () => {
		// Trash's hit area starts at 308; the ghost reaches 3px into it, centre outside.
		expect(zoneForDrag(farFinger.x, farFinger.y, box(369, 0, 400, 40), hits)).toBe("none");
	});

	it("the back block claims the ghost only with enough overlap", () => {
		expect(ghostClaim("back", box(-100, 20, 4, 40), hits[0].rect)).toBeNull();
		expect(ghostClaim("back", box(-100, 20, 120, 40), hits[0].rect)).not.toBeNull();
	});
});

describe("largest overlap picks the zone (1.0.87, #16)", () => {
	it("overlapArea is the shared rectangle's area", () => {
		expect(overlapArea(box(0, 0, 10, 10), box(5, 5, 20, 20))).toBe(25);
		expect(overlapArea(box(0, 0, 10, 10), box(10, 0, 20, 10))).toBe(0);
	});

	it("the zone with the larger shared area wins over a smaller one", () => {
		const two: ZoneHit[] = [
			{ zone: "pin", rect: box(0, 0, 100, 100) },
			{ zone: "move", rect: box(0, 0, 100, 100) },
		];
		// Same rectangle: the tie goes to the priority order.
		expect(ghostZoneAt(box(0, 0, 50, 50), two)).toBe("pin");
		// Ghost covers much more of move (4000) than of pin (2000).
		const side: ZoneHit[] = [
			{ zone: "pin", rect: box(100, 0, 200, 100) },
			{ zone: "move", rect: box(0, 0, 100, 100) },
		];
		expect(ghostZoneAt(box(60, 0, 120, 100), side)).toBe("move");
	});

	it("ties go to the zone whose centre is nearest the ghost centre", () => {
		const two: ZoneHit[] = [
			{ zone: "move", rect: box(0, 0, 100, 100) },
			{ zone: "pin", rect: box(100, 0, 200, 100) },
		];
		// Ghost 80..120 in x: shares 20 with move and 20 with pin, centre 100 sits on the line.
		// Move it left so move's centre is closer.
		const ghost = box(60, 0, 100, 100);
		expect(ghostZoneAt(ghost, two)).toBe("move");
	});

	it("is none for a null ghost", () => {
		expect(ghostZoneAt(null, hits)).toBe("none");
	});
});

describe("edge strip touch (1.0.87, #16)", () => {
	const view = box(0, 56, 360, 640);
	const strip = edgeStripRect(view);
	it("a ghost whose left side touches the screen edge counts", () => {
		// Ghost kept 8px inside the screen by the clamp, strip is 0..EDGE_STRIP_PX.
		expect(ghostTouchesEdge(box(8, 300, 228, 360), strip)).toBe(true);
		expect(zoneForDrag(330, 600, box(8, 300, 228, 360), hits)).toBe("edge");
	});
	it("within the touch tolerance counts, beyond it does not", () => {
		expect(EDGE_TOUCH_PX).toBeGreaterThan(8);
		expect(ghostTouchesEdge(box(EDGE_TOUCH_PX, 300, 240, 360), strip)).toBe(true);
		expect(ghostTouchesEdge(box(EDGE_TOUCH_PX + 1, 300, 240, 360), strip)).toBe(false);
	});
	it("a ghost clear of the strip does not count", () => {
		expect(zoneForDrag(330, 600, box(100, 300, 320, 360), hits)).toBe("none");
	});
	it("a touch needs height in common with the strip", () => {
		expect(ghostTouchesEdge(box(0, 0, 100, 20), strip)).toBe(false);
	});
	it("a touch counts even when the ghost is over a header button's slop", () => {
		// Ghost is at the left edge, up under the header: the back block claims it, not the strip.
		expect(zoneForDrag(330, 600, box(0, 0, 120, 60), hits)).toBe("back");
	});
	it("in RTL the touch is on the right edge", () => {
		const rtlStrip = edgeStripRect(view, 48, true);
		expect(ghostTouchesEdge(box(300, 300, 352, 360), rtlStrip, true)).toBe(true);
		expect(ghostTouchesEdge(box(0, 300, 100, 360), rtlStrip, true)).toBe(false);
	});
});

describe("edge claim needs a real overlap, not a sliver (1.0.88, #16)", () => {
	const view = box(0, 56, 360, 640);
	const strip = edgeStripRect(view);
	it("a wide note that only reaches a few px into the band does not claim the edge", () => {
		// Long note centred in the list at 360px: its left side is at 54, 10px into the 64px band.
		const sliver = box(54, 300, 306, 360);
		expect(ghostTouchesEdge(sliver, strip)).toBe(false);
		expect(ghostClaim("edge", sliver, strip)).toBeNull();
		expect(zoneForDrag(180, 500, sliver, hits)).toBe("none");
	});
	it("a note covering at least EDGE_MIN_OVERLAP_PX of the band claims the edge", () => {
		const covering = box(EDGE_STRIP_PX - EDGE_MIN_OVERLAP_PX, 300, 300, 360);
		expect(ghostTouchesEdge(covering, strip)).toBe(false);
		expect(ghostClaim("edge", covering, strip)).toBe(EDGE_MIN_OVERLAP_PX * 60);
	});
	it("a note just under the threshold does not claim the edge", () => {
		const under = box(EDGE_STRIP_PX - EDGE_MIN_OVERLAP_PX + 1, 300, 300, 360);
		expect(ghostClaim("edge", under, strip)).toBeNull();
	});
	it("a note that touches the screen edge always claims it, even narrow", () => {
		const touching = box(0, 300, 20, 360);
		expect(ghostClaim("edge", touching, strip)).not.toBeNull();
	});
	it("in RTL the same rule applies on the right band", () => {
		const rtlStrip = edgeStripRect(view, 48, true);
		// Right side 10px into the right band (band starts at rtlStrip.left), 252px wide.
		const sliverRight = rtlStrip.left + 10;
		const sliver = box(sliverRight - 252, 300, sliverRight, 360);
		expect(ghostTouchesEdge(sliver, rtlStrip, true)).toBe(false);
		expect(ghostClaim("edge", sliver, rtlStrip, true)).toBeNull();
		// The same note with its right side at the screen edge does claim it.
		const atEdge = box(360 - 252, 300, 360, 360);
		expect(ghostClaim("edge", atEdge, rtlStrip, true)).not.toBeNull();
	});
});

describe("ghost over header buttons with the finger in the list (1.0.87)", () => {
	it("a ghost over the back block still counts with the finger in the list", () => {
		expect(zoneForDrag(200, 300, box(20, 0, 140, 120), hits)).toBe("back");
	});

	it("a ghost over a header button counts with the finger in the list", () => {
		// The 1.0.86 rule kept buttons finger-only here; 1.0.87 counts the ghost.
		expect(zoneForDrag(200, 300, box(210, 0, 300, 50), hits)).toBe("move");
	});
});

