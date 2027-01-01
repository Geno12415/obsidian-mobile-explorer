// @vitest-environment jsdom
// Runs the real MobileExplorerView against the stand-in in helpers/obsidian.ts.
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import * as fake from "./helpers/obsidian";
import { MobileExplorerView } from "../src/view";

const { Menu, Modal, TFile, TFolder, Vault, notices, Platform } = fake;

let vault: InstanceType<typeof Vault>;
let trashed: string[];
let failOn: string | null;
let settings: Record<string, unknown>;
let view: any;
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
		workspace: { onLayoutReady: (cb: () => void) => cb(), getActiveFile: () => null, on: () => ({}), trigger: () => {} },
		metadataCache: { on: () => ({}), getFileCache: () => null },
	};
	const plugin = {
		settings,
		getHomeFolder: () => vault.getRoot(),
		pinnedSet: () => new Set<string>(),
		isPinned: () => false,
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
