// Pure rules for the grid column setting (#16) and the size of grid pictures.
// No Obsidian imports here, so these run under plain vitest.
//
// The CSS numbers below must match styles.css:
// - the grid has 8px padding on each side and 6px gaps between cells,
// - a cell has 2px padding and a 2px border on each side (8px in total).

export const GRID_COLUMNS_MIN = 2;
export const GRID_COLUMNS_MAX = 5;
/** The column count for a fresh install and for settings saved without one. */
export const DEFAULT_GRID_COLUMNS = 3;

export const GRID_PADDING_CSS_PX = 8;
export const GRID_GAP_CSS_PX = 6;
export const GRID_CELL_CHROME_CSS_PX = 8;
/** Width used when the grid is not laid out yet (for example, a hidden view). */
export const GRID_FALLBACK_WIDTH_CSS_PX = 360;

/** Largest picture edge we ever make, in device pixels. */
export const GRID_PICTURE_MAX_EDGE = 512;
/**
 * Picture sizes we make, in device pixels. A picture is made at the smallest
 * bucket that is at least as big as its cell, so the cache holds only a few
 * sizes and a change of column count does not reuse a blurry picture.
 */
export const GRID_PICTURE_BUCKETS = [128, 192, 256, 320, 384, 512] as const;

/** Any value becomes a whole number from 2 to 5. Other values give the default. */
export function normalizeGridColumns(value: unknown): number {
	let n: number;
	if (typeof value === "number") n = value;
	else if (typeof value === "string" && value.trim() !== "") n = Number(value);
	else return DEFAULT_GRID_COLUMNS;
	if (!Number.isFinite(n)) return DEFAULT_GRID_COLUMNS;
	const whole = Math.round(n);
	return Math.min(GRID_COLUMNS_MAX, Math.max(GRID_COLUMNS_MIN, whole));
}

/**
 * Width of one grid cell in CSS pixels for a grid this wide. Falls back to a
 * phone-sized width when the width is not known yet.
 */
export function gridCellCssWidth(containerWidth: number, columns: number): number {
	const cols = normalizeGridColumns(columns);
	const width =
		containerWidth > 0 ? containerWidth : GRID_FALLBACK_WIDTH_CSS_PX;
	const inner =
		width - GRID_PADDING_CSS_PX * 2 - GRID_GAP_CSS_PX * (cols - 1);
	return Math.max(0, inner / cols);
}

/** Edge of the square picture inside a cell, in CSS pixels. */
export function gridPictureCssEdge(containerWidth: number, columns: number): number {
	return Math.max(
		0,
		gridCellCssWidth(containerWidth, columns) - GRID_CELL_CHROME_CSS_PX,
	);
}

/**
 * The smallest bucket that covers a device-pixel edge, capped at the largest
 * bucket. A zero or unusable edge gives the smallest bucket.
 */
export function thumbBucketForEdge(deviceEdgePx: number): number {
	const first = GRID_PICTURE_BUCKETS[0];
	if (!Number.isFinite(deviceEdgePx) || deviceEdgePx <= 0) return first;
	for (const bucket of GRID_PICTURE_BUCKETS) {
		if (bucket >= deviceEdgePx) return bucket;
	}
	return GRID_PICTURE_MAX_EDGE;
}

/**
 * Edge to make a grid picture at, in device pixels: the picture's CSS edge
 * times the device pixel ratio, rounded up to a bucket.
 */
export function gridPictureBucket(
	containerWidth: number,
	columns: number,
	devicePixelRatio: number,
): number {
	const ratio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0
		? devicePixelRatio
		: 1;
	return thumbBucketForEdge(gridPictureCssEdge(containerWidth, columns) * ratio);
}

/** Cache key for a picture of one file at one size. */
export function thumbCacheKey(path: string, bucket: number): string {
	return `${path}#${bucket}`;
}

/** The class on the grid element that sets its column count in CSS. */
export function gridColumnsClass(columns: number): string {
	return `mobile-explorer-grid-cols-${normalizeGridColumns(columns)}`;
}
