/**
 * Thumbnail grid for a note row (#1): up to 4 small images in 2 columns,
 * floated to the end-side top corner by CSS. 1 image is one thumbnail, 2 sit
 * side by side, 3 are 2 on top and 1 below, 4 form a 2x2 grid.
 */
export const THUMB_GRID_MAX = 4;

/**
 * Build the grid from ready image URLs and put it first in `parent`, so the
 * name, excerpt and metadata flow around it. Returns null when there is
 * nothing to show.
 */
export function buildThumbGrid(
	parent: HTMLElement,
	sources: string[]
): HTMLElement | null {
	const shown = sources.slice(0, THUMB_GRID_MAX);
	if (shown.length === 0) return null;
	const doc = parent.ownerDocument;
	const grid = doc.createElement("div");
	grid.className = `mobile-explorer-item-thumbs mobile-explorer-item-thumbs-${shown.length}`;
	for (const src of shown) {
		const img = doc.createElement("img");
		img.className = "mobile-explorer-item-thumb";
		img.alt = "";
		// Fixed size so the row does not jump while images load.
		img.width = 36;
		img.height = 36;
		// getResourcePath carries the image mtime, so edits bust the WebView
		// cache; lazy loading keeps long lists light.
		img.loading = "lazy";
		img.decoding = "async";
		img.draggable = false;
		img.src = src;
		grid.appendChild(img);
	}
	parent.insertBefore(grid, parent.firstChild);
	return grid;
}
