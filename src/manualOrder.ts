// Pure logic for the Manual sort order (1.0.92). No Obsidian imports, so it
// can be unit-tested (tests/manualOrder.test.ts).
//
// The order is saved per folder: the key is the folder path ("/" for the
// vault root), the value is the list of item paths in the order the member
// set them. Items not in the list are new, and rank first until they are moved.

import { isPathAtOrUnder, rebasePath } from "./pins";

export type ManualOrders = Record<string, string[]>;

/** Path to saved position, for one folder. Empty when the folder has no saved order. */
export function manualRankFor(orders: ManualOrders, folderKey: string): Map<string, number> {
	const rank = new Map<string, number>();
	const list = orders[folderKey];
	if (!Array.isArray(list)) return rank;
	list.forEach((path, i) => {
		if (!rank.has(path)) rank.set(path, i);
	});
	return rank;
}

/**
 * The visible order of a folder after a drop. The moved items are taken out
 * of the list (keeping their own relative order) and put right before or right
 * after the target. A drop on one of the moved items changes nothing.
 */
export function placeMoved(
	visible: readonly string[],
	moving: readonly string[],
	target: string,
	after: boolean
): string[] {
	const moveSet = new Set(moving);
	if (moveSet.has(target)) return [...visible];
	const moved = visible.filter((p) => moveSet.has(p));
	const rest = visible.filter((p) => !moveSet.has(p));
	const at = rest.indexOf(target);
	if (at < 0 || moved.length === 0) return [...visible];
	const insertAt = after ? at + 1 : at;
	return [...rest.slice(0, insertAt), ...moved, ...rest.slice(insertAt)];
}

/** Store one folder's order. Returns a new object; the old one is not changed. */
export function setFolderOrder(orders: ManualOrders, folderKey: string, order: string[]): ManualOrders {
	return { ...orders, [folderKey]: [...order] };
}

/**
 * Renamed or moved items and folders keep their saved places: both the folder
 * keys and the item paths are rebased. Returns the same object when nothing matched.
 */
export function rebaseManualOrders(
	orders: ManualOrders,
	oldPath: string,
	newPath: string
): ManualOrders {
	const hit = (p: string) => isPathAtOrUnder(p, oldPath);
	const keys = Object.keys(orders);
	const touched = keys.some(
		(k) => hit(k) || orders[k].some((p) => hit(p))
	);
	if (!touched) return orders;
	const next: ManualOrders = {};
	for (const key of keys) {
		const newKey = hit(key) ? rebasePath(key, oldPath, newPath) : key;
		next[newKey] = orders[key].map((p) => (hit(p) ? rebasePath(p, oldPath, newPath) : p));
	}
	return next;
}

/**
 * A deleted item or folder drops out of every saved order, and a deleted
 * folder drops its own saved order. Returns the same object when nothing matched.
 */
export function pruneManualOrders(orders: ManualOrders, deletedPath: string): ManualOrders {
	const hit = (p: string) => isPathAtOrUnder(p, deletedPath);
	const touched = Object.keys(orders).some(
		(k) => hit(k) || orders[k].some((p) => hit(p))
	);
	if (!touched) return orders;
	const next: ManualOrders = {};
	for (const key of Object.keys(orders)) {
		if (hit(key)) continue;
		next[key] = orders[key].filter((p) => !hit(p));
	}
	return next;
}
