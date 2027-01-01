// Chunked drawing for big Grid folders (#54) and the run split for pictures in
// the list order (#50). Pure: no Obsidian imports, so these run under plain vitest.

/** Tiles drawn at once when a grid block opens: enough for the first screens. */
export const GRID_FIRST_CHUNK = 60;
/** Tiles drawn per frame after that, so scrolling and taps stay smooth. */
export const GRID_CHUNK_SIZE = 40;

/**
 * Index ranges [start, end) that cover `total` tiles. The first range is
 * `first` long (at most `total`), then ranges of `size`. Empty for no tiles.
 */
export function gridChunkRanges(
	total: number,
	first: number = GRID_FIRST_CHUNK,
	size: number = GRID_CHUNK_SIZE
): Array<[number, number]> {
	const ranges: Array<[number, number]> = [];
	if (!Number.isFinite(total) || total <= 0) return ranges;
	const count = Math.floor(total);
	const firstEnd = Math.min(count, Math.max(1, Math.floor(first)));
	ranges.push([0, firstEnd]);
	const step = Math.max(1, Math.floor(size));
	for (let start = firstEnd; start < count; start += step) {
		ranges.push([start, Math.min(count, start + step)]);
	}
	return ranges;
}

export interface SortRun<T> {
	/** True for a run of pictures (drawn as a grid block), false for note rows. */
	picture: boolean;
	items: T[];
}

/**
 * Split items (already in sort order) into runs of the same kind, keeping the
 * order. Used for "Pictures in the list order" (#50): each run of pictures is
 * one grid block between the note rows.
 */
export function sortRuns<T>(items: readonly T[], isPicture: (item: T) => boolean): SortRun<T>[] {
	const runs: SortRun<T>[] = [];
	for (const item of items) {
		const picture = isPicture(item);
		const last = runs[runs.length - 1];
		if (last && last.picture === picture) last.items.push(item);
		else runs.push({ picture, items: [item] });
	}
	return runs;
}
