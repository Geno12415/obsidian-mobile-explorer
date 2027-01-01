// Pure rules for the drag ghost of List + image grid cells (#16).
// No Obsidian imports here, so these run under plain vitest.
//
// Dragging one grid cell shows its picture as a square tile. Dragging a
// selection from the grid shows a stack of the first three tiles with a
// count badge. Rows keep the text ghost (see beginTouchDrag in view.ts).

/** Edge of one tile, in CSS px. Fixed, so it does not depend on columns. */
export const GHOST_TILE_PX = 70;

/** How many tiles a stack shows at most. */
export const GHOST_STACK_MAX = 3;

/** Room around the stack so the tilted tiles are not cut off, CSS px. */
export const GHOST_STACK_MARGIN_PX = 12;

/** Edge of the stack box: one tile plus the margin on both sides. */
export const GHOST_STACK_BOX_PX = GHOST_TILE_PX + 2 * GHOST_STACK_MARGIN_PX;

/** The badge shows "99+" above this count. */
export const GHOST_BADGE_MAX = 99;

export interface GhostPose {
	/** Offset from the centre of the stack, CSS px. */
	dxPx: number;
	dyPx: number;
	/** Tilt in degrees. */
	deg: number;
}

/**
 * Pose of the stack tiles, front tile first. The front tile sits square;
 * the two behind it peek out below and to each side, tilted a little.
 */
export const GHOST_STACK_POSES: readonly GhostPose[] = [
	{ dxPx: 0, dyPx: 0, deg: 0 },
	{ dxPx: 7, dyPx: 5, deg: 7 },
	{ dxPx: -7, dyPx: 5, deg: -6 },
];

export interface GhostTile {
	path: string;
	pose: GhostPose;
	/** Stacking order: larger paints on top. */
	depth: number;
}

export interface GhostPlan {
	/** How many items are dragged. */
	count: number;
	/** Badge text, or "" when there is no badge (one item). */
	badge: string;
	tiles: GhostTile[];
	/** Edge of the whole ghost box, CSS px. */
	boxPx: number;
	/** Inset of the tiles inside the box, CSS px. */
	insetPx: number;
}

/**
 * Badge text for a count. One item has no badge; more than 99 reads "99+".
 */
export function ghostBadgeText(count: number): string {
	if (!Number.isFinite(count) || count < 2) return "";
	return count > GHOST_BADGE_MAX ? `${GHOST_BADGE_MAX}+` : String(Math.floor(count));
}

/**
 * Which paths the ghost shows, in drag order. One item gives one tile.
 * Several give a stack of the first three; the rest only count in the badge.
 */
export function ghostPlan(paths: readonly string[]): GhostPlan {
	const count = paths.length;
	if (count === 0) {
		return { count, badge: "", tiles: [], boxPx: GHOST_TILE_PX, insetPx: 0 };
	}
	if (count === 1) {
		return {
			count,
			badge: "",
			tiles: [{ path: paths[0], pose: stackPose(0), depth: 1 }],
			boxPx: GHOST_TILE_PX,
			insetPx: 0,
		};
	}
	const shown = paths.slice(0, GHOST_STACK_MAX);
	const tiles = shown.map((path, i) => ({
		path,
		pose: stackPose(i),
		depth: shown.length - i,
	}));
	return {
		count,
		badge: ghostBadgeText(count),
		tiles,
		boxPx: GHOST_STACK_BOX_PX,
		insetPx: GHOST_STACK_MARGIN_PX,
	};
}

/** The row ghost is at most this share of the view width; its title wraps inside it. */
export const GHOST_ROW_MAX_VW = 0.7;

/** The row ghost is never wider than this, CSS px, even on a wide view (1.0.88, #16). */
export const GHOST_ROW_MAX_PX = 280;

/** Left and right padding of a row ghost, CSS px. Must match styles.css. */
export const GHOST_ROW_PAD_PX = 6;

/**
 * Widest a row ghost may be, CSS px (1.0.88, #16): 70% of the view, and at
 * most GHOST_ROW_MAX_PX. Keeps the ghost clear of the header buttons at
 * common phone widths, and lets a long title wrap onto readable lines.
 */
export function ghostRowCapPx(viewportPx: number): number {
	const vw = Number.isFinite(viewportPx) && viewportPx > 0 ? viewportPx : 0;
	return Math.max(1, Math.min(vw * GHOST_ROW_MAX_VW, GHOST_ROW_MAX_PX));
}

/**
 * Pinned width of a row ghost, CSS px (1.0.83, #16). The natural width of the
 * full title, capped by ghostRowCapPx, so a long title wraps onto more
 * lines instead of being cut short. A missing or zero natural width uses the cap.
 */
export function ghostRowWidthPx(naturalPx: number, viewportPx: number): number {
	const cap = ghostRowCapPx(viewportPx);
	if (!Number.isFinite(naturalPx) || naturalPx <= 0) return cap;
	return Math.max(1, Math.min(naturalPx, cap));
}

/**
 * Width of a row ghost fitted to its text (1.0.88, #16): the widest rendered
 * line plus the side padding, rounded up so the lines do not re-wrap, and
 * never wider than the cap. The box then ends at the last character.
 * A missing or zero widest line uses the cap.
 */
export function ghostFitWidthPx(widestLinePx: number, viewportPx: number): number {
	const cap = ghostRowCapPx(viewportPx);
	if (!Number.isFinite(widestLinePx) || widestLinePx <= 0) return cap;
	const fitted = Math.ceil(widestLinePx) + 2 * GHOST_ROW_PAD_PX;
	return Math.max(1, Math.min(fitted, cap));
}

/**
 * Whether a touch move must stop the list from scrolling (1.0.89). True while
 * the long-press hold is on (pressed) and while a drag runs (dragging). Before
 * the hold completes (idle, pending) the list may scroll as usual.
 */
export function touchDragHoldsScroll(state: "idle" | "pending" | "pressed" | "dragging"): boolean {
	return state === "pressed" || state === "dragging";
}

/**
 * Top of a row ghost, CSS px. The ghost always sits `gapPx` above the finger,
 * at the same offset whichever way the finger moves (no flip to below the
 * finger: that flip is what made the ghost jump and look like it lagged).
 * When that spot would run up into the header buttons row (pass the bottom of
 * the buttons row only, not the subtitle under it), the ghost stops at the
 * row's bottom edge instead and stays there. Below that it never goes past
 * the bottom margin of the view.
 */
export function ghostTopPx(
	fingerY: number,
	ghostHeightPx: number,
	headerBottomPx: number,
	viewHeightPx: number,
	gapPx = 16,
	marginPx = 8
): number {
	const above = fingerY - ghostHeightPx - gapPx;
	const minTop = Math.max(marginPx, headerBottomPx + marginPx);
	const maxTop = Math.max(minTop, viewHeightPx - ghostHeightPx - marginPx);
	return Math.min(Math.max(above, minTop), maxTop);
}

/**
 * Whether a tile shows a picture. A cached picture is a non-empty data URL.
 * null (not cached yet) and "" (the picture failed) both fall back to the
 * file-type icon, so a drag never waits for decoding.
 */
export function ghostTileShowsPicture(cached: string | null | undefined): boolean {
	return typeof cached === "string" && cached.length > 0;
}

function stackPose(index: number): GhostPose {
	const pose = GHOST_STACK_POSES[index] ?? GHOST_STACK_POSES[0];
	return { ...pose };
}

/**
 * Top-left of a grid ghost (#48). It is centred on the finger, so it moves
 * exactly with it, and it is kept inside the viewport at the edges.
 */
export function gridGhostPlacement(
	fingerX: number,
	fingerY: number,
	ghostWidthPx: number,
	ghostHeightPx: number,
	viewWidthPx: number,
	viewHeightPx: number,
	marginPx = 8
): { left: number; top: number } {
	const fit = (center: number, size: number, view: number) => {
		const max = Math.max(marginPx, view - size - marginPx);
		return Math.min(Math.max(center - size / 2, marginPx), max);
	};
	return {
		left: fit(fingerX, ghostWidthPx, viewWidthPx),
		top: fit(fingerY, ghostHeightPx, viewHeightPx),
	};
}

/**
 * Whether a release on a grid tile lands after it in reading order (#48):
 * the right half in a left-to-right view, the left half in RTL.
 */
export function tileInsertAfter(
	fingerX: number,
	tileCenterX: number,
	rtl: boolean
): boolean {
	return rtl ? fingerX < tileCenterX : fingerX >= tileCenterX;
}
