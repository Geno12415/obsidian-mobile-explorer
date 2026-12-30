import { describe, expect, it } from "vitest";
import { canMoveInto, type DragSource } from "../src/dropTarget";

const note = (path: string, parentPath: string): DragSource => ({
	path,
	parentPath,
	isFolder: false,
});
const folder = (path: string, parentPath: string): DragSource => ({
	path,
	parentPath,
	isFolder: true,
});

describe("canMoveInto", () => {
	it("allows moving a note from a subfolder up to its parent", () => {
		expect(canMoveInto([note("A/B/n.md", "A/B")], "A")).toBe(true);
	});

	it("allows moving up to the vault root", () => {
		expect(canMoveInto([note("A/n.md", "A")], "/")).toBe(true);
	});

	it("does nothing when every item is already in the target", () => {
		expect(canMoveInto([note("A/n.md", "A")], "A")).toBe(false);
	});

	it("does nothing without dragged items", () => {
		expect(canMoveInto([], "A")).toBe(false);
	});

	it("refuses a folder that is the target", () => {
		expect(canMoveInto([folder("A/B", "A")], "A/B")).toBe(false);
	});

	it("refuses a folder that contains the target", () => {
		expect(canMoveInto([folder("A", "/")], "A/B")).toBe(false);
	});

	it("does not confuse a sibling with a parent (prefix check)", () => {
		expect(canMoveInto([folder("A", "/")], "AB")).toBe(true);
	});

	it("allows a mixed selection when one item can move", () => {
		expect(
			canMoveInto([note("A/n.md", "A"), note("A/B/m.md", "A/B")], "A")
		).toBe(true);
	});
});
