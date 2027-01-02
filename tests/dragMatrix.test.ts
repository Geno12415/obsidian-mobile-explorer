// Test matrix for the touch drag (1.0.88, #16, msg 2066).
//
// There is no DOM test environment in this project (no jsdom or happy-dom),
// so the screen is modelled here in plain rectangles, in CSS px. The model
// uses the same pure rules as the view (dragZones.ts and dragGhost.ts) and
// the same order as View.findDropZoneAt:
//   1. a zone under the finger (buttons, back block, edge strip, with slop);
//   2. a folder row under the finger;
//   3. the zone the held note claims (largest overlap, trash by centre);
//   4. the list itself.
// The geometry of the header (56px bar, 36px buttons at the right) is the
// phone layout as the view builds it. What this cannot check is how the real
// page paints; that is the phone test list in docs/README.md.

import { describe, expect, it } from "vitest";
import {
	EDGE_STRIP_PX,
	HIT_SLOP_PX,
	dragZoneAction,
	edgeStripRect,
	inflateRect,
	pointInRect,
	zoneAt,
	ghostZoneAt,
	type DragZone,
	type ZoneHit,
	type ZoneRect,
} from "../src/dragZones";
import {
	GHOST_ROW_MAX_PX,
	GHOST_ROW_MAX_VW,
	GHOST_ROW_PAD_PX,
	GHOST_STACK_BOX_PX,
	ghostFitWidthPx,
	ghostPlan,
	ghostRowCapPx,
	ghostRowWidthPx,
	ghostTopPx,
} from "../src/dragGhost";

const VIEWS = [360, 412, 600] as const;
const VIEW_H = 640;
const HEADER_H = 56;
const BTN = 36;
const BTN_GAP = 2;
const BTN_RIGHT = 8;
const BTN_TOP = 10;
const BTN_BOTTOM = 46;
const GAP = 16;
const MARGIN = 8;
const LINE_PX = 16 * 1.3;
const GHOST_PAD_Y = 12;
const FOLDER_ROW = { top: 120, bottom: 168 };

interface State {
	label: string;
	/** A folder above the current one, so the back block and edge strip exist. */
	subfolder: boolean;
	/** Whether the Pin button is offered for the dragged items. */
	pin: boolean;
}

const STATES: readonly State[] = [
	{ label: "root, pin offered", subfolder: false, pin: true },
	{ label: "root, no pin", subfolder: false, pin: false },
	{ label: "subfolder, pin offered", subfolder: true, pin: true },
	{ label: "subfolder, no pin", subfolder: true, pin: false },
];

interface GhostSize {
	label: string;
	/** Ghost box, CSS px. */
	w: (vw: number) => number;
	h: number;
}

// Sizes come from the real helpers, so a change there shows up here.
const SIZES: readonly GhostSize[] = [
	{
		// "Short": one line, natural width 120px.
		label: "short title",
		w: (vw) => ghostFitWidthPx(120 - 2 * GHOST_ROW_PAD_PX, vw),
		h: Math.ceil(LINE_PX + GHOST_PAD_Y),
	},
	{
		// "Long": natural width beyond the cap, two lines.
		label: "long title",
		w: (vw) => ghostFitWidthPx(ghostRowCapPx(vw) - 20, vw),
		h: Math.ceil(2 * LINE_PX + GHOST_PAD_Y),
	},
	{
		// "Very long, no spaces": the cap, four lines.
		label: "very long unbroken title",
		w: (vw) => ghostRowWidthPx(2000, vw),
		h: Math.ceil(4 * LINE_PX + GHOST_PAD_Y),
	},
	{
		// "7 items" count bubble.
		label: "count bubble",
		w: () => 96,
		h: Math.ceil(LINE_PX + GHOST_PAD_Y),
	},
	{
		// Grid stack of several pictures.
		label: "multi-item stack",
		w: () => ghostPlan(["a", "b", "c", "d"]).boxPx,
		h: GHOST_STACK_BOX_PX,
	},
];

function mirror(rect: ZoneRect, vw: number): ZoneRect {
	return { left: vw - rect.right, top: rect.top, right: vw - rect.left, bottom: rect.bottom };
}

interface Screen {
	vw: number;
	rtl: boolean;
	state: State;
	/** Real button rectangles (not inflated), keyed by zone. */
	buttons: Partial<Record<DragZone, ZoneRect>>;
	/** Hit rectangles as the view gives them: inflated, the edge strip exact. */
	hits: ZoneHit[];
	/** The back block, when there is one. */
	back: ZoneRect | null;
	/** The left edge strip, when there is a parent to go to. */
	strip: ZoneRect | null;
	folder: ZoneRect;
}

/** The header and list of one screen. LTR is built first, then mirrored for RTL. */
function screenFor(vw: number, rtl: boolean, state: State): Screen {
	// Buttons from the right edge, in the order the view builds them:
	// move, pin (if offered), trash.
	const trash: ZoneRect = {
		left: vw - BTN_RIGHT - BTN,
		top: BTN_TOP,
		right: vw - BTN_RIGHT,
		bottom: BTN_BOTTOM,
	};
	const buttons: Partial<Record<DragZone, ZoneRect>> = { trash };
	let nextRight = trash.left - BTN_GAP;
	if (state.pin) {
		buttons.pin = { left: nextRight - BTN, top: BTN_TOP, right: nextRight, bottom: BTN_BOTTOM };
		nextRight = buttons.pin.left - BTN_GAP;
	}
	buttons.move = { left: nextRight - BTN, top: BTN_TOP, right: nextRight, bottom: BTN_BOTTOM };
	const back: ZoneRect | null = state.subfolder
		? { left: 0, top: 0, right: buttons.move.left - 4, bottom: HEADER_H }
		: null;
	const area: ZoneRect = { left: 0, top: HEADER_H, right: vw, bottom: VIEW_H };
	const strip = state.subfolder ? edgeStripRect(area, EDGE_STRIP_PX, false) : null;
	const folder: ZoneRect = { left: 16, top: FOLDER_ROW.top, right: vw - 16, bottom: FOLDER_ROW.bottom };

	const ltrButtons = buttons;
	const flip = <T extends ZoneRect>(r: T): ZoneRect => (rtl ? mirror(r, vw) : r);
	const mirroredButtons: Partial<Record<DragZone, ZoneRect>> = {};
	for (const zone of Object.keys(ltrButtons) as DragZone[]) {
		const r = ltrButtons[zone];
		if (r) mirroredButtons[zone] = flip(r);
	}
	const mBack = back ? flip(back) : null;
	const mStrip = strip && rtl ? edgeStripRect(area, EDGE_STRIP_PX, true) : strip;
	const mFolder = flip(folder);

	const hits: ZoneHit[] = [];
	for (const zone of Object.keys(mirroredButtons) as DragZone[]) {
		const r = mirroredButtons[zone];
		if (r) hits.push({ zone, rect: inflateRect(r, HIT_SLOP_PX) });
	}
	if (mBack) hits.push({ zone: "back", rect: inflateRect(mBack, HIT_SLOP_PX) });
	if (mStrip) hits.push({ zone: "edge", rect: mStrip });
	return { vw, rtl, state, buttons: mirroredButtons, hits, back: mBack, strip: mStrip, folder: mFolder };
}

/** Ghost box for a finger point, placed as updateTouchDrag places it. */
function ghostAt(screen: Screen, size: GhostSize, x: number, y: number): ZoneRect {
	const gw = size.w(screen.vw);
	const gh = size.h;
	let left = x - gw / 2;
	left = Math.max(MARGIN, Math.min(left, Math.max(MARGIN, screen.vw - gw - MARGIN)));
	const top = ghostTopPx(y, gh, VIEW_H, GAP, MARGIN);
	return { left, top, right: left + gw, bottom: top + gh };
}

/** The drop target under a finger, in the view's order. */
function targetAt(screen: Screen, size: GhostSize, x: number, y: number): string {
	const finger = zoneAt(x, y, screen.hits);
	if (finger !== "none") return finger;
	if (pointInRect(x, y, screen.folder)) return "folder";
	const zone = ghostZoneAt(ghostAt(screen, size, x, y), screen.hits, screen.rtl);
	if (zone !== "none") return zone;
	return "list";
}

/** A point on the left (or right in RTL) side of the list, in the edge band. */
const edgeX = (screen: Screen, inset: number) => (screen.rtl ? screen.vw - inset : inset);

describe("drag matrix: every zone, every ghost size, every state (1.0.88, #16)", () => {
	for (const vw of VIEWS) {
		for (const rtl of [false, true]) {
			for (const state of STATES) {
				const label = `${vw}px, ${rtl ? "RTL" : "LTR"}, ${state.label}`;

				it(`each header button is its own zone: ${label}`, () => {
					const screen = screenFor(vw, rtl, state);
					for (const size of SIZES) {
						for (const zone of Object.keys(screen.buttons) as DragZone[]) {
							const r = screen.buttons[zone];
							if (!r) continue;
							const x = (r.left + r.right) / 2;
							const y = (r.top + r.bottom) / 2;
							expect(targetAt(screen, size, x, y), `${zone} / ${size.label}`).toBe(zone);
							expect(dragZoneAction(zone), `action ${zone}`).toBe(zone);
						}
					}
				});

				it(`no pin button when pin is not offered: ${label}`, () => {
					const screen = screenFor(vw, rtl, state);
					expect(Boolean(screen.buttons.pin)).toBe(state.pin);
					expect(Boolean(screen.buttons.move)).toBe(true);
					expect(Boolean(screen.buttons.trash)).toBe(true);
				});

				it(`the back block exits up a folder only in a subfolder: ${label}`, () => {
					const screen = screenFor(vw, rtl, state);
					for (const size of SIZES) {
						if (state.subfolder && screen.back) {
							const r = screen.back;
							// A point on the back block, clear of the buttons.
							const x = rtl ? r.right - 12 : r.left + 12;
							const y = (r.top + r.bottom) / 2;
							const zone = targetAt(screen, size, x, y);
							expect(zone, `back / ${size.label}`).toBe("back");
							expect(dragZoneAction("back"), "back goes up").toBe("up");
						} else {
							expect(screen.back, "no back block at root").toBeNull();
						}
					}
				});

				it(`the left edge strip exits up a folder, or does nothing at root: ${label}`, () => {
					const screen = screenFor(vw, rtl, state);
					for (const size of SIZES) {
						const x = edgeX(screen, 20);
						const zone = targetAt(screen, size, x, 300);
						if (state.subfolder) {
							expect(zone, `strip / ${size.label}`).toBe("edge");
							expect(dragZoneAction("edge"), "edge goes up").toBe("up");
						} else {
							expect(zone, `root has no strip / ${size.label}`).toBe("list");
						}
					}
				});

				it(`a held note touching the left edge exits up in a subfolder: ${label}`, () => {
					const screen = screenFor(vw, rtl, state);
					for (const size of SIZES) {
						// Finger just past the strip; the ghost is pinned to the screen edge.
						const x = screen.rtl ? screen.vw - EDGE_STRIP_PX - 6 : EDGE_STRIP_PX + 6;
						const zone = targetAt(screen, size, x, 300);
						if (state.subfolder) {
							expect(zone, `edge touch / ${size.label}`).toBe("edge");
						} else {
							expect(zone, `root / ${size.label}`).not.toBe("edge");
						}
					}
				});

				it(`a held note in the middle of the list drops on the list: ${label}`, () => {
					const screen = screenFor(vw, rtl, state);
					for (const size of SIZES) {
						// Even a wide note that reaches a few px into the band must not exit.
						const zone = targetAt(screen, size, vw / 2, 400);
						expect(zone, `middle / ${size.label}`).toBe("list");
					}
				});

				it(`a folder row under the finger is the drop target: ${label}`, () => {
					const screen = screenFor(vw, rtl, state);
					for (const size of SIZES) {
						const x = (screen.folder.left + screen.folder.right) / 2;
						const y = (screen.folder.top + screen.folder.bottom) / 2;
						expect(targetAt(screen, size, x, y), `folder / ${size.label}`).toBe("folder");
					}
				});

				it(`the edge strip wins over a folder row under the finger: ${label}`, () => {
					const screen = screenFor(vw, rtl, state);
					if (!state.subfolder) return;
					for (const size of SIZES) {
						const zone = targetAt(screen, size, edgeX(screen, 24), (FOLDER_ROW.top + FOLDER_ROW.bottom) / 2);
						expect(zone, `strip over folder / ${size.label}`).toBe("edge");
					}
				});

				it(`no accidental Trash anywhere on the screen: ${label}`, () => {
					const screen = screenFor(vw, rtl, state);
					const trash = screen.buttons.trash;
					if (!trash) throw new Error("trash button missing");
					const trashSlop = inflateRect(trash, HIT_SLOP_PX);
					const bad: string[] = [];
					for (const size of SIZES) {
						for (let y = 0; y <= VIEW_H; y += 6) {
							for (let x = 0; x <= vw; x += 6) {
								if (targetAt(screen, size, x, y) !== "trash") continue;
								// Trash is allowed only when the finger is on the button.
								if (!pointInRect(x, y, trashSlop)) {
									bad.push(`${size.label} at ${x},${y}`);
								}
							}
						}
					}
					expect(bad.slice(0, 5), "trash without the finger on it").toEqual([]);
				});

				it(`the held note follows the finger up over the header buttons, and the finger still picks the button (1.0.95, #63): ${label}`, () => {
					const screen = screenFor(vw, rtl, state);
					const wrong: string[] = [];
					for (const size of SIZES) {
						for (let y = 0; y <= VIEW_H; y += 6) {
							for (let x = 0; x <= vw; x += 6) {
								// The ghost sits GAP above the finger; only the screen limits it.
								const want = Math.min(
									Math.max(y - size.h - GAP, MARGIN),
									Math.max(MARGIN, VIEW_H - size.h - MARGIN)
								);
								if (ghostAt(screen, size, x, y).top !== want) wrong.push(`${size.label} at ${x},${y}`);
							}
						}
					}
					expect(wrong.slice(0, 5), "ghost not following the finger").toEqual([]);
					for (const zone of Object.keys(screen.buttons) as DragZone[]) {
						const r = screen.buttons[zone];
						if (!r) continue;
						const cx = (r.left + r.right) / 2;
						const cy = (r.top + r.bottom) / 2;
						expect(targetAt(screen, SIZES[0], cx, cy), `finger on ${zone}`).toBe(zone);
					}
				});

				it(`the held note stays on screen and within the width cap: ${label}`, () => {
					const screen = screenFor(vw, rtl, state);
					const cap = Math.min(vw * GHOST_ROW_MAX_VW, GHOST_ROW_MAX_PX);
					for (const size of SIZES) {
						const w = size.w(vw);
						if (size.label.includes("stack") || size.label.includes("count")) {
							expect(w, size.label).toBeLessThanOrEqual(vw - 2 * MARGIN);
							continue;
						}
						expect(w, `${size.label} width`).toBeLessThanOrEqual(cap);
						for (const [x, y] of [[0, 0], [vw, VIEW_H], [vw / 2, 300], [20, 600], [vw - 20, 70]]) {
							const g = ghostAt(screen, size, x, y);
							expect(g.left, `left ${size.label}`).toBeGreaterThanOrEqual(MARGIN);
							expect(g.right, `right ${size.label}`).toBeLessThanOrEqual(vw - MARGIN);
							expect(g.top, `top ${size.label}`).toBeGreaterThanOrEqual(MARGIN);
							expect(g.bottom, `bottom ${size.label}`).toBeLessThanOrEqual(VIEW_H - MARGIN);
						}
					}
				});
			}
		}
	}
});
