// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { TAG_CHIP_CLASS, TAG_LINE_CLASS, buildTagLine } from "../src/tagLine";

describe("buildTagLine (#60)", () => {
	it("returns null when there are no chips", () => {
		expect(buildTagLine([], window.document)).toBeNull();
	});

	it("puts every chip in one line of its own, in order", () => {
		const line = buildTagLine(["#msg", "#InMenu"], window.document);
		expect(line).not.toBeNull();
		expect(line!.className).toBe(TAG_LINE_CLASS);
		const chips = Array.from(line!.querySelectorAll(`.${TAG_CHIP_CLASS}`));
		expect(chips.map((c) => c.textContent)).toEqual(["#msg", "#InMenu"]);
	});

	it("keeps the tag text as plain text", () => {
		const line = buildTagLine(["<b>x</b>"], window.document);
		expect(line!.querySelector("b")).toBeNull();
		expect(line!.textContent).toBe("<b>x</b>");
	});
});
