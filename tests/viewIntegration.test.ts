// @vitest-environment jsdom
// Runs the real MobileExplorerView against the stand-in in helpers/obsidian.ts.
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import * as fake from "./helpers/obsidian";
import { MobileExplorerView } from "../src/view";
import { gridColumnsClass } from "../src/gridLayout";
import { loadVideoDuration } from "../src/videoDuration";

// The length read needs a real video player, which jsdom does not have. The
// stand-in gives every video "2:05" (a file named broken.mp4 gives nothing).
vi.mock("../src/videoDuration", async (importOriginal) => ({
	...(await importOriginal<typeof import("../src/videoDuration")>()),
	loadVideoDuration: vi.fn(async () => "2:05"),
}));

const { Menu, Modal, MarkdownView, TFile, TFolder, Vault, notices, Platform } = fake;

let vault: InstanceType<typeof Vault>;
let trashed: string[];
let failOn: string | null;
let settings: Record<string, unknown>;
let view: any;
// The one workspace leaf the new-note tests open notes into (#33).
let leaf: any;
// The editor-change listener the view registers on open (new-note title).
let editorChange: ((editor: any, info: any) => void) | null = null;
// Single items ask through Obsidian's own "Delete file" dialog. The mock keeps
// it open until a test answers, the way the real dialog waits for a click.
let prompted: string[];
let answerPending: ((ok: boolean) => Promise<void>) | null;

const tick = () => vi.advanceTimersByTimeAsync(500);

async function answerPrompt(ok: boolean) {
	const answer = answerPending!;
	answerPending = null;
	await answer(ok);
	await tick();
}

async function open() {
	const fileManager = {
		trashFile: async (f: any) => {
			if (f.path === failOn) throw new Error("locked");
			trashed.push(f.path);
			vault.remove(f);
		},
		renameFile: async () => {},
		promptForDeletion: (f: any) =>
			new Promise<boolean>((resolve) => {
				prompted.push(f.path);
				answerPending = async (ok: boolean) => {
					if (ok) await fileManager.trashFile(f);
					resolve(ok);
				};
			}),
	};
	const app = {
		vault,
		fileManager,
		workspace: { onLayoutReady: (cb: () => void) => cb(), getActiveFile: () => null, getLeaf: () => leaf, on: (name: string, cb: any) => { if (name === "editor-change") editorChange = cb; return {}; }, trigger: () => {} },
		metadataCache: { on: () => ({}), getFileCache: () => null },
	};
	const plugin = {
		settings,
		getHomeFolder: () => vault.getRoot(),
		pinnedSet: () => new Set<string>(),
		trackNewNote: () => {},
		isPinned: () => false,
		// Same as the plugin: store the folder's order, then redraw (1.0.92).
		setManualOrder: async (key: string, order: string[]) => {
			settings.manualOrder = { ...(settings.manualOrder as object), [key]: order };
			view.onSortChanged();
		},
	};
	view = new MobileExplorerView({ app } as any, plugin as any);
	await view.onOpen();
}

const $ = (sel: string) => view.contentEl.querySelector(sel) as HTMLElement | null;
const names = () =>
	[...view.listEl.querySelectorAll(".mobile-explorer-item-name")].map((e: any) => e.textContent);
const selected = () => [...view.selectedPaths].sort();
const byPath = (p: string) => vault.getAbstractFileByPath(p)!;
const icon = (id: string) => $(`.mobile-explorer-actions [data-icon="${id}"]`);
const trashButton = () => icon("trash-2")!;
const modalButton = (text: string) =>
	Array.from(Modal.open_[0]!.contentEl.querySelectorAll("button")).find((b) => b.textContent === text)!;

async function enter(path: string) {
	view.enterFolder(byPath(path));
	await tick();
}
async function select(path: string) {
	view.enterSelectionMode(byPath(path));
	await tick();
}
function touch(el: HTMLElement, type: string, x: number) {
	const e = new Event(type, { bubbles: true, cancelable: true }) as any;
	const t = { clientX: x, clientY: 100 };
	e.touches = type === "touchend" || type === "touchcancel" ? [] : [t];
	e.changedTouches = [t];
	el.dispatchEvent(e);
}
async function swipeBack(end: "touchend" | "touchcancel" = "touchend") {
	Object.defineProperty(view.wrapperEl, "clientWidth", { value: 400, configurable: true });
	touch(view.wrapperEl, "touchstart", 10);
	touch(view.wrapperEl, "touchmove", 60);
	touch(view.wrapperEl, "touchmove", 350);
	touch(view.wrapperEl, end, 350);
	await tick();
}

beforeEach(async () => {
	vi.useFakeTimers();
	document.body.replaceChildren();
	Modal.open_ = [];
	notices.length = 0;
	Platform.isDesktop = false;
	vault = new Vault();
	for (const p of ["A/secret1.md", "A/secret2.md", "A/Sub/deep.md", "visible.md"]) vault.add(p);
	trashed = [];
	prompted = [];
	answerPending = null;
	failOn = null;
	settings = { sortOrder: "alphabetical", showRecents: true, shortcuts: [], counterMode: "current" };
	await open();
});
afterEach(() => vi.useRealTimers());

describe("swipe back", () => {
	it("clears the selection and tracks the rows now on screen", async () => {
		await enter("A");
		await select("A/secret1.md");
		await swipeBack();
		expect(view.currentFolder.path).toBe("/");
		expect(selected()).toEqual([]);
		expect(view.selectionMode).toBe(false);
		expect([...view.itemEls.keys()].sort()).toEqual(["A", "visible.md"]);
	});

	it("Select all then delete never reaches the folder that was left", async () => {
		await enter("A");
		await swipeBack();
		await select("visible.md");
		icon("list-checks")!.click();
		expect(selected()).toEqual(["A", "visible.md"]);
		trashButton().click();
		modalButton("Delete").click();
		await tick();
		expect(trashed.sort()).toEqual(["A", "visible.md"]);
	});

	it("snaps back when the touch is cancelled", async () => {
		await enter("A");
		await swipeBack("touchcancel");
		expect(view.currentFolder.path).toBe("A");
		expect(view.wrapperEl.querySelectorAll(".mobile-explorer-list")).toHaveLength(1);
		expect(view.isAnimating).toBe(false);
	});
});

describe("delete while selecting", () => {
	it("a single item asks with Obsidian's dialog, and Cancel keeps everything", async () => {
		await select("visible.md");
		trashButton().click();
		expect(prompted).toEqual(["visible.md"]);
		expect(Modal.open_).toHaveLength(0);
		await answerPrompt(false);
		expect(trashed).toEqual([]);
		expect(selected()).toEqual(["visible.md"]);
	});

	it("a single folder uses the same dialog, then trashes and leaves the mode", async () => {
		await select("A");
		trashButton().click();
		expect(prompted).toEqual(["A"]);
		await answerPrompt(true);
		expect(trashed).toEqual(["A"]);
		expect(view.selectionMode).toBe(false);
		expect(names()).not.toContain("A");
	});

	it("several items show the count and what the folders hold; Cancel deletes nothing", async () => {
		await select("A");
		icon("list-checks")!.click();
		trashButton().click();
		expect(prompted).toEqual([]);
		expect(Modal.open_).toHaveLength(1);
		const text = Modal.open_[0]!.contentEl.textContent;
		expect(text).toContain("Includes 1 folder with 3 files inside.");
		expect(text).toContain("It will be moved to your Obsidian trash");
		modalButton("Cancel").click();
		await tick();
		expect(trashed).toEqual([]);
		expect(selected()).toEqual(["A", "visible.md"]);
	});

	it("the selection menu asks too, and closes the selection bar", async () => {
		await select("visible.md");
		view.showSelectionMenu(0, 0);
		Menu.last!.items.find((i: any) => i.title.startsWith("Delete")).click();
		expect(prompted).toEqual(["visible.md"]);
		expect(trashed).toEqual([]);
		await answerPrompt(true);
		expect(trashed).toEqual(["visible.md"]);
		expect($(".mobile-explorer-selection-done")).toBeNull();
	});

	it("keeps going after a failure and reports it", async () => {
		await select("A");
		icon("list-checks")!.click();
		failOn = "A";
		vi.spyOn(console, "error").mockImplementation(() => {});
		trashButton().click();
		modalButton("Delete").click();
		await tick();
		expect(trashed).toEqual(["visible.md"]);
		expect(notices).toContain("Moved 1 to trash, 1 failed");
		expect(view.selectionMode).toBe(false);
	});

	it("drops an item deleted elsewhere, so a new file is not pre-selected", async () => {
		await select("visible.md");
		view.toggleSelection(byPath("A"));
		vault.remove(byPath("visible.md"));
		await tick();
		expect(selected()).toEqual(["A"]);
		expect($(".mobile-explorer-title")!.textContent).toBe("1 selected");
	});

	it("follows a rename made elsewhere", async () => {
		await select("visible.md");
		vault.rename(byPath("visible.md"), "renamed.md");
		await tick();
		expect(selected()).toEqual(["renamed.md"]);
		expect(view.itemEls.get("renamed.md").classList.contains("is-selected")).toBe(true);
	});

	it("drops a selection left off screen when a drag with spring navigation ends", async () => {
		await enter("A");
		await select("A/secret1.md");
		view.beginDrag(byPath("A/secret1.md"));
		view.enterFolder(byPath("A/Sub"), true);
		await tick();
		expect(selected()).toEqual(["A/secret1.md"]); // kept during the drag
		view.endDrag();
		expect(selected()).toEqual([]);
		expect(view.selectionMode).toBe(false);
	});
});

describe("Recents", () => {
	async function openRecents() {
		const row = [...view.listEl.querySelectorAll(".mobile-explorer-item")].find((e: any) =>
			e.textContent.startsWith("Recents")
		) as HTMLElement;
		row.click();
		await tick();
	}
	const row = (name: string) =>
		[...view.listEl.querySelectorAll(".mobile-explorer-item")].find(
			(e: any) => e.querySelector(".mobile-explorer-item-name").textContent === name
		) as HTMLElement;

	it("highlights selected rows, and delete removes them from the list", async () => {
		await openRecents();
		await select("visible.md");
		expect(row("visible").classList.contains("is-selected")).toBe(true);
		row("deep").click(); // a tap toggles instead of opening
		expect(selected()).toEqual(["A/Sub/deep.md", "visible.md"]);
		expect(icon("list-checks")).toBeNull(); // still no Select all here
		trashButton().click();
		modalButton("Delete").click();
		await tick();
		expect(names().sort()).toEqual(["secret1", "secret2"]);
	});

	it("does not carry a folder selection into Recents", async () => {
		await select("visible.md");
		await openRecents();
		expect(selected()).toEqual([]);
		expect(view.selectionMode).toBe(false);
	});

	it("honours Hide attachments in the entry count and the list", async () => {
		vault.add("photo.png");
		settings.hideAttachments = true;
		view.renderList();
		expect($(".mobile-explorer-item-count")!.textContent).toBe("4");
		await openRecents();
		expect(names()).not.toContain("photo");
		expect(names()).toHaveLength(4);
	});
});

describe("duplicate", () => {
	it("makes a second copy at the vault root", async () => {
		await view.duplicateFile(byPath("visible.md"));
		await view.duplicateFile(byPath("visible.md"));
		expect(byPath("visible copy.md")).toBeInstanceOf(TFile);
		expect(byPath("visible copy 2.md")).toBeInstanceOf(TFile);
		expect(byPath("A")).toBeInstanceOf(TFolder);
	});
});

describe("Manual order drops (1.0.92)", () => {
	// A release on a row, the way a touch or mouse drag ends: the row under the
	// point is the one the insertion line is drawn on.
	async function dropBeside(from: string, target: string, after: boolean) {
		// jsdom gives every element a zero rectangle, so the finger would land in
		// every drop zone at once. Put the other zones off-screen and give the
		// view and the target row real positions, with the finger in the middle.
		const x = 150;
		const y = after ? 80 : 10;
		const row = view.itemEls.get(target) as HTMLElement;
		row.getBoundingClientRect = () => ({ top: 0, bottom: 100, left: 0, right: 300, width: 300, height: 100 }) as DOMRect;
		(view.containerEl as HTMLElement).getBoundingClientRect = () =>
			({ top: 0, bottom: 600, left: 0, right: 300, width: 300, height: 600 }) as DOMRect;
		const zones = Array.from(view.containerEl.querySelectorAll("[data-drag-zone]") as NodeListOf<HTMLElement>);
		zones.forEach((el) => {
			if (el === view.wrapperEl) return;
			el.getBoundingClientRect = () => ({ top: -900, bottom: -800, left: -900, right: -800, width: 100, height: 100 }) as DOMRect;
		});
		Object.defineProperty(document, "elementFromPoint", { value: () => row, configurable: true });
		view.beginDrag(byPath(from));
		view.lastDragPoint = { x, y };
		view.syncDropTarget(x, y);
		view.syncInsertLine(x, y);
		view.endTouchDrag(true);
		await tick();
	}
	const saved = (key: string) => (settings.manualOrder as Record<string, string[]>)[key];
	// Paths of the rows on screen, in order (Recents has no path and is skipped).
	const order = (): string[] => {
		const rows = Array.from(view.listEl.querySelectorAll(".mobile-explorer-item") as NodeListOf<HTMLElement>);
		const paths: string[] = [];
		for (const row of rows) {
			for (const [path, el] of view.itemEls as Map<string, HTMLElement>) {
				if (el === row) paths.push(path);
			}
		}
		return paths;
	};

	beforeEach(async () => {
		vault.add("b.md");
		vault.add("c.md");
		settings.sortOrder = "manual";
		settings.manualOrder = {};
		settings.showRecents = false;
		await open();
	});

	it("moves a note to the place it is dropped, and saves the folder's order", async () => {
		const before = order();
		expect(before).toEqual(["A", "b.md", "c.md", "visible.md"]);
		await dropBeside("visible.md", "b.md", false);
		expect(order()).toEqual(["A", "visible.md", "b.md", "c.md"]);
		expect(saved("/")).toEqual(["A", "visible.md", "b.md", "c.md"]);
	});

	it("drops after a row when released on its lower half", async () => {
		await dropBeside("b.md", "visible.md", true);
		expect(order()).toEqual(["A", "c.md", "visible.md", "b.md"]);
	});

	it("does nothing when released on the note being dragged", async () => {
		await dropBeside("c.md", "c.md", false);
		expect(settings.manualOrder).toEqual({});
		expect(order()).toEqual(["A", "b.md", "c.md", "visible.md"]);
	});

	it("puts a new note at the top until it is moved", async () => {
		await dropBeside("visible.md", "b.md", false);
		vault.add("new.md");
		await open();
		expect(order()).toEqual(["A", "new.md", "visible.md", "b.md", "c.md"]);
	});

	it("keeps the manual order when the view opens again", async () => {
		await dropBeside("c.md", "b.md", false);
		expect(order()).toEqual(["A", "c.md", "b.md", "visible.md"]);
		await open();
		expect(order()).toEqual(["A", "c.md", "b.md", "visible.md"]);
	});

	it("does nothing on a drop while another sort is active, and keeps the saved order", async () => {
		await dropBeside("visible.md", "b.md", false);
		settings.sortOrder = "alphabetical";
		view.onSortChanged();
		await tick();
		const stored = saved("/");
		await dropBeside("c.md", "visible.md", false);
		expect(saved("/")).toEqual(stored);
		expect(order()).toEqual(["A", "b.md", "c.md", "visible.md"]);
		settings.sortOrder = "manual";
		view.onSortChanged();
		await tick();
		expect(order()).toEqual(["A", "visible.md", "b.md", "c.md"]);
	});

	it("keeps each folder's order in its own key", async () => {
		await enter("A");
		await dropBeside("A/secret2.md", "A/secret1.md", false);
		expect(saved("A")).toEqual(["A/Sub", "A/secret2.md", "A/secret1.md"]);
		expect(saved("/")).toBeUndefined();
	});

	it("a drop on a folder row moves the note into it, not a reorder", async () => {
		await dropBeside("visible.md", "A", false);
		expect(settings.manualOrder).toEqual({});
	});
});

describe("New note opens with the keyboard (#33)", () => {
	beforeEach(() => {
		leaf = {
			view: null,
			opened: [] as { file: any; state: any }[],
			focused: 0,
			openFile: async (file: any, state: any) => {
				leaf.opened.push({ file, state });
				// An open markdown view, as Obsidian draws it, with its editor.
				leaf.view = Object.assign(Object.create(MarkdownView.prototype), {
					file,
					editor: { focus: () => void leaf.focused++ },
				});
			},
		};
		(vault as any).create = async (path: string) => vault.add(path);
	});

	it("asks the editor to take focus on open, and focuses it again on the next frame", async () => {
		icon("square-pen")!.click();
		await tick();
		expect(leaf.opened).toHaveLength(1);
		expect(leaf.opened[0].file.path).toBe("Untitled.md");
		expect(leaf.opened[0].state).toMatchObject({ active: true, eState: { focus: true } });
		expect(leaf.focused).toBe(1);
	});

	it("a plain tap on a row is never cancelled, so the screen can take focus", async () => {
		const row = view.listEl.querySelector(".mobile-explorer-item") as HTMLElement;
		const fire = (el: EventTarget, type: string) => {
			const e = new Event(type, { bubbles: true, cancelable: true }) as any;
			const t = { clientX: 100, clientY: 100 };
			e.touches = type === "touchend" ? [] : [t];
			e.changedTouches = [t];
			return el.dispatchEvent(e);
		};
		expect(fire(row, "touchstart")).toBe(true);
		expect(fire(row, "touchend")).toBe(true);
		expect(fire(document, "touchend")).toBe(true);
		expect(fire(document, "pointerup")).toBe(true);
		await tick();
	});
});

describe("Display size (#28)", () => {
	it("puts the chosen size class on the view, and moves it when the size changes", async () => {
		expect(view.contentEl.classList.contains("mobile-explorer-size-3")).toBe(true);
		settings.displaySize = 5;
		view.onSettingsChanged();
		await tick();
		expect(view.contentEl.classList.contains("mobile-explorer-size-5")).toBe(true);
		expect(view.contentEl.classList.contains("mobile-explorer-size-3")).toBe(false);
	});

	it("keeps the same rows and names at every size", async () => {
		const before = names();
		settings.displaySize = 1;
		view.onSettingsChanged();
		await tick();
		expect(names()).toEqual(before);
	});
});

describe("Header count line on its own row (1.0.94)", () => {
	const countLine = () => view.contentEl.querySelector(".mobile-explorer-count-line") as HTMLElement | null;

	it("puts the count under the title row, not inside it", () => {
		const line = countLine();
		expect(line).not.toBeNull();
		expect(line!.textContent).toMatch(/\d/);
		const header = view.contentEl.querySelector(".mobile-explorer-header") as HTMLElement;
		const titleRow = header.querySelector(".mobile-explorer-title-row") as HTMLElement;
		expect(line!.parentElement).toBe(header);
		expect(line!.previousElementSibling).toBe(titleRow);
		expect(titleRow.contains(line)).toBe(false);
	});

	it("keeps the count after the title row when the count is shown in a folder", async () => {
		settings.counterMode = "recursive";
		view.onSettingsChanged();
		await tick();
		expect(countLine()).not.toBeNull();
		expect(countLine()!.parentElement).toBe(view.contentEl.querySelector(".mobile-explorer-header"));
	});

	it("is left out when the counter is hidden", async () => {
		settings.counterMode = "hidden";
		view.onSettingsChanged();
		await tick();
		expect(countLine()).toBeNull();
	});
});

describe("Full Grid tiles: note text (#44, #45)", () => {
	// Reports every cell as on screen when it is watched, so the text loads.
	class VisibleObserver {
		constructor(private cb: (entries: any[]) => void) {}
		observe(el: Element) {
			this.cb([{ target: el, isIntersecting: true }]);
		}
		unobserve() {}
		disconnect() {}
	}
	let realObserver: unknown;
	beforeEach(() => {
		vault.files.set("A/secret1.md", "# Title\nsome text for the tile");
		realObserver = globalThis.IntersectionObserver;
		globalThis.IntersectionObserver = VisibleObserver as any;
	});
	afterEach(() => {
		globalThis.IntersectionObserver = realObserver as any;
	});

	it("shows the start of a note in its tile when note preview is on", async () => {
		settings.viewMode = "tiles";
		settings.showNotePreview = true;
		view.onSettingsChanged();
		await enter("A");
		const tile = [...view.contentEl.querySelectorAll(".mobile-explorer-grid-item")].find(
			(el: any) => el.querySelector(".mobile-explorer-grid-name")?.textContent === "secret1"
		) as HTMLElement;
		expect(tile).toBeTruthy();
		expect(tile.querySelector(".mobile-explorer-grid-excerpt")?.textContent).toContain("some text");
	});

	it("keeps the icon and name when note preview is off, or on level 3", async () => {
		settings.viewMode = "tiles";
		settings.showNotePreview = false;
		view.onSettingsChanged();
		await enter("A");
		expect(view.contentEl.querySelector(".mobile-explorer-grid-excerpt")).toBeNull();
		settings.showNotePreview = true;
		settings.thumbnailLevel = 3;
		view.onSettingsChanged();
		await enter("A");
		expect(view.contentEl.querySelector(".mobile-explorer-grid-excerpt")).toBeNull();
		expect(view.contentEl.querySelector(".mobile-explorer-grid-icon")).not.toBeNull();
	});
});

describe("Full Grid columns (#46)", () => {
	it("uses the Columns setting for tiles, and the display size does not change them", async () => {
		settings.viewMode = "tiles";
		settings.gridColumns = 5;
		view.onSettingsChanged();
		await enter("A");
		expect($(".mobile-explorer-grid")!.classList.contains(gridColumnsClass(5))).toBe(true);
		settings.displaySize = 1;
		view.onSettingsChanged();
		await tick();
		expect($(".mobile-explorer-grid")!.classList.contains(gridColumnsClass(5))).toBe(true);
		expect($(".mobile-explorer-grid-name")).not.toBeNull();
	});
});

describe("Full Grid tiles: tap, selection, long-press (#47)", () => {
	const tileNamed = (name: string) =>
		[...view.contentEl.querySelectorAll(".mobile-explorer-grid-item")].find(
			(el: any) => el.querySelector(".mobile-explorer-grid-name")?.textContent === name
		) as HTMLElement | undefined;
	beforeEach(async () => {
		settings.viewMode = "tiles";
		view.onSettingsChanged();
		await tick();
		Menu.last = null;
	});

	it("opens a file tile on tap and enters a folder tile on tap", async () => {
		const openFile = vi.spyOn(view, "openFile").mockImplementation(async () => {});
		const enter = vi.spyOn(view, "enterFolder");
		tileNamed("visible")!.click();
		await tick();
		expect(openFile).toHaveBeenCalledWith(byPath("visible.md"));
		tileNamed("A")!.click();
		await tick();
		expect(enter).toHaveBeenCalledWith(byPath("A"));
	});

	it("toggles a tile in selection mode and shows the check mark", async () => {
		view.enterSelectionMode(byPath("visible.md"));
		await tick();
		tileNamed("A")!.click();
		await tick();
		expect(selected()).toEqual(["A", "visible.md"]);
		expect(tileNamed("A")!.classList.contains("is-selected")).toBe(true);
		tileNamed("visible")!.click();
		await tick();
		expect(selected()).toEqual(["A"]);
	});

	it("opens the same menu on a long-press of a folder tile as on a row", async () => {
		const tile = tileNamed("A")!;
		touch(tile, "touchstart", 100);
		await vi.advanceTimersByTimeAsync(600);
		touch(tile, "touchend", 100);
		await tick();
		expect(Menu.last).not.toBeNull();
		expect(Menu.last!.items.length).toBeGreaterThan(0);
	});

	it("anchors a long-press menu to the top edge at the finger's x (menu never flips upward)", async () => {
		const tile = tileNamed("A")!;
		touch(tile, "touchstart", 100);
		await vi.advanceTimersByTimeAsync(600);
		touch(tile, "touchend", 100);
		await tick();
		expect(Menu.last!.position).toEqual({ x: 100, y: 0 });
	});
});

describe("Full Grid drag and drop (#48)", () => {
	const place = (el: HTMLElement, left: number, top: number, w: number, h: number) => {
		el.getBoundingClientRect = () =>
			({ top, bottom: top + h, left, right: left + w, width: w, height: h }) as DOMRect;
	};
	const tileNamed = (name: string) =>
		[...view.contentEl.querySelectorAll(".mobile-explorer-grid-item")].find(
			(el: any) => el.querySelector(".mobile-explorer-grid-name")?.textContent === name
		) as HTMLElement;
	const insertClasses = () =>
		[...view.contentEl.querySelectorAll(".is-insert-start, .is-insert-end")].map((el) => el.className);

	beforeEach(async () => {
		settings.viewMode = "tiles";
		settings.sortOrder = "manual";
		view.onSettingsChanged();
		await enter("A");
		// Every zone off-screen except the list itself, so the finger is over the list.
		(view.containerEl as HTMLElement).getBoundingClientRect = () =>
			({ top: 0, bottom: 600, left: 0, right: 300, width: 300, height: 600 }) as DOMRect;
		view.contentEl.querySelectorAll("[data-drag-zone]").forEach((el: HTMLElement) => {
			if (el === view.wrapperEl) return;
			place(el, -900, -900, 100, 100);
		});
		// Clear of the 64 px left-edge strip, which sends a drop to the previous folder.
		place(tileNamed("secret1"), 100, 0, 100, 100);
		place(tileNamed("secret2"), 210, 0, 90, 100);
	});

	// Drags secret2 and holds the finger over the given element at (x, y).
	function hover(over: HTMLElement, x: number, y: number) {
		Object.defineProperty(document, "elementFromPoint", { value: () => over, configurable: true });
		view.beginDrag(byPath("A/secret2.md"));
		view.lastDragPoint = { x, y };
		view.syncDropTarget(x, y);
		view.syncInsertLine(x, y);
	}

	it("draws a line on the right of a tile when the finger is on its right half", () => {
		hover(tileNamed("secret1"), 180, 50);
		expect(tileNamed("secret1").classList.contains("is-insert-end")).toBe(true);
		expect(tileNamed("secret1").classList.contains("is-insert-start")).toBe(false);
		expect((view as any).insertDrop).toEqual({ path: "A/secret1.md", after: true });
		expect(insertClasses()).toHaveLength(1);
	});

	it("draws a line on the left of a tile when the finger is on its left half", () => {
		hover(tileNamed("secret1"), 120, 50);
		expect(tileNamed("secret1").classList.contains("is-insert-start")).toBe(true);
		expect((view as any).insertDrop).toEqual({ path: "A/secret1.md", after: false });
		expect(insertClasses()).toHaveLength(1);
	});

	it("draws no line when a release would not reorder (not Manual order)", () => {
		settings.sortOrder = "name";
		hover(tileNamed("secret1"), 180, 50);
		expect(insertClasses()).toHaveLength(0);
	});

	it("draws nothing over empty space in the grid", () => {
		hover(view.contentEl.querySelector(".mobile-explorer-grid") as HTMLElement, 250, 500);
		expect(insertClasses()).toHaveLength(0);
	});

	it("a release on the left half of a tile puts the dragged file right before it in Manual order", () => {
		hover(tileNamed("secret1"), 120, 50);
		(view as any).dropOnList();
		const order = Object.values((settings.manualOrder ?? {}) as Record<string, string[]>)[0];
		expect(order.indexOf("A/secret2.md") + 1).toBe(order.indexOf("A/secret1.md"));
	});

	it("takes the line off when the drag ends", () => {
		hover(tileNamed("secret1"), 180, 50);
		expect(insertClasses()).toHaveLength(1);
		view.endTouchDrag(false);
		expect(insertClasses()).toHaveLength(0);
	});
});

describe("Full Grid selection: pin, trash, move (#49)", () => {
	beforeEach(async () => {
		settings.viewMode = "tiles";
		view.onSettingsChanged();
		await enter("A");
		Menu.last = null;
		(view as any).plugin.setPinnedMany = vi.fn(async () => {});
	});

	it("trash from a tile selection asks with Obsidian's dialog, and Delete trashes it and leaves the mode", async () => {
		view.enterSelectionMode(byPath("A/secret1.md"));
		await tick();
		trashButton().click();
		await tick();
		expect(prompted).toEqual(["A/secret1.md"]);
		await answerPrompt(true);
		expect(trashed).toEqual(["A/secret1.md"]);
		expect(view.selectionMode).toBe(false);
	});

	it("Cancel on the trash dialog keeps the tile and the selection", async () => {
		view.enterSelectionMode(byPath("A/secret1.md"));
		await tick();
		trashButton().click();
		await tick();
		await answerPrompt(false);
		expect(trashed).toEqual([]);
		expect(selected()).toEqual(["A/secret1.md"]);
	});

	it("pin from a tile selection pins that file and leaves the mode", async () => {
		view.enterSelectionMode(byPath("A/secret1.md"));
		await tick();
		icon("pin")!.click();
		await tick();
		expect((view as any).plugin.setPinnedMany).toHaveBeenCalledWith(["A/secret1.md"], true);
		expect(view.selectionMode).toBe(false);
	});

	it("move from a tile selection opens the move picker for that tile", async () => {
		const move = vi.spyOn(view, "promptMove").mockImplementation(() => {});
		view.enterSelectionMode(byPath("A/secret1.md"));
		await tick();
		icon("folder-input")!.click();
		await tick();
		expect(move).toHaveBeenCalledWith([byPath("A/secret1.md")]);
	});
});

describe("Full Grid sort and manual order (#51)", () => {
	const tileNames = () =>
		[...view.contentEl.querySelectorAll(".mobile-explorer-grid-item .mobile-explorer-grid-name")].map(
			(el: any) => el.textContent as string
		);
	const fileTiles = () => tileNames().filter((n) => n !== "Sub");
	beforeEach(async () => {
		settings.viewMode = "tiles";
		view.onSettingsChanged();
		await enter("A");
	});

	it("the Grid follows the sort: Z to A reverses the notes and folders stay first", async () => {
		expect(tileNames()[0]).toBe("Sub");
		expect(fileTiles()).toEqual(["secret1", "secret2"]);
		settings.sortOrder = "alphabeticalReverse";
		view.onSettingsChanged();
		await tick();
		expect(tileNames()[0]).toBe("Sub");
		expect(fileTiles()).toEqual(["secret2", "secret1"]);
	});

	it("manual order puts the notes in the saved order in the Grid", async () => {
		settings.sortOrder = "manual";
		settings.manualOrder = { A: ["A/secret2.md", "A/secret1.md"] };
		view.onSettingsChanged();
		await tick();
		expect(fileTiles()).toEqual(["secret2", "secret1"]);
	});

	it("the saved manual order comes back after another sort", async () => {
		settings.sortOrder = "manual";
		settings.manualOrder = { A: ["A/secret2.md", "A/secret1.md"] };
		view.onSettingsChanged();
		await tick();
		settings.sortOrder = "alphabetical";
		view.onSettingsChanged();
		await tick();
		expect(fileTiles()).toEqual(["secret1", "secret2"]);
		settings.sortOrder = "manual";
		view.onSettingsChanged();
		await tick();
		expect(fileTiles()).toEqual(["secret2", "secret1"]);
	});

	it("a dropped order is saved for the folder and shown at once", async () => {
		settings.sortOrder = "manual";
		view.onSettingsChanged();
		await tick();
		await (view as any).plugin.setManualOrder("A", ["A/secret2.md", "A/secret1.md"]);
		await tick();
		expect(fileTiles()).toEqual(["secret2", "secret1"]);
	});
});

describe("Full Grid video badge and duration (#53)", () => {
	// Reports every cell as on screen when it is watched, so the length loads.
	class VisibleObserver {
		constructor(private cb: (entries: any[]) => void) {}
		observe(el: Element) {
			this.cb([{ target: el, isIntersecting: true }]);
		}
		unobserve() {}
		disconnect() {}
	}
	let realObserver: unknown;
	beforeEach(() => {
		realObserver = globalThis.IntersectionObserver;
		globalThis.IntersectionObserver = VisibleObserver as any;
	});
	afterEach(() => {
		globalThis.IntersectionObserver = realObserver as any;
	});
	const tileOf = (name: string) =>
		[...view.contentEl.querySelectorAll(".mobile-explorer-grid-item")].find(
			(el: any) => el.querySelector(".mobile-explorer-grid-name")?.textContent === name
		) as HTMLElement | undefined;
	beforeEach(async () => {
		vault.add("A/clip.mp4");
		vault.add("A/broken.mp4");
		vi.mocked(loadVideoDuration).mockImplementation(async (file: any) =>
			file.path === "A/broken.mp4" ? "" : "2:05"
		);
		settings.viewMode = "tiles";
		view.onSettingsChanged();
		await enter("A");
		await tick();
	});

	it("a video tile gets the play badge and its length between the picture and the name", () => {
		const tile = tileOf("clip")!;
		expect(tile.classList.contains("is-file")).toBe(true);
		expect(tile.querySelector(".has-video-badge")).not.toBeNull();
		expect(tile.querySelector(".mobile-explorer-video-badge")).not.toBeNull();
		const length = tile.querySelector(".mobile-explorer-grid-duration");
		expect(length?.textContent).toBe("2:05");
		expect(length?.previousElementSibling?.classList.contains("mobile-explorer-grid-thumb")).toBe(true);
		expect(length?.nextElementSibling?.classList.contains("mobile-explorer-grid-name")).toBe(true);
	});

	it("a note tile has no badge and no length", () => {
		const note = tileOf("secret1")!;
		expect(note.querySelector(".mobile-explorer-video-badge")).toBeNull();
		expect(note.querySelector(".mobile-explorer-grid-duration")).toBeNull();
		expect(vi.mocked(loadVideoDuration).mock.calls.map((c: any) => c[0].path)).not.toContain("A/secret1.md");
	});

	it("a failed read leaves the video tile with its badge and no length", () => {
		const tile = tileOf("broken")!;
		expect(tile.querySelector(".mobile-explorer-video-badge")).not.toBeNull();
		expect(tile.querySelector(".mobile-explorer-grid-duration")).toBeNull();
	});

	it("the length is not added twice when the tile is drawn again", async () => {
		view.onSettingsChanged();
		await tick();
		const tile = tileOf("clip")!;
		expect(tile.querySelectorAll(".mobile-explorer-grid-duration")).toHaveLength(1);
	});
});

describe("Full Grid big folders and keyboard (#54, #55)", () => {
	it("draws a big folder in chunks, and ends with every tile (#54)", async () => {
		for (let i = 0; i < 130; i++) vault.add(`Big/f${i}.md`);
		settings.viewMode = "tiles";
		view.onSettingsChanged();
		view.enterFolder(byPath("Big"));
		// The first screens are there at once; the rest comes a chunk at a time.
		const early = view.contentEl.querySelectorAll(".mobile-explorer-grid-item").length;
		expect(early).toBeGreaterThan(0);
		expect(early).toBeLessThan(130);
		await tick();
		expect(view.contentEl.querySelectorAll(".mobile-explorer-grid-item")).toHaveLength(130);
		expect(view.itemEls.size).toBe(130);
	});

	it("stops the chunks of a grid that was drawn over by another folder (#54)", async () => {
		for (let i = 0; i < 130; i++) vault.add(`Big/f${i}.md`);
		settings.viewMode = "tiles";
		view.onSettingsChanged();
		view.setFolder(byPath("Big"));
		// The list is drawn over before the chunks are done.
		view.setFolder(byPath("A"));
		await tick();
		const names = [...view.contentEl.querySelectorAll(".mobile-explorer-grid-name")].map(
			(el: any) => el.textContent
		);
		expect(names.some((n: string) => n.startsWith("f"))).toBe(false);
		expect(names).toEqual(expect.arrayContaining(["secret1", "secret2", "Sub"]));
		// The old grid must not write its tiles into the live list's map.
		expect([...view.itemEls.keys()].some((p: string) => p.startsWith("Big/"))).toBe(false);
		expect(view.pendingGridPaths.size).toBe(0);
	});

	it("keeps a selected tile that is still waiting for its chunk (#54)", async () => {
		for (let i = 0; i < 130; i++) vault.add(`Big/f${i}.md`);
		settings.viewMode = "tiles";
		view.onSettingsChanged();
		view.enterFolder(byPath("Big"));
		view.selectedPaths.add("Big/f120.md");
		view.syncSelection();
		expect(view.selectedPaths.has("Big/f120.md")).toBe(true);
		await tick();
		const tile = [...view.contentEl.querySelectorAll(".mobile-explorer-grid-item")].find(
			(el: any) => el.querySelector(".mobile-explorer-grid-name")?.textContent === "f120"
		) as HTMLElement;
		expect(tile.classList.contains("is-selected")).toBe(true);
	});

	it("opens a file tile with Enter, and a folder tile with Space (#55)", async () => {
		settings.viewMode = "tiles";
		view.onSettingsChanged();
		const openSpy = vi.spyOn(view, "openFile");
		await enter("A");
		const file = [...view.contentEl.querySelectorAll(".mobile-explorer-grid-item")].find(
			(el: any) => el.querySelector(".mobile-explorer-grid-name")?.textContent === "secret1"
		) as HTMLElement;
		expect(file.tabIndex).toBe(0);
		expect(file.getAttribute("role")).toBe("button");
		file.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
		expect(openSpy).toHaveBeenCalledWith(expect.objectContaining({ path: "A/secret1.md" }));

		await enter("/");
		const folder = [...view.contentEl.querySelectorAll(".mobile-explorer-grid-item")].find(
			(el: any) => el.querySelector(".mobile-explorer-grid-name")?.textContent === "A"
		) as HTMLElement;
		folder.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
		await tick();
		expect(view.currentFolder.path).toBe("A");
	});

	it("ignores other keys on a grid cell (#55)", async () => {
		settings.viewMode = "tiles";
		view.onSettingsChanged();
		const openSpy = vi.spyOn(view, "openFile");
		await enter("A");
		const file = view.contentEl.querySelector(".mobile-explorer-grid-item") as HTMLElement;
		file.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true }));
		expect(openSpy).not.toHaveBeenCalled();
	});

	it("swipes back from a folder shown as tiles (#55)", async () => {
		settings.viewMode = "tiles";
		view.onSettingsChanged();
		await enter("A");
		await swipeBack();
		expect(view.currentFolder.path).toBe("/");
	});

	it("uses logical edges for the check mark and pin in tiles (#55)", async () => {
		const { readFileSync } = await import("node:fs");
		const { resolve } = await import("node:path");
		const css = readFileSync(resolve(__dirname, "../styles.css"), "utf8");
		const rule = (selector: string) => {
			const start = css.indexOf(`${selector} {`);
			expect(start).toBeGreaterThan(-1);
			return css.slice(start, css.indexOf("}", start));
		};
		expect(rule(".mobile-explorer-grid-check")).toContain("inset-inline-start: 4px");
		expect(rule(".mobile-explorer-grid-check")).not.toMatch(/\bleft:/);
		expect(rule(".mobile-explorer-grid-item > .mobile-explorer-item-pin")).toContain(
			"inset-inline-end: 4px"
		);
		expect(rule(".mobile-explorer-grid-item > .mobile-explorer-item-pin")).not.toMatch(/\bright:/);
	});
});

describe("Pictures in the list order (#50)", () => {
	// Lists the blocks of the live list in order: a note card shows its names,
	// a grid block shows "grid" and its names, a section label shows its text.
	function blocks(): string[] {
		const out: string[] = [];
		for (const child of Array.from(view.listEl.children) as HTMLElement[]) {
			if (child.classList.contains("mobile-explorer-grid")) {
				const names = Array.from(child.querySelectorAll(".mobile-explorer-grid-name")).map((el) => el.textContent);
				out.push(`grid:${names.join(",")}`);
				continue;
			}
			const label = child.querySelector(".mobile-explorer-section-label")?.textContent;
			const rows = Array.from(child.querySelectorAll(".mobile-explorer-item-name")).map((el) => el.textContent);
			out.push(`${label ? `[${label}] ` : ""}${rows.join(",")}`);
		}
		return out;
	}
	beforeEach(() => {
		for (const p of ["Pics/a.md", "Pics/b.png", "Pics/c.png", "Pics/d.md"]) vault.add(p);
		settings.viewMode = "grid";
	});

	it("keeps the pictures at the end by default (off)", async () => {
		view.onSettingsChanged();
		await enter("Pics");
		expect(blocks()).toEqual(["a,d", "grid:b,c"]);
	});

	it("puts the pictures between the notes in sort order when on", async () => {
		settings.pictureGridInOrder = true;
		view.onSettingsChanged();
		await enter("Pics");
		expect(blocks()).toEqual(["a", "grid:b,c", "d"]);
	});

	it("labels only the first note card when a folder is above", async () => {
		vault.add("Pics/Sub/");
		settings.pictureGridInOrder = true;
		view.onSettingsChanged();
		await enter("Pics");
		expect(blocks()[0]).toContain("[Folders]");
		expect(blocks().slice(1)).toEqual(["[Notes] a", "grid:b,c", "d"]);
	});

	it("follows the sort order across the pictures", async () => {
		settings.pictureGridInOrder = true;
		settings.sortOrder = "alphabeticalReverse";
		view.onSettingsChanged();
		view.setFolder(byPath("Pics"));
		await tick();
		expect(blocks()).toEqual(["d", "grid:c,b", "a"]);
	});

	it("does not change the list or the tiles view", async () => {
		settings.pictureGridInOrder = true;
		settings.viewMode = "list";
		view.onSettingsChanged();
		await enter("Pics");
		expect(view.contentEl.querySelector(".mobile-explorer-grid")).toBeNull();
		expect(names()).toEqual(expect.arrayContaining(["a", "b", "c", "d"]));
		settings.viewMode = "tiles";
		view.onSettingsChanged();
		await enter("/");
		await enter("Pics");
		expect(view.contentEl.querySelectorAll(".mobile-explorer-grid-item")).toHaveLength(4);
	});

	it("redraws when the setting changes", async () => {
		view.onSettingsChanged();
		await enter("Pics");
		expect(blocks()).toEqual(["a,d", "grid:b,c"]);
		settings.pictureGridInOrder = true;
		view.onSettingsChanged();
		await tick();
		expect(blocks()).toEqual(["a", "grid:b,c", "d"]);
	});

	it("keeps the setting off by default in the plugin code", async () => {
		const { readFileSync } = await import("node:fs");
		const { resolve } = await import("node:path");
		const src = readFileSync(resolve(__dirname, "../src/main.ts"), "utf8");
		expect(src).toContain("pictureGridInOrder: false,");
		expect(src).toContain('if (typeof this.settings.pictureGridInOrder !== "boolean") this.settings.pictureGridInOrder = false;');
	});
});

describe("Full Grid picture fallback (#56)", () => {
	beforeEach(() => {
		vault.add("A/photo.png");
		vault.add("A/paper.pdf");
	});

	it("keeps the type icon on a picture tile when no picture is made, and never gives a PDF one", async () => {
		settings.viewMode = "tiles";
		settings.thumbnailLevel = 2;
		view.onSettingsChanged();
		await enter("A");
		const tileFor = (name: string) =>
			[...view.contentEl.querySelectorAll(".mobile-explorer-grid-item")].find(
				(el: any) => el.querySelector(".mobile-explorer-grid-name")?.textContent === name
			) as HTMLElement | undefined;
		const photo = tileFor("photo");
		expect(photo).toBeTruthy();
		expect(photo!.querySelector(".mobile-explorer-grid-icon")).not.toBeNull();
		expect(photo!.querySelector(".mobile-explorer-grid-image")).toBeNull();
		const paper = tileFor("paper");
		expect(paper).toBeTruthy();
		expect(paper!.querySelector(".mobile-explorer-grid-image")).toBeNull();
		expect(paper!.querySelector(".mobile-explorer-grid-icon")).not.toBeNull();
	});
});

describe("New note caret and title capital (new-note request)", () => {
	beforeEach(() => {
		settings.newNoteTitles = true;
		leaf = {
			view: null,
			text: "",
			opened: [] as { file: any; state: any }[],
			cursor: null as any,
			focused: 0,
			openFile: async (file: any, state: any) => {
				leaf.opened.push({ file, state });
				leaf.view = Object.assign(Object.create(MarkdownView.prototype), {
					file,
					editor: {
						focus: () => void leaf.focused++,
						setCursor: (p: any) => {
							leaf.cursor = p;
						},
						getLine: (n: number) => leaf.text.split("\n")[n],
						replaceRange: (text: string, from: any, to: any) => {
							const lines = leaf.text.split("\n");
							const l = lines[from.line];
							lines[from.line] = l.slice(0, from.ch) + text + l.slice(to.ch);
							leaf.text = lines.join("\n");
						},
						lineCount: () => leaf.text.split("\n").length,
						cm: { composing: false },
					},
				});
			},
		};
		(vault as any).create = async (path: string, data: string) => {
			leaf.text = data;
			return vault.add(path);
		};
	});

	// Types text at the end of the title line, then reports the change the way
	// Obsidian does.
	const typeTitle = (text: string) => {
		const lines = leaf.text.split("\n");
		lines[3] = lines[3] + text;
		leaf.text = lines.join("\n");
		editorChange!(leaf.view.editor, leaf.view);
	};

	// Pastes text at the caret the way the editor does: the text goes in where
	// the caret is, line breaks included, then the change is reported.
	const pasteAtCaret = (text: string) => {
		const c = leaf.cursor;
		const lines = leaf.text.split("\n");
		const old = lines[c.line];
		const tail = old.slice(c.ch);
		const pieces = (old.slice(0, c.ch) + text + tail).split("\n");
		lines.splice(c.line, 1, ...pieces);
		leaf.text = lines.join("\n");
		leaf.cursor = {
			line: c.line + pieces.length - 1,
			ch: pieces[pieces.length - 1].length - tail.length,
		};
		editorChange!(leaf.view.editor, leaf.view);
	};

	// The first block is intact: "---", the created line, and "---" alone on
	// its own line. A broken closing fence is what turns the note red.
	const frontmatterIntact = (lines: string[]) =>
		lines[0] === "---" &&
		/^created: \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(lines[1]) &&
		lines[2] === "---";

	it("puts the caret right after the # of the empty title", async () => {
		icon("square-pen")!.click();
		await tick();
		expect(leaf.text.split("\n")[3]).toBe("# ");
		expect(leaf.opened[0].state.eState).toMatchObject({
			focus: true,
			cursor: { from: { line: 3, ch: 2 }, to: { line: 3, ch: 2 } },
		});
		expect(leaf.cursor).toEqual({ line: 3, ch: 2 });
	});

	it("capitalises the first typed letter, then leaves the title alone", async () => {
		icon("square-pen")!.click();
		await tick();
		typeTitle("h");
		expect(leaf.text.split("\n")[3]).toBe("# H");
		typeTitle("ello");
		expect(leaf.text.split("\n")[3]).toBe("# Hello");
	});

	it("waits for the keyboard to finish composing before changing the letter", async () => {
		icon("square-pen")!.click();
		await tick();
		leaf.view.editor.cm.composing = true;
		typeTitle("h");
		expect(leaf.text.split("\n")[3]).toBe("# h");
		leaf.view.editor.cm.composing = false;
		editorChange!(leaf.view.editor, leaf.view);
		expect(leaf.text.split("\n")[3]).toBe("# H");
	});

	it("never changes Arabic or other text without case", async () => {
		icon("square-pen")!.click();
		await tick();
		typeTitle("م");
		typeTitle("a");
		expect(leaf.text.split("\n")[3]).toBe("# مa");
	});

	it("keeps the frontmatter and the pasted text when multi-line Arabic with --- and # lines is pasted next to the #", async () => {
		icon("square-pen")!.click();
		await tick();
		const pasted = ["## القالب", "", "1. مرحبا بالعالم", "---", "# عنوان تاني", "- [ ] بند"];
		pasteAtCaret(pasted.join("\n"));
		const lines = leaf.text.split("\n");
		expect(frontmatterIntact(lines)).toBe(true);
		expect(lines[3]).toBe("# ## القالب");
		expect(lines.slice(4, 4 + pasted.length - 1)).toEqual(pasted.slice(1));
	});

	it("does not capitalise a pasted Latin title or change any pasted line", async () => {
		icon("square-pen")!.click();
		await tick();
		const pasted = ["english title", "---", "# heading", "body"];
		pasteAtCaret(pasted.join("\n"));
		const lines = leaf.text.split("\n");
		expect(frontmatterIntact(lines)).toBe(true);
		expect(lines.slice(3, 3 + pasted.length)).toEqual(["# english title", "---", "# heading", "body"]);
	});

	it("keeps a single-line Arabic paste after the # as typed", async () => {
		icon("square-pen")!.click();
		await tick();
		pasteAtCaret("مرحبا");
		const lines = leaf.text.split("\n");
		expect(frontmatterIntact(lines)).toBe(true);
		expect(lines[3]).toBe("# مرحبا");
	});

	it("keeps the title and the --- lines of a paste that ends with a lone fence", async () => {
		icon("square-pen")!.click();
		await tick();
		pasteAtCaret("x\n---\n---");
		const lines = leaf.text.split("\n");
		expect(frontmatterIntact(lines)).toBe(true);
		expect(lines[3]).toBe("# x");
	});
});

describe("drag card follows the finger up over the header (1.0.95, #63)", () => {
	// The 1.0.90 to 1.0.94 ghost stopped just under the header buttons row, so
	// a finger above that line left the card stuck there. The card must sit a
	// fixed 16 px above the finger wherever the finger is, and auto-scroll must
	// still run at the list edges.
	// jsdom has no Range.getClientRects, which the ghost's text measure uses.
	// An empty list is enough here: the ghost width is not under test.
	const hadRangeRects = "getClientRects" in Range.prototype;
	beforeEach(() => {
		if (!hadRangeRects) {
			(Range.prototype as any).getClientRects = () => [];
		}
	});
	afterEach(() => {
		if (!hadRangeRects) delete (Range.prototype as any).getClientRects;
	});

	it("places the card 16 px above the finger, not at the buttons row, when the finger is above the list top", () => {
		const v = view as any;
		const row = v.headerEl.querySelector(".mobile-explorer-title-row") as HTMLElement;
		expect(row).not.toBeNull();
		// Buttons row ends at y=90 on a phone, as in the screenshot.
		row.getBoundingClientRect = () => ({ top: 10, bottom: 90, left: 0, right: 360, width: 360, height: 80 }) as DOMRect;
		v.beginTouchDrag(byPath("visible.md"));
		const ghost = v.touchGhostEl as HTMLElement;
		const gh = v.touchGhostHeight as number;
		expect(ghost).toBeTruthy();

		v.applyTouchDrag(180, 120);
		expect(ghost.style.top).toBe(`${120 - gh - 16}px`);
		v.applyTouchDrag(180, 100);
		expect(ghost.style.top).toBe(`${100 - gh - 16}px`);
		// Still on screen: a finger at the very top keeps the card at the margin.
		v.applyTouchDrag(180, 0);
		expect(ghost.style.top).toBe("8px");

		v.endTouchDrag(false);
	});

	it("keeps auto-scroll at the list's top and bottom edges and not in the middle", () => {
		const v = view as any;
		(view.listEl as HTMLElement).getBoundingClientRect = () =>
			({ top: 100, bottom: 600, left: 0, right: 360, width: 360, height: 500 }) as DOMRect;
		v.beginTouchDrag(byPath("visible.md"));

		v.applyTouchDrag(180, 120);
		expect(v.touchScrollSpeed).toBe(-10);
		v.applyTouchDrag(180, 300);
		expect(v.touchScrollSpeed).toBe(0);
		v.applyTouchDrag(180, 580);
		expect(v.touchScrollSpeed).toBe(10);

		v.endTouchDrag(false);
	});
});
