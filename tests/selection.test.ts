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
	it("shows the selection bar when not in selection mode", () => {
		expect(showSelectionBar(false, 0, true)).toBe(false);
	});
	it("shows the selection bar in selection mode with no drag", () => {
		expect(showSelectionBar(true, 0, true)).toBe(true);
	});
	it("hides it while dragging when a back target exists", () => {
		expect(showSelectionBar(true, 4, true)).toBe(false);
	});
	it("keeps it while dragging when there is no back target (vault root)", () => {
		expect(showSelectionBar(true, 4, false)).toBe(true);
	});
});
