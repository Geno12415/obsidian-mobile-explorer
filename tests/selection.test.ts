import { describe, expect, it } from "vitest";
import {
	allRowsSelected,
	dragActionZones,
	headerVariant,
	navigationKeepsSelection,
	selectionPinPlan,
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
	it("pins folders too when only folders are selected (1.0.87)", () => {
		expect(selectionPinPlan([folder("A"), folder("B")], new Set())).toEqual({
			action: "pin",
			paths: ["A", "B"],
		});
	});
	it("unpins folders when every selected folder is pinned (1.0.87)", () => {
		expect(selectionPinPlan([folder("A"), folder("B")], new Set(["A", "B"]))).toEqual({
			action: "unpin",
			paths: ["A", "B"],
		});
	});
	it("mixed selection pins only the unpinned folders and notes (1.0.87)", () => {
		expect(selectionPinPlan([folder("A"), file("a.md"), folder("B")], new Set(["A"]))).toEqual({
			action: "pin",
			paths: ["a.md", "B"],
		});
	});
	it("mixed selection unpins all when every folder and note is pinned (1.0.87)", () => {
		expect(selectionPinPlan([folder("A"), file("a.md")], new Set(["A", "a.md"]))).toEqual({
			action: "unpin",
			paths: ["A", "a.md"],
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

describe("header variant (#16, 1.0.84)", () => {
	it("is normal outside selection mode and outside a drag", () => {
		expect(headerVariant(false, false)).toBe("normal");
	});
	it("is the selection bar in selection mode", () => {
		expect(headerVariant(true, false)).toBe("selection");
	});
	it("keeps the normal header during a plain drag, so the left half does not change", () => {
		expect(headerVariant(false, true)).toBe("drag");
	});
	it("keeps the selection bar when a selection is dragged", () => {
		expect(headerVariant(true, true)).toBe("selection");
	});
});

describe("drag drop buttons (#16, 1.0.84)", () => {
	it("are pin, move and trash when the dragged set has notes or folders to pin", () => {
		expect(dragActionZones(true)).toEqual(["move", "pin", "trash"]);
	});
	it("have no pin button when nothing in the drag can be pinned", () => {
		expect(dragActionZones(false)).toEqual(["move", "trash"]);
	});
});

describe("navigation keeps selection (#16, 1.0.85)", () => {
	it("keeps the selection on a spring navigation during a drag", () => {
		expect(navigationKeepsSelection(true, true)).toBe(true);
	});
	it("clears the selection on a user navigation, even during a drag", () => {
		expect(navigationKeepsSelection(false, true)).toBe(false);
	});
	it("clears the selection on a user navigation outside a drag", () => {
		expect(navigationKeepsSelection(false, false)).toBe(false);
	});
	it("clears the selection on a spring outside a drag", () => {
		expect(navigationKeepsSelection(true, false)).toBe(false);
	});
});
