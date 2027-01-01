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

/**
 * Width of the left-edge strip that goes up a folder during a drag. 1.0.83
 * (#16): was 48px, widened so a note or image held near the edge is caught.
 */
export const EDGE_STRIP_PX = 64;

/**
 * Finger slop (1.0.81, #16): a button or the back block still counts this far
 * outside its edges. 1.0.83: was 10px, widened to a full fingertip.
 */
export const HIT_SLOP_PX = 14;

/**
 * The zones that count when only the dragged ghost overlaps them, with the
 * finger over the list (1.0.86, #16): the back block and the left edge strip.
 * The header buttons (pin, move, trash) stay finger-only there, so a ghost
 * passing over them never drops or trashes anything by accident.
 */
export const GHOST_EXIT_ZONES: readonly DragZone[] = ["back", "edge"];

/** Lower value wins when two zones overlap: buttons before the back block. */
const PRIORITY: Record<Exclude<DragZone, "none">, number> = {
	pin: 0,
	move: 1,
	trash: 2,
	back: 3,
	edge: 4,
};

/**
 * True when two rectangles share any area. Touching edges alone do not count,
 * and an empty rectangle (a ghost not laid out yet) overlaps nothing.
 */
export function rectsOverlap(a: ZoneRect, b: ZoneRect): boolean {
	if (a.right <= a.left || a.bottom <= a.top) return false;
	return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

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
 * The zone a drag is over (1.0.83, #16). A zone counts when the finger point is
 * inside it, or when the dragged ghost's rectangle overlaps it by any amount,
 * even with the finger far away. When several count, the higher priority wins.
 * `ghost` is null when there is no ghost to measure.
 */
export function zoneForDrag(
	x: number,
	y: number,
	ghost: ZoneRect | null,
	hits: readonly ZoneHit[]
): DragZone {
	let best: DragZone = "none";
	for (const hit of hits) {
		if (hit.zone === "none") continue;
		const byFinger = pointInRect(x, y, hit.rect);
		const byGhost = ghost !== null && rectsOverlap(ghost, hit.rect);
		if (!byFinger && !byGhost) continue;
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
