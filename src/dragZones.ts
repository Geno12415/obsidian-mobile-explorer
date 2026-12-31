/**
 * Pure hit-test and zone rules for a touch or mouse drag of items (#16,
 * 1.0.80). No Obsidian imports, so they are unit-tested in
 * tests/dragZones.test.ts. The view reads element rectangles, passes them
 * here with the finger point, and acts on the zone it gets back.
 */

/** What the finger is over while items are dragged. */
export type DragZone = "back" | "pin" | "move" | "trash" | "edge" | "none";

/** What a drop on a zone does. */
export type DragZoneAction = "pin" | "move" | "trash" | "up" | "none";

export interface ZoneRect {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

export interface ZoneHit {
	zone: DragZone;
	rect: ZoneRect;
}

/** Width of the left-edge strip that goes up a folder during a drag. */
export const EDGE_STRIP_PX = 48;

/**
 * Finger slop (1.0.81, #16): a button or the back block still counts this far
 * outside its edges. Was 6px, too small for a fingertip on the header buttons.
 */
export const HIT_SLOP_PX = 10;

/** Lower value wins when two zones overlap: buttons before the back block. */
const PRIORITY: Record<Exclude<DragZone, "none">, number> = {
	pin: 0,
	move: 1,
	trash: 2,
	back: 3,
	edge: 4,
};

/** A rectangle grown outward on every side by `pad` pixels. */
export function inflateRect(rect: ZoneRect, pad: number): ZoneRect {
	return {
		left: rect.left - pad,
		top: rect.top - pad,
		right: rect.right + pad,
		bottom: rect.bottom + pad,
	};
}

/** True when the point is inside the rectangle (edges included). */
export function pointInRect(x: number, y: number, rect: ZoneRect): boolean {
	return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

/**
 * The zone under the finger. When several zones hit, the one with the
 * higher priority (pin, move, trash, back, edge) wins. Returns "none" when
 * the point is in no zone.
 */
export function zoneAt(x: number, y: number, hits: readonly ZoneHit[]): DragZone {
	let best: DragZone = "none";
	for (const hit of hits) {
		if (hit.zone === "none") continue;
		if (!pointInRect(x, y, hit.rect)) continue;
		if (best === "none" || PRIORITY[hit.zone] < PRIORITY[best]) best = hit.zone;
	}
	return best;
}

/**
 * The left-edge strip of the explorer area: full height of the list area
 * (from the header down to the bottom of the view), `width` wide, on the
 * view's own left edge. In RTL the back side is the right, so the strip
 * mirrors to the right edge of the view.
 */
export function edgeStripRect(
	area: ZoneRect,
	width: number = EDGE_STRIP_PX,
	rtl = false
): ZoneRect {
	if (rtl) {
		return { left: area.right - width, top: area.top, right: area.right, bottom: area.bottom };
	}
	return { left: area.left, top: area.top, right: area.left + width, bottom: area.bottom };
}

/** What a drop on this zone does. "up" means move to the parent folder. */
export function dragZoneAction(zone: DragZone): DragZoneAction {
	switch (zone) {
		case "pin":
			return "pin";
		case "move":
			return "move";
		case "trash":
			return "trash";
		case "back":
		case "edge":
			return "up";
		default:
			return "none";
	}
}

/** How a drag ends when a DOM event says so. "drop" moves; "cancel" does not. */
export type DragEndKind = "drop" | "cancel";

/**
 * The end of a drag for each event the document-level safety net listens to
 * (1.0.81, #16). Lift or pointer-up drops, cancel events and a native dragend
 * never move anything on their own. Null for any other event.
 */
export function dragEndKindFor(eventType: string): DragEndKind | null {
	switch (eventType) {
		case "touchend":
		case "pointerup":
			return "drop";
		case "touchcancel":
		case "pointercancel":
		case "dragend":
		case "visibilitychange":
			return "cancel";
		default:
			return null;
	}
}

/**
 * Whether a list re-render should end a drag that is running (1.0.81, #16).
 * A re-render during a drag removes the row the finger is on, so the drag
 * ends unless the re-render is the drag's own spring navigation, which keeps
 * the finger's drag going in the folder it reaches.
 */
export function shouldEndDragOnRender(dragActive: boolean, springCarry: boolean): boolean {
	return dragActive && !springCarry;
}
