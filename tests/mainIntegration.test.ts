// @vitest-environment jsdom
// Runs the real plugin class and settings tab against helpers/obsidian.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as fake from "./helpers/obsidian";
import MobileExplorerPlugin from "../src/main";

const { Vault, MarkdownView } = fake;

let vault: InstanceType<typeof Vault>;
let plugin: any;
let renamed: string[];
let active: any;
let tab: any;
let events: Map<string, (...a: any[]) => void>;

beforeEach(async () => {
	vi.useFakeTimers();
	vault = new Vault();
	vault.add("A/x.md");
	vault.add("B/y.md");
	vault.add("Untitled.md");
	renamed = [];
	active = null;
	events = new Map();
	const app = {
		vault,
		loadLocalStorage: () => null,
		saveLocalStorage: () => {},
		fileManager: { renameFile: async (_f: any, p: string) => void renamed.push(p) },
		workspace: {
			on: (name: string, cb: any) => (events.set(name, cb), {}),
			onLayoutReady: () => {},
			getLeavesOfType: () => (active ? [{ view: active }] : []),
			getActiveViewOfType: () => active,
		},
	};
	plugin = new (MobileExplorerPlugin as any)(app);
	plugin.data = { shortcuts: [{ folder: "A", icon: "star" }] };
	plugin.addSettingTab = (t: any) => (tab = t);
	await plugin.onload();
});
afterEach(() => vi.useRealTimers());

describe("shortcuts", () => {
	it("follow a renamed folder", async () => {
		vault.rename(vault.getAbstractFileByPath("A")!, "C");
		await vi.advanceTimersByTimeAsync(0);
		expect(plugin.settings.shortcuts[0].folder).toBe("C");
		expect(plugin.data.shortcuts[0].folder).toBe("C");
	});

	it("keep the new folder when the icon changes afterwards", async () => {
		const selects = () =>
			tab.containerEl.querySelectorAll('[data-name="Shortcut 1"] select');
		const change = async (i: number, value: string) => {
			const el = selects()[i] as HTMLSelectElement;
			el.value = value;
			el.dispatchEvent(new Event("change"));
			await vi.advanceTimersByTimeAsync(0);
		};
		tab.display();
		await change(0, "B");
		await change(1, "heart");
		expect(plugin.settings.shortcuts[0]).toEqual({ folder: "B", icon: "heart" });
	});
});

describe("auto-rename", () => {
	const type = (text: string, line: number) => {
		active = Object.assign(new MarkdownView(), {
			file: vault.getAbstractFileByPath("Untitled.md"),
			getMode: () => "source",
			editor: { getValue: () => text, getCursor: () => ({ line, ch: 0 }) },
		});
		events.get("editor-change")!(active.editor, active);
	};

	it("waits while the cursor is still on the heading line", async () => {
		type("# Meet", 0);
		await vi.advanceTimersByTimeAsync(10_000);
		expect(renamed).toEqual([]);
		type("# Meeting notes\n", 1);
		await vi.advanceTimersByTimeAsync(2_000);
		expect(renamed).toEqual(["Meeting notes.md"]);
	});

	it("renames once the note is left, without another edit", async () => {
		type("# Plan", 0);
		await vi.advanceTimersByTimeAsync(2_000);
		vault.files.set("Untitled.md", "# Plan");
		active = null;
		await vi.advanceTimersByTimeAsync(2_000);
		expect(renamed).toEqual(["Plan.md"]);
	});
});
