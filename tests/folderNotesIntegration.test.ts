// @vitest-environment jsdom
// Folder notes (#9) against the real MobileExplorerView and the stand-in in helpers/obsidian.ts.
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import * as fake from "./helpers/obsidian";
import { MobileExplorerView } from "../src/view";

const { Platform, notices, Vault } = fake;

let vault: InstanceType<typeof Vault>;
let settings: Record<string, unknown>;
let view: any;
let opened: string[];
let leaf: any;

const tick = () => vi.advanceTimersByTimeAsync(500);
const byPath = (p: string) => vault.getAbstractFileByPath(p)!;
const names = () =>
	[...view.listEl.querySelectorAll(".mobile-explorer-item-name")].map((e: any) => e.textContent);
const folderRow = (path: string) => view.itemEls.get(path) as HTMLElement;
const marker = (path: string) =>
	folderRow(path)?.querySelector(".mobile-explorer-item-folder-note") as HTMLElement | null;

async function open() {
	const app = {
		vault,
		fileManager: { trashFile: async () => {}, renameFile: async () => {} },
		workspace: {
			onLayoutReady: (cb: () => void) => cb(),
			getActiveFile: () => null,
			getLeaf: () => leaf,
			on: () => ({}),
			trigger: () => {},
		},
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

async function enter(path: string) {
	view.enterFolder(byPath(path));
	await tick();
}

beforeEach(async () => {
	vi.useFakeTimers();
	document.body.replaceChildren();
	notices.length = 0;
	Platform.isDesktop = false;
	vault = new Vault();
	// "Mid" holds a note named Mid.md, and it sorts second alphabetically.
	for (const p of ["Mid/Alpha.md", "Mid/Mid.md", "Mid/Zulu.md", "Plain/Other.md", "Plain/Plain Notes.md"]) {
		vault.add(p);
	}
	opened = [];
	leaf = { openFile: async (f: any) => void opened.push(f.path) };
	settings = { sortOrder: "alphabetical", showRecents: false, shortcuts: [], counterMode: "current" };
	await open();
});
afterEach(() => vi.useRealTimers());

describe("folder notes off (default)", () => {
	it("keeps the folder's note in its normal place and shows no marker", async () => {
		await enter("Mid");
		expect(names()).toEqual(["Alpha", "Mid", "Zulu"]);
		await enter("/");
		expect(marker("Mid")).toBeNull();
	});
});

describe("folder notes on", () => {
	beforeEach(async () => {
		settings.folderNotes = true;
		view.onSettingsChanged();
		await tick();
	});

	it("lists the folder's note first inside its folder", async () => {
		await enter("Mid");
		expect(names()).toEqual(["Mid", "Alpha", "Zulu"]);
	});

	it("leaves folders without a matching note in their usual order", async () => {
		await enter("Plain");
		expect(names()).toEqual(["Other", "Plain Notes"]);
	});

	it("shows a marker on the folder row only when the note exists", async () => {
		await enter("/");
		expect(marker("Mid")).not.toBeNull();
		expect(marker("Plain")).toBeNull();
	});

	it("tapping the marker opens the note and does not go into the folder", async () => {
		await enter("/");
		marker("Mid")!.click();
		await tick();
		expect(opened).toEqual(["Mid/Mid.md"]);
		expect(view.currentFolder.path).toBe("/");
	});

	it("tapping the folder row still goes into the folder", async () => {
		await enter("/");
		folderRow("Mid").click();
		await tick();
		expect(view.currentFolder.path).toBe("Mid");
		expect(opened).toEqual([]);
	});

	it("creates a missing folder note, opens it and lists it first", async () => {
		await enter("/");
		await view.createFolderNote(byPath("Plain"));
		await tick();
		expect(byPath("Plain/Plain.md")).toBeTruthy();
		expect(opened).toEqual(["Plain/Plain.md"]);
		await enter("Plain");
		expect(names()[0]).toBe("Plain");
	});

	it("never overwrites an existing folder note", async () => {
		await view.createFolderNote(byPath("Mid"));
		await tick();
		expect(opened).toEqual([]);
		expect(notices.length).toBeGreaterThan(0);
		expect(byPath("Mid/Mid.md")).toBeTruthy();
	});

	it("does not treat the root as a folder with a note", async () => {
		await enter("/");
		expect(view.folderNoteFile(vault.getRoot())).toBeNull();
	});
});
