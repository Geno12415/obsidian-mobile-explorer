/**
 * Tag chips on their own line in a list row (#60). They used to sit on the
 * same line as the date and size, so a long tag wrapped under the meta text.
 * Now the chips get a full-width line under the meta text. No Obsidian
 * imports: the view passes the row's document in, so this runs under vitest.
 */

export const TAG_LINE_CLASS = "mobile-explorer-item-tags";
export const TAG_CHIP_CLASS = "mobile-explorer-item-tag";

/** The chip line for a row, or null when there are no chips to show. */
export function buildTagLine(chips: string[], doc: Document): HTMLElement | null {
	if (chips.length === 0) return null;
	const line = doc.createElement("div");
	line.className = TAG_LINE_CLASS;
	for (const tag of chips) {
		const chip = doc.createElement("span");
		chip.className = TAG_CHIP_CLASS;
		chip.textContent = tag;
		line.appendChild(chip);
	}
	return line;
}
