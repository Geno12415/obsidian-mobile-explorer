import { describe, expect, it } from "vitest";
import {
	GRID_CHUNK_SIZE,
	GRID_FIRST_CHUNK,
	gridChunkRanges,
	sortRuns,
} from "../src/gridChunks";

describe("grid chunks (#54)", () => {
	it("draws nothing for an empty or broken count", () => {
		expect(gridChunkRanges(0)).toEqual([]);
		expect(gridChunkRanges(-3)).toEqual([]);
		expect(gridChunkRanges(Number.NaN)).toEqual([]);
		expect(gridChunkRanges(Number.POSITIVE_INFINITY)).toEqual([]);
	});

	it("draws a small folder in one chunk", () => {
		expect(gridChunkRanges(1)).toEqual([[0, 1]]);
		expect(gridChunkRanges(GRID_FIRST_CHUNK)).toEqual([[0, GRID_FIRST_CHUNK]]);
	});

	it("starts with the first screens, then a chunk per frame", () => {
		const ranges = gridChunkRanges(GRID_FIRST_CHUNK + GRID_CHUNK_SIZE + 5);
		expect(ranges[0]).toEqual([0, GRID_FIRST_CHUNK]);
		expect(ranges[1]).toEqual([GRID_FIRST_CHUNK, GRID_FIRST_CHUNK + GRID_CHUNK_SIZE]);
		expect(ranges[2]).toEqual([
			GRID_FIRST_CHUNK + GRID_CHUNK_SIZE,
			GRID_FIRST_CHUNK + GRID_CHUNK_SIZE + 5,
		]);
	});

	it("covers every index exactly once, in order, for any size", () => {
		for (const total of [1, 59, 60, 61, 99, 100, 101, 1000, 2537]) {
			const ranges = gridChunkRanges(total);
			let next = 0;
			for (const [start, end] of ranges) {
				expect(start).toBe(next);
				expect(end).toBeGreaterThan(start);
				expect(end - start).toBeLessThanOrEqual(Math.max(GRID_FIRST_CHUNK, GRID_CHUNK_SIZE));
				next = end;
			}
			expect(next).toBe(total);
		}
	});

	it("takes custom sizes and rounds them down", () => {
		expect(gridChunkRanges(10, 4, 3)).toEqual([
			[0, 4],
			[4, 7],
			[7, 10],
		]);
		expect(gridChunkRanges(5, 2.9, 1.5)).toEqual([
			[0, 2],
			[2, 3],
			[3, 4],
			[4, 5],
		]);
		expect(gridChunkRanges(3, 0, 0)).toEqual([
			[0, 1],
			[1, 2],
			[2, 3],
		]);
	});
});

describe("sort runs for pictures in the list order (#50)", () => {
	const isPic = (name: string) => name.endsWith(".png");

	it("returns no runs for no items", () => {
		expect(sortRuns([], isPic)).toEqual([]);
	});

	it("keeps the sort order and groups neighbours of the same kind", () => {
		const items = ["a.md", "b.png", "c.png", "d.md", "e.png", "f.md", "g.md"];
		expect(sortRuns(items, isPic)).toEqual([
			{ picture: false, items: ["a.md"] },
			{ picture: true, items: ["b.png", "c.png"] },
			{ picture: false, items: ["d.md"] },
			{ picture: true, items: ["e.png"] },
			{ picture: false, items: ["f.md", "g.md"] },
		]);
	});

	it("gives one run when everything is of one kind", () => {
		expect(sortRuns(["a.png", "b.png"], isPic)).toEqual([
			{ picture: true, items: ["a.png", "b.png"] },
		]);
		expect(sortRuns(["a.md"], isPic)).toEqual([{ picture: false, items: ["a.md"] }]);
	});

	it("does not change the input array", () => {
		const items = ["a.md", "b.png"];
		sortRuns(items, isPic);
		expect(items).toEqual(["a.md", "b.png"]);
	});
});
