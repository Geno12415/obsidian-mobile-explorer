import { describe, expect, it } from "vitest";
import {
	manualRankFor,
	placeMoved,
	pruneManualOrders,
	rebaseManualOrders,
	setFolderOrder,
} from "../src/manualOrder";
import { sortEntries, type Entry, type SortOrder } from "../src/pins";

function file(path: string, extra: Partial<Entry> = {}): Entry {
	const name = path.split("/").pop()!;
	return { path, name, isFolder: false, mtime: 0, ctime: 0, ...extra };
}
function folder(path: string): Entry {
	return { ...file(path), isFolder: true };
}

const NONE = new Set<string>();

describe("placeMoved", () => {
	const list = ["a.md", "b.md", "c.md", "d.md"];

	it("moves one item before a target", () => {
		expect(placeMoved(list, ["d.md"], "b.md", false)).toEqual(["a.md", "d.md", "b.md", "c.md"]);
	});

	it("moves one item after a target", () => {
		expect(placeMoved(list, ["a.md"], "c.md", true)).toEqual(["b.md", "c.md", "a.md", "d.md"]);
	});

	it("moves an item to the very end and the very start", () => {
		expect(placeMoved(list, ["a.md"], "d.md", true)).toEqual(["b.md", "c.md", "d.md", "a.md"]);
		expect(placeMoved(list, ["d.md"], "a.md", false)).toEqual(["d.md", "a.md", "b.md", "c.md"]);
	});

	it("keeps the moved items in their visible order", () => {
		expect(placeMoved(list, ["c.md", "a.md"], "d.md", true)).toEqual(["b.md", "d.md", "a.md", "c.md"]);
	});

	it("changes nothing when dropped on one of the moved items", () => {
		expect(placeMoved(list, ["b.md"], "b.md", true)).toEqual(list);
	});

	it("changes nothing when the target is not in the list", () => {
		expect(placeMoved(list, ["a.md"], "gone.md", false)).toEqual(list);
	});

	it("does not mutate its input", () => {
		const copy = [...list];
		placeMoved(list, ["a.md"], "c.md", true);
		expect(list).toEqual(copy);
	});
});

describe("saved orders", () => {
	it("ranks saved paths by position and gives new paths no rank", () => {
		const rank = manualRankFor({ A: ["A/x.md", "A/y.md"] }, "A");
		expect(rank.get("A/x.md")).toBe(0);
		expect(rank.get("A/y.md")).toBe(1);
		expect(rank.has("A/new.md")).toBe(false);
	});

	it("has no ranks for a folder without a saved order", () => {
		expect(manualRankFor({}, "A").size).toBe(0);
	});

	it("stores a folder order without touching the others", () => {
		const before = { A: ["A/x.md"] };
		const after = setFolderOrder(before, "B", ["B/z.md"]);
		expect(after).toEqual({ A: ["A/x.md"], B: ["B/z.md"] });
		expect(before).toEqual({ A: ["A/x.md"] });
	});

	it("keeps a renamed note in its place and a renamed folder under its new key", () => {
		const orders = { A: ["A/x.md", "A/y.md"], "A/Sub": ["A/Sub/q.md"] };
		const next = rebaseManualOrders(orders, "A/Sub", "A/Renamed");
		expect(next).toEqual({ A: ["A/x.md", "A/y.md"], "A/Renamed": ["A/Renamed/q.md"] });
	});

	it("rebases a folder that is moved with its own saved order", () => {
		const orders = { A: ["A/x.md", "A/Sub"], "A/Sub": ["A/Sub/q.md"] };
		const next = rebaseManualOrders(orders, "A", "Z");
		expect(next).toEqual({ Z: ["Z/x.md", "Z/Sub"], "Z/Sub": ["Z/Sub/q.md"] });
	});

	it("does not rebase a sibling that only shares the start of its name", () => {
		const orders = { A: ["A/x.md"], AB: ["AB/y.md"] };
		expect(rebaseManualOrders(orders, "A", "Z")).toEqual({ Z: ["Z/x.md"], AB: ["AB/y.md"] });
	});

	it("returns the same object when a rename touches nothing", () => {
		const orders = { A: ["A/x.md"] };
		expect(rebaseManualOrders(orders, "Q", "R")).toBe(orders);
	});

	it("drops a deleted note from its folder's order", () => {
		const orders = { A: ["A/x.md", "A/y.md"] };
		expect(pruneManualOrders(orders, "A/x.md")).toEqual({ A: ["A/y.md"] });
	});

	it("drops a deleted folder, its own order, and its entries elsewhere", () => {
		const orders = { "/": ["A", "B.md"], A: ["A/x.md"], "A/Sub": ["A/Sub/q.md"], B: ["B/z.md"] };
		expect(pruneManualOrders(orders, "A")).toEqual({ "/": ["B.md"], B: ["B/z.md"] });
	});

	it("returns the same object when a delete touches nothing", () => {
		const orders = { A: ["A/x.md"] };
		expect(pruneManualOrders(orders, "Q.md")).toBe(orders);
	});
});

describe("manual sort in sortEntries", () => {
	const items = [
		file("alpha.md"),
		file("beta.md"),
		file("gamma.md"),
		folder("Folder"),
	];
	const rankFrom = (paths: string[]) => manualRankFor({ "/": paths }, "/");

	it("shows saved items in their saved order, folders still first", () => {
		const sorted = sortEntries(items, "manual", NONE, false, rankFrom(["gamma.md", "alpha.md", "beta.md"]));
		expect(sorted.map((e) => e.path)).toEqual(["Folder", "gamma.md", "alpha.md", "beta.md"]);
	});

	it("puts new items at the top, in name order, until they are moved", () => {
		const sorted = sortEntries(items, "manual", NONE, false, rankFrom(["gamma.md", "beta.md"]));
		expect(sorted.map((e) => e.path)).toEqual(["Folder", "alpha.md", "gamma.md", "beta.md"]);
	});

	it("falls back to name order with no saved order", () => {
		const sorted = sortEntries(items, "manual", NONE, false, undefined);
		expect(sorted.map((e) => e.path)).toEqual(["Folder", "alpha.md", "beta.md", "gamma.md"]);
	});

	it("keeps pinned notes first in their manual order", () => {
		const pinned = new Set(["gamma.md", "beta.md"]);
		const sorted = sortEntries(items, "manual", pinned, false, rankFrom(["alpha.md", "gamma.md", "beta.md"]));
		expect(sorted.map((e) => e.path)).toEqual(["Folder", "gamma.md", "beta.md", "alpha.md"]);
	});

	it("ignores the saved order for every other sort", () => {
		const rank = rankFrom(["gamma.md", "beta.md", "alpha.md"]);
		const orders: SortOrder[] = ["alphabetical", "alphabeticalReverse", "byType", "byTypeReverse"];
		for (const order of orders) {
			expect(sortEntries(items, order, NONE, false, rank).map((e) => e.path)).toEqual(
				sortEntries(items, order, NONE, false, undefined).map((e) => e.path)
			);
		}
	});
});
