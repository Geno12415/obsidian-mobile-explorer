import { describe, expect, it } from "vitest";
import {
	EDGE_STRIP_PX,
	HIT_SLOP_PX,
	dragEndKindFor,
	dragZoneAction,
	edgeStripRect,
	inflateRect,
	pointInRect,
	shouldEndDragOnRender,
	zoneAt,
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
	it("uses the view's left edge, not the screen's", () => {
		const offset = box(80, 56, 440, 640);
		expect(edgeStripRect(offset, 48, false)).toEqual(box(80, 56, 128, 640));
	});
	it("mirrors to the right edge in RTL", () => {
		expect(edgeStripRect(view, 48, true)).toEqual(box(312, 56, 360, 640));
	});
	it("width is in the 40 to 56 px range", () => {
		expect(EDGE_STRIP_PX).toBeGreaterThanOrEqual(40);
		expect(EDGE_STRIP_PX).toBeLessThanOrEqual(56);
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

describe("drag end and re-render rules (1.0.81, #16)", () => {
	it("drops on lift and cancels on every cancel-like event", () => {
		expect(dragEndKindFor("touchend")).toBe("drop");
		expect(dragEndKindFor("pointerup")).toBe("drop");
		expect(dragEndKindFor("touchcancel")).toBe("cancel");
		expect(dragEndKindFor("pointercancel")).toBe("cancel");
		expect(dragEndKindFor("dragend")).toBe("cancel");
		expect(dragEndKindFor("visibilitychange")).toBe("cancel");
	});

	it("ignores events that are not part of a drag", () => {
		expect(dragEndKindFor("click")).toBeNull();
		expect(dragEndKindFor("touchmove")).toBeNull();
	});

	it("ends an active drag on a live re-render, except a spring navigation", () => {
		expect(shouldEndDragOnRender(true, false)).toBe(true);
		expect(shouldEndDragOnRender(true, true)).toBe(false);
		expect(shouldEndDragOnRender(false, false)).toBe(false);
	});

	it("gives the header buttons a fingertip-sized hit area", () => {
		expect(HIT_SLOP_PX).toBeGreaterThanOrEqual(8);
		expect(HIT_SLOP_PX).toBeLessThanOrEqual(12);
		const button = { left: 300, top: 10, right: 340, bottom: 50 };
		const hits: ZoneHit[] = [{ zone: "trash", rect: inflateRect(button, HIT_SLOP_PX) }];
		expect(zoneAt(300 - HIT_SLOP_PX, 30, hits)).toBe("trash");
		expect(zoneAt(300 - HIT_SLOP_PX - 1, 30, hits)).toBe("none");
	});
});
