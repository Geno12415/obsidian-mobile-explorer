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
 * How long a finger must stay on the edge band before the view goes up a
 * folder (1.0.90). 0: as soon as any part of the band is touched, with no
 * hover wait. The back block keeps its own hover delay.
 */
export const EDGE_SPRING_DELAY_MS = 0;

/**
 * Finger slop (1.0.81, #16): a button or the back block still counts this far
 * outside its edges. 1.0.83: was 10px, widened to a full fingertip.
 */
export const HIT_SLOP_PX = 14;

/**
 * A ghost (the dragged row or tile) must share at least this many px with a
 * button or the back block, in both directions, before it counts (1.0.87,
 * #16). Stops a sliver of the ghost from firing a drop by accident.
 */
export const MIN_GHOST_OVERLAP_PX = 8;

/**
 * The ghost counts as touching the left edge strip when its left side is
 * this close to the strip's left side (right side in RTL), even when the
 * overlap is small (1.0.87, #16). The ghost is kept 8px inside the screen
 * (dragGhost clamp), so this must be larger than 8.
 */
export const EDGE_TOUCH_PX = 12;

/**
 * Least width (px) a held note must cover of the edge band to claim the edge,
 * unless it touches the screen edge (1.0.88, #16). Stops a wide note dropped
 * in the middle of the list from exiting a folder because of a sliver.
 */
export const EDGE_MIN_OVERLAP_PX = 24;

/** Lower value wins when two zones tie: buttons before the back block. */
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

/** The area two rectangles share, 0 when they do not overlap. */
export function overlapArea(a: ZoneRect, b: ZoneRect): number {
	if (!rectsOverlap(a, b)) return 0;
	const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
	const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
	return w * h;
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

/** The centre point of a rectangle. */
export function rectCenter(rect: ZoneRect): { x: number; y: number } {
	return { x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2 };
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
 * True when the ghost touches the view's left edge strip (right edge in RTL):
 * its near side is within EDGE_TOUCH_PX of the strip's outer side, and the
 * two share some height. `strip` is the strip rectangle (edgeStripRect).
 */
export function ghostTouchesEdge(ghost: ZoneRect, strip: ZoneRect, rtl = false): boolean {
	if (ghost.right <= ghost.left || ghost.bottom <= ghost.top) return false;
	const sharesHeight = ghost.top < strip.bottom && ghost.bottom > strip.top;
	if (!sharesHeight) return false;
	if (rtl) {
		return ghost.right >= strip.right - EDGE_TOUCH_PX && ghost.left < strip.right;
	}
	return ghost.left <= strip.left + EDGE_TOUCH_PX && ghost.right > strip.left;
}

/**
 * How much a ghost claims a zone (1.0.87, #16), or null when it does not.
 * - Back block and header buttons: the ghost must share at least
 *   MIN_GHOST_OVERLAP_PX in both directions. The claim is the shared area.
 * - Trash: the ghost's centre must be inside the button, so a ghost only
 *   passing over it never trashes anything.
 * - Edge strip (1.0.88): the ghost touches the edge (ghostTouchesEdge), or it
 *   covers at least EDGE_MIN_OVERLAP_PX of the band. A middle-of-list note that
 *   only reaches a few px into the band no longer counts as the edge.
 */
export function ghostClaim(
	zone: DragZone,
	ghost: ZoneRect,
	rect: ZoneRect,
	rtl = false
): number | null {
	if (zone === "none") return null;
	if (zone === "edge") {
		// 1.0.88 (#16): a sliver of a wide note reaching into the band does not
		// count. The ghost must touch the edge, or cover at least
		// EDGE_MIN_OVERLAP_PX of the band.
		if (!rectsOverlap(ghost, rect)) return null;
		const sharedW = Math.min(ghost.right, rect.right) - Math.max(ghost.left, rect.left);
		if (!ghostTouchesEdge(ghost, rect, rtl) && sharedW < EDGE_MIN_OVERLAP_PX) return null;
		const area = overlapArea(ghost, rect);
		return area > 0 ? area : null;
	}
	if (zone === "trash") {
		const c = rectCenter(ghost);
		if (!pointInRect(c.x, c.y, rect)) return null;
	}
	if (!rectsOverlap(ghost, rect)) return null;
	const w = Math.min(ghost.right, rect.right) - Math.max(ghost.left, rect.left);
	const h = Math.min(ghost.bottom, rect.bottom) - Math.max(ghost.top, rect.top);
	if (w < MIN_GHOST_OVERLAP_PX || h < MIN_GHOST_OVERLAP_PX) return null;
	return w * h;
}

/**
 * The zone a ghost claims (1.0.87, #16): the one with the largest ghostClaim.
 * A tie goes to the zone whose centre is nearest the ghost's centre, then to
 * the fixed priority. Returns "none" when the ghost claims no zone or is null.
 */
export function ghostZoneAt(
	ghost: ZoneRect | null,
	hits: readonly ZoneHit[],
	rtl = false
): DragZone {
	if (ghost === null) return "none";
	const g = rectCenter(ghost);
	let best: DragZone = "none";
	let bestArea = 0;
	let bestDist = Infinity;
	for (const hit of hits) {
		if (hit.zone === "none") continue;
		const area = ghostClaim(hit.zone, ghost, hit.rect, rtl);
		if (area === null) continue;
		const c = rectCenter(hit.rect);
		const dist = Math.hypot(c.x - g.x, c.y - g.y);
		const wins =
			best === "none" ||
			area > bestArea ||
			(area === bestArea &&
				(dist < bestDist || (dist === bestDist && PRIORITY[hit.zone] < PRIORITY[best])));
		if (wins) {
			best = hit.zone;
			bestArea = area;
			bestDist = dist;
		}
	}
	return best;
}

/**
 * The zone a drag is over (1.0.83, #16; ghost rule 1.0.87). The finger wins
 * when it is inside a zone (pin, move, trash, back, edge, by priority).
 * Otherwise the ghost decides by ghostZoneAt. `ghost` is null when there is
 * no ghost to measure.
 */
export function zoneForDrag(
	x: number,
	y: number,
	ghost: ZoneRect | null,
	hits: readonly ZoneHit[],
	rtl = false
): DragZone {
	const byFinger = zoneAt(x, y, hits);
	if (byFinger !== "none") return byFinger;
	return ghostZoneAt(ghost, hits, rtl);
}

/**
 * The left-edge strip of the explorer area: full height of the view (1.0.90:
 * `area` is the whole view, header included), `width` wide, on the view's own
 * left edge. In RTL the back side is the right, so the strip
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
