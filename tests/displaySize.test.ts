import { describe, expect, it } from "vitest";
import {
	DISPLAY_SIZE_CLASSES,
	DISPLAY_SIZE_DEFAULT,
	DISPLAY_SIZE_STEPS,
	clampDisplaySize,
	displaySizeClass,
	displaySizeName,
	displaySizeScale,
} from "../src/displaySize";

describe("display size steps (#28)", () => {
	it("has five named steps, from Smallest to Largest, with Default in the middle", () => {
		expect(DISPLAY_SIZE_STEPS.map((s) => s.name)).toEqual([
			"Smallest",
			"Small",
			"Default",
			"Large",
			"Largest",
		]);
		expect(DISPLAY_SIZE_STEPS.map((s) => s.value)).toEqual([1, 2, 3, 4, 5]);
		expect(displaySizeName(DISPLAY_SIZE_DEFAULT)).toBe("Default");
	});

	it("Default is scale 1, so the list looks the same as before the setting", () => {
		expect(displaySizeScale(3)).toBe(1);
	});

	it("gets smaller below Default and bigger above it, in order", () => {
		const scales = DISPLAY_SIZE_STEPS.map((s) => s.scale);
		expect(scales).toEqual([...scales].sort((a, b) => a - b));
		expect(displaySizeScale(1)).toBeLessThan(1);
		expect(displaySizeScale(5)).toBeGreaterThan(1);
	});
});

describe("clampDisplaySize", () => {
	it("keeps values from 1 to 5", () => {
		expect(clampDisplaySize(1)).toBe(1);
		expect(clampDisplaySize(5)).toBe(5);
	});

	it("rounds and clamps numbers outside the range", () => {
		expect(clampDisplaySize(0)).toBe(1);
		expect(clampDisplaySize(9)).toBe(5);
		expect(clampDisplaySize(2.6)).toBe(3);
	});

	it("falls back to Default for anything that is not a number", () => {
		expect(clampDisplaySize(undefined)).toBe(DISPLAY_SIZE_DEFAULT);
		expect(clampDisplaySize("4")).toBe(DISPLAY_SIZE_DEFAULT);
		expect(clampDisplaySize(NaN)).toBe(DISPLAY_SIZE_DEFAULT);
	});
});

describe("displaySizeClass", () => {
	it("gives one class per step, and the class list covers all of them", () => {
		expect(displaySizeClass(2)).toBe("mobile-explorer-size-2");
		expect(displaySizeClass(99)).toBe("mobile-explorer-size-5");
		expect(DISPLAY_SIZE_CLASSES).toHaveLength(5);
		expect(DISPLAY_SIZE_CLASSES).toContain(displaySizeClass(4));
	});
});
