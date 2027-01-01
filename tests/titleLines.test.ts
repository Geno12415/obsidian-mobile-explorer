import { describe, expect, it } from "vitest";
import {
	TITLE_LINES_DEFAULT,
	clampTitleLines,
	titleLinesClass,
	titleLinesFor,
} from "../src/titleLines";

describe("clampTitleLines (#42)", () => {
	it("keeps 1, 2 and 3 as they are", () => {
		expect(clampTitleLines(1)).toBe(1);
		expect(clampTitleLines(2)).toBe(2);
		expect(clampTitleLines(3)).toBe(3);
	});

	it("clamps out-of-range and odd values", () => {
		expect(clampTitleLines(0)).toBe(1);
		expect(clampTitleLines(-4)).toBe(1);
		expect(clampTitleLines(7)).toBe(3);
		expect(clampTitleLines(2.4)).toBe(2);
		expect(clampTitleLines("2")).toBe(TITLE_LINES_DEFAULT);
		expect(clampTitleLines(undefined)).toBe(TITLE_LINES_DEFAULT);
		expect(clampTitleLines(Number.NaN)).toBe(TITLE_LINES_DEFAULT);
	});

	it("defaults to one line, which is today's look", () => {
		expect(TITLE_LINES_DEFAULT).toBe(1);
	});
});

describe("titleLinesFor (#42)", () => {
	it("uses the setting for file rows and the drag card of a file", () => {
		expect(titleLinesFor("file", 3)).toBe(3);
		expect(titleLinesFor("file", 2)).toBe(2);
		expect(titleLinesFor("file", undefined)).toBe(1);
	});

	it("keeps folder names on one line whatever the setting", () => {
		expect(titleLinesFor("folder", 3)).toBe(1);
		expect(titleLinesFor("folder", 2)).toBe(1);
	});
});

describe("titleLinesClass (#42)", () => {
	it("gives the class the row and the ghost both use", () => {
		expect(titleLinesClass(1)).toBe("has-title-lines-1");
		expect(titleLinesClass(3)).toBe("has-title-lines-3");
		expect(titleLinesClass(9)).toBe("has-title-lines-3");
	});
});
