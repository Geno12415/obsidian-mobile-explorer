/**
 * Display size for the list rows (#28). One slider with five named steps.
 * The step sets one scale, and the row CSS multiplies its sizes by it: font,
 * row height, padding, the icons and the thumbnails all move together.
 * Header, menus and the grid cell size do not use it (see styles.css).
 * No Obsidian imports — unit-tested in tests/displaySize.test.ts.
 */

export interface DisplaySizeStep {
	/** Stored value and slider position, 1 (smallest) to 5 (largest). */
	value: number;
	/** Name shown under the slider. */
	name: string;
	/** Multiplier for the row sizes. Default is 1, so today's look is unchanged. */
	scale: number;
}

export const DISPLAY_SIZE_STEPS: readonly DisplaySizeStep[] = [
	{ value: 1, name: "Smallest", scale: 0.8 },
	{ value: 2, name: "Small", scale: 0.9 },
	{ value: 3, name: "Default", scale: 1 },
	{ value: 4, name: "Large", scale: 1.15 },
	{ value: 5, name: "Largest", scale: 1.3 },
];

export const DISPLAY_SIZE_DEFAULT = 3;
export const DISPLAY_SIZE_MIN = 1;
export const DISPLAY_SIZE_MAX = 5;

/** A whole number from 1 to 5; anything else falls back to Default. */
export function clampDisplaySize(value: unknown): number {
	const n = typeof value === "number" ? Math.round(value) : NaN;
	if (!Number.isFinite(n)) return DISPLAY_SIZE_DEFAULT;
	return Math.min(DISPLAY_SIZE_MAX, Math.max(DISPLAY_SIZE_MIN, n));
}

export function displaySizeStep(value: unknown): DisplaySizeStep {
	const v = clampDisplaySize(value);
	return DISPLAY_SIZE_STEPS[v - 1] ?? DISPLAY_SIZE_STEPS[DISPLAY_SIZE_DEFAULT - 1];
}

export function displaySizeName(value: unknown): string {
	return displaySizeStep(value).name;
}

export function displaySizeScale(value: unknown): number {
	return displaySizeStep(value).scale;
}

/** Class on the view root that sets the scale variable in styles.css. */
export function displaySizeClass(value: unknown): string {
	return `mobile-explorer-size-${clampDisplaySize(value)}`;
}

/** Every size class, so the old one can be removed when the setting changes. */
export const DISPLAY_SIZE_CLASSES: readonly string[] = DISPLAY_SIZE_STEPS.map(
	(s) => `mobile-explorer-size-${s.value}`
);
