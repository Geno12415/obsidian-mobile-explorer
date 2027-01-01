import { describe, expect, it } from "vitest";
import {
	DEFAULT_GRID_COLUMNS,
	GRID_COLUMNS_MAX,
	GRID_CELL_CHROME_CSS_PX,
	GRID_COLUMNS_MIN,
	GRID_FALLBACK_WIDTH_CSS_PX,
	GRID_GAP_CSS_PX,
	GRID_PADDING_CSS_PX,
	GRID_PICTURE_BUCKETS,
	GRID_PICTURE_MAX_EDGE,
	gridCellCssWidth,
	gridColumnsClass,
	gridPictureBucket,
	gridPictureCssEdge,
	normalizeGridColumns,
	thumbBucketForEdge,
	thumbCacheKey,
} from "../src/gridLayout";

describe("normalizeGridColumns", () => {
	it("defaults to 3", () => {
		expect(DEFAULT_GRID_COLUMNS).toBe(3);
		expect(normalizeGridColumns(undefined)).toBe(3);
		expect(normalizeGridColumns(null)).toBe(3);
		expect(normalizeGridColumns("")).toBe(3);
		expect(normalizeGridColumns("abc")).toBe(3);
		expect(normalizeGridColumns(NaN)).toBe(3);
		expect(normalizeGridColumns(Infinity)).toBe(3);
	});

	it("keeps 2 to 5", () => {
		expect(GRID_COLUMNS_MIN).toBe(2);
		expect(GRID_COLUMNS_MAX).toBe(5);
		for (const n of [2, 3, 4, 5]) expect(normalizeGridColumns(n)).toBe(n);
	});

	it("clamps and rounds other numbers", () => {
		expect(normalizeGridColumns(1)).toBe(2);
		expect(normalizeGridColumns(0)).toBe(2);
		expect(normalizeGridColumns(-4)).toBe(2);
		expect(normalizeGridColumns(6)).toBe(5);
		expect(normalizeGridColumns(99)).toBe(5);
		expect(normalizeGridColumns(3.4)).toBe(3);
		expect(normalizeGridColumns(3.6)).toBe(4);
	});

	it("reads numeric strings", () => {
		expect(normalizeGridColumns("4")).toBe(4);
		expect(normalizeGridColumns(" 9 ")).toBe(5);
	});
});

describe("cell and picture size", () => {
	it("uses the fallback width when the grid is not laid out", () => {
		expect(gridCellCssWidth(0, 3)).toBeCloseTo((GRID_FALLBACK_WIDTH_CSS_PX - 16 - 12) / 3);
	});

	it("gets narrower as columns go up", () => {
		const width = 400;
		const cells = [2, 3, 4, 5].map((c) => gridCellCssWidth(width, c));
		for (let i = 1; i < cells.length; i++) {
			expect(cells[i]).toBeLessThan(cells[i - 1]);
		}
	});

	it("subtracts padding, gaps and the cell chrome", () => {
		// 400 wide, 3 columns: (400 - 16 - 12) / 3 = 124 per cell, picture 116.
		expect(gridCellCssWidth(400, 3)).toBeCloseTo(124);
		expect(gridPictureCssEdge(400, 3)).toBeCloseTo(116);
	});

	it("never goes negative", () => {
		expect(gridPictureCssEdge(10, 5)).toBe(0);
	});
});

describe("thumbBucketForEdge", () => {
	it("picks the smallest bucket that covers the edge", () => {
		expect(thumbBucketForEdge(1)).toBe(128);
		expect(thumbBucketForEdge(128)).toBe(128);
		expect(thumbBucketForEdge(129)).toBe(192);
		expect(thumbBucketForEdge(300)).toBe(320);
		expect(thumbBucketForEdge(512)).toBe(512);
	});

	it("caps at the largest bucket", () => {
		expect(thumbBucketForEdge(900)).toBe(GRID_PICTURE_MAX_EDGE);
		expect(GRID_PICTURE_BUCKETS[GRID_PICTURE_BUCKETS.length - 1]).toBe(GRID_PICTURE_MAX_EDGE);
	});

	it("gives the smallest bucket for unusable input", () => {
		expect(thumbBucketForEdge(0)).toBe(128);
		expect(thumbBucketForEdge(-5)).toBe(128);
		expect(thumbBucketForEdge(NaN)).toBe(128);
	});

	it("only ever returns a listed bucket", () => {
		for (let edge = 0; edge <= 700; edge += 7) {
			expect(GRID_PICTURE_BUCKETS).toContain(thumbBucketForEdge(edge));
		}
	});
});

describe("gridPictureBucket", () => {
	it("is bigger with more density and fewer columns", () => {
		const phoneWidth = 380;
		const at3x2 = gridPictureBucket(phoneWidth, 2, 2.75);
		const at3x3 = gridPictureBucket(phoneWidth, 3, 2.75);
		const at3x5 = gridPictureBucket(phoneWidth, 5, 2.75);
		expect(at3x2).toBeGreaterThanOrEqual(at3x3);
		expect(at3x3).toBeGreaterThanOrEqual(at3x5);
	});

	it("is sharp on a phone at 3 columns (not the old 96 px)", () => {
		// 380 CSS px wide, 3 columns, density 2.75: about 116 * 2.75 = 319, so 320.
		expect(gridPictureBucket(380, 3, 2.75)).toBe(320);
	});

	it("uses density 1 when the ratio is unusable", () => {
		expect(gridPictureBucket(400, 3, 0)).toBe(gridPictureBucket(400, 3, 1));
		expect(gridPictureBucket(400, 3, NaN)).toBe(gridPictureBucket(400, 3, 1));
	});

	it("never exceeds 512", () => {
		expect(gridPictureBucket(1200, 2, 3)).toBe(512);
	});
});

describe("thumbCacheKey and class name", () => {
	it("gives each size its own key", () => {
		expect(thumbCacheKey("a/b.png", 128)).not.toBe(thumbCacheKey("a/b.png", 320));
		expect(thumbCacheKey("a/b.png", 320)).toBe("a/b.png#320");
	});

	it("names the column class from the normalized count", () => {
		expect(gridColumnsClass(4)).toBe("mobile-explorer-grid-cols-4");
		expect(gridColumnsClass(9)).toBe("mobile-explorer-grid-cols-5");
		expect(gridColumnsClass(undefined as unknown as number)).toBe("mobile-explorer-grid-cols-3");
	});
});

// Full Grid columns (#46): every column count 2 to 5 keeps a usable cell, and
// the display size does not enter the tile size.
import { gridCellCssWidth as cellWidthForTiles } from "../src/gridLayout";
describe("full Grid columns and long names (#46)", () => {
	it("makes each cell narrower as the column count goes up, on a phone width", () => {
		const widths = [2, 3, 4, 5].map((cols) => cellWidthForTiles(360, cols));
		for (let i = 1; i < widths.length; i++) {
			expect(widths[i]).toBeLessThan(widths[i - 1]);
		}
		// Even at 5 columns a cell is wide enough for a short word.
		expect(widths[3]).toBeGreaterThan(60);
	});

	it("gives the 5-column cell the same picture rule as the others", () => {
		expect(gridPictureCssEdge(360, 5)).toBeGreaterThan(40);
		expect(gridPictureCssEdge(360, 2)).toBeGreaterThan(gridPictureCssEdge(360, 5));
	});
});

// Layout math for the Full Grid and image grid (#56): widths add up, bad column
// counts fall back to the nearest valid count, and pictures never go negative.
describe("grid layout math (#56)", () => {
	it("fits the cells, gaps and padding exactly into the width", () => {
		for (const cols of [2, 3, 4, 5]) {
			const cell = gridCellCssWidth(360, cols);
			const total =
				cell * cols +
				GRID_GAP_CSS_PX * (cols - 1) +
				GRID_PADDING_CSS_PX * 2;
			expect(total).toBeCloseTo(360, 6);
		}
	});

	it("uses the fallback width for zero and negative widths", () => {
		expect(gridCellCssWidth(0, 3)).toBeCloseTo(gridCellCssWidth(GRID_FALLBACK_WIDTH_CSS_PX, 3), 6);
		expect(gridCellCssWidth(-20, 3)).toBeCloseTo(gridCellCssWidth(GRID_FALLBACK_WIDTH_CSS_PX, 3), 6);
	});

	it("treats a column count outside 2 to 5 as the nearest valid count", () => {
		expect(gridCellCssWidth(360, 9)).toBeCloseTo(gridCellCssWidth(360, GRID_COLUMNS_MAX), 6);
		expect(gridCellCssWidth(360, 1)).toBeCloseTo(gridCellCssWidth(360, GRID_COLUMNS_MIN), 6);
		expect(gridCellCssWidth(360, Number.NaN)).toBeCloseTo(gridCellCssWidth(360, DEFAULT_GRID_COLUMNS), 6);
	});

	it("never goes negative for a very narrow grid", () => {
		expect(gridCellCssWidth(10, 5)).toBe(0);
		expect(gridPictureCssEdge(10, 5)).toBe(0);
	});

	it("takes the picture edge from the cell width minus the chrome", () => {
		const cell = gridCellCssWidth(360, 3);
		expect(gridPictureCssEdge(360, 3)).toBeCloseTo(cell - GRID_CELL_CHROME_CSS_PX, 6);
	});

	it("asks for a bigger picture on a high-density screen", () => {
		const phone1x = gridPictureBucket(360, 3, 1);
		const phone3x = gridPictureBucket(360, 3, 3);
		expect(phone3x).toBeGreaterThan(phone1x);
		expect(GRID_PICTURE_BUCKETS).toContain(phone3x);
	});

	it("caps the picture at the largest bucket on a very wide grid", () => {
		expect(gridPictureBucket(4000, 2, 3)).toBe(GRID_PICTURE_MAX_EDGE);
	});

	it("gives a column class that matches the normalized count", () => {
		expect(gridColumnsClass(9)).toBe(gridColumnsClass(GRID_COLUMNS_MAX));
		expect(gridColumnsClass(1)).toBe(gridColumnsClass(GRID_COLUMNS_MIN));
		expect(gridColumnsClass(Number.NaN)).toBe(gridColumnsClass(DEFAULT_GRID_COLUMNS));
	});
});
