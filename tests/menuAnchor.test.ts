import { describe, expect, it } from "vitest";
import { touchMenuAnchor } from "../src/menuAnchor";

describe("touchMenuAnchor (menu order stable on touch)", () => {
	it("always anchors to the top edge, whatever the finger's height", () => {
		expect(touchMenuAnchor(100, 400).y).toBe(0);
	});

	it("keeps the finger's x when it is inside the screen", () => {
		expect(touchMenuAnchor(120, 400)).toEqual({ x: 120, y: 0 });
	});

	it("keeps the x on screen at both edges", () => {
		expect(touchMenuAnchor(-20, 400)).toEqual({ x: 8, y: 0 });
		expect(touchMenuAnchor(999, 400)).toEqual({ x: 392, y: 0 });
	});

	it("gives the same answer for the same finger x every time", () => {
		expect(touchMenuAnchor(200, 400)).toEqual(touchMenuAnchor(200, 400));
	});
});
