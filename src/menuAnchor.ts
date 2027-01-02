/**
 * Where a context menu opened by a touch long-press is anchored.
 *
 * Obsidian places a menu below its anchor point and flips it upward when it
 * does not fit there. An upward menu shows its entries in the opposite order
 * on the phone, so the same menu looked different depending on where the
 * finger was. Anchoring every touch menu to the top edge of the screen means
 * there is always room below it: the menu always opens downward, in the same
 * order. The x position still follows the finger, kept inside the screen.
 */
export interface MenuAnchor {
	x: number;
	y: number;
}

export function touchMenuAnchor(fingerX: number, viewportWidth: number, margin = 8): MenuAnchor {
	const maxX = Math.max(margin, viewportWidth - margin);
	const x = Math.min(Math.max(fingerX, margin), maxX);
	return { x, y: 0 };
}
