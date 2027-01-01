import { describe, expect, it } from "vitest";
import {
	allRowsSelected,
	selectionPinPlan,
	showSelectionBar,
	type SelectionEntry,
} from "../src/selection";

const file = (path: string): SelectionEntry => ({ path, isFile: true });
const folder = (path: string): SelectionEntry => ({ path, isFile: false });

describe("selection pin plan (#6)", () => {
	it("is none for an empty selection", () => {
		expect(selectionPinPlan([], new Set())).toEqual({
			action: "none",
			paths: [],
		});
	});
	it("is none when only folders are selected", () => {
		expect(selectionPinPlan([folder("A"), folder("B")], new Set())).toEqual({
			action: "none",
			paths: [],
		});
	});
	it("pins every file when none is pinned", () => {
		expect(
			selectionPinPlan([file("a.md"), file("b.png")], new Set())
		).toEqual({ action: "pin", paths: ["a.md", "b.png"] });
	});
	it("pins only the files not pinned yet", () => {
		expect(
			selectionPinPlan(
				[file("a.md"), file("b.md"), file("c.md")],
				new Set(["b.md"])
			)
		).toEqual({ action: "pin", paths: ["a.md", "c.md"] });
	});
	it("unpins all when every selected file is pinned", () => {
		expect(
			selectionPinPlan([file("a.md"), file("b.md")], new Set(["a.md", "b.md"]))
		).toEqual({ action: "unpin", paths: ["a.md", "b.md"] });
	});
	it("ignores folders when deciding pin vs unpin", () => {
		expect(
			selectionPinPlan([folder("A"), file("a.md")], new Set(["a.md"]))
		).toEqual({ action: "unpin", paths: ["a.md"] });
		expect(
			selectionPinPlan([folder("A"), file("a.md")], new Set())
		).toEqual({ action: "pin", paths: ["a.md"] });
	});
});

describe("all rows selected (#6)", () => {
	it("is false when nothing is rendered", () => {
		expect(allRowsSelected([], new Set())).toBe(false);
	});
	it("is false when only some rows are selected", () => {
		expect(allRowsSelected(["a", "b"], new Set(["a"]))).toBe(false);
	});
	it("is true when every rendered row is selected", () => {
		expect(allRowsSelected(["a", "b"], new Set(["a", "b", "c"]))).toBe(true);
	});
});

describe("selection bar during a drag (#16)", () => {
	it("is not shown outside selection mode and outside a drag", () => {
		expect(showSelectionBar(false, false)).toBe(false);
	});
	it("is shown in selection mode", () => {
		expect(showSelectionBar(true, false)).toBe(true);
	});
	it("is shown during a drag, so the header buttons can take a drop", () => {
		expect(showSelectionBar(false, true)).toBe(true);
	});
	it("stays shown when a spring navigation leaves selection mode during a drag", () => {
		expect(showSelectionBar(true, true)).toBe(true);
	});
});
