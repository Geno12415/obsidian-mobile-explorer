// @ts-nocheck -- test double, typed loosely on purpose
// A small in-memory stand-in for the parts of "obsidian" the plugin uses, so
// view.ts and main.ts can run in jsdom. vitest.config.ts aliases "obsidian"
// to this file. It is not a model of the real app: it only covers what the
// integration tests need.

export class TAbstractFile {
	path = "";
	name = "";
	parent: TFolder | null = null;
}
export class TFile extends TAbstractFile {
	basename = "";
	extension = "";
	stat = { mtime: Date.now(), ctime: Date.now(), size: 10 };
}
export class TFolder extends TAbstractFile {
	children: TAbstractFile[] = [];
	isRoot() {
		return this.path === "/";
	}
}

class Events {
	private handlers = new Map<string, ((...a: any[]) => void)[]>();
	on(name: string, cb: (...a: any[]) => void) {
		this.handlers.set(name, [...(this.handlers.get(name) ?? []), cb]);
		return { name, cb };
	}
	trigger(name: string, ...args: unknown[]) {
		for (const cb of this.handlers.get(name) ?? []) cb(...args);
	}
}

export class Vault extends Events {
	root = Object.assign(new TFolder(), { path: "/", name: "" });
	files = new Map<string, string>();
	getRoot() {
		return this.root;
	}
	getName() {
		return "Vault";
	}
	getAbstractFileByPath(path: string): TAbstractFile | null {
		if (path === "/") return this.root;
		let node: TAbstractFile = this.root;
		// Like Obsidian, an unnormalised path ("//x") finds nothing.
		for (const part of path.split("/")) {
			const next: TAbstractFile | undefined =
				node instanceof TFolder
					? node.children.find((c) => c.name === part)
					: undefined;
			if (!next) return null;
			node = next;
		}
		return node;
	}
	getFileByPath(path: string) {
		const f = this.getAbstractFileByPath(path);
		return f instanceof TFile ? f : null;
	}
	/** Test helper: add "a/b.md" or the folder "a/b/", making parents. */
	add(path: string, mtime = Date.now()): TAbstractFile {
		const isFolder = path.endsWith("/");
		const parts = path.replace(/\/$/, "").split("/");
		let parent = this.root;
		parts.forEach((name, i) => {
			const full = parts.slice(0, i + 1).join("/");
			let node = parent.children.find((c) => c.name === name);
			if (!node) {
				if (i < parts.length - 1 || isFolder) {
					node = Object.assign(new TFolder(), { name, path: full, parent });
				} else {
					const dot = name.lastIndexOf(".");
					node = Object.assign(new TFile(), {
						name,
						path: full,
						parent,
						basename: name.slice(0, dot),
						extension: name.slice(dot + 1),
						stat: { mtime, ctime: mtime, size: 10 },
					});
				}
				parent.children.push(node);
			}
			if (node instanceof TFolder) parent = node;
		});
		return this.getAbstractFileByPath(parts.join("/"))!;
	}
	/** Test helper: remove and fire "delete", as the app does. */
	remove(file: TAbstractFile) {
		const parent = file.parent!;
		parent.children = parent.children.filter((c) => c !== file);
		file.parent = null;
		this.trigger("delete", file);
	}
	/** Test helper: rename in place (same parent) and fire "rename". */
	rename(file: TAbstractFile, newName: string) {
		const oldPath = file.path;
		const dir = file.parent!.isRoot() ? "" : file.parent!.path + "/";
		const move = (node: TAbstractFile, path: string) => {
			node.path = path;
			if (node instanceof TFolder)
				for (const c of node.children) move(c, `${path}/${c.name}`);
		};
		file.name = newName;
		if (file instanceof TFile) file.basename = newName.replace(/\.[^.]+$/, "");
		move(file, dir + newName);
		this.trigger("rename", file, oldPath);
	}
	/** Like the app: refuses to overwrite, and creates the file in the vault. */
	async create(path: string, data: string) {
		if (this.getAbstractFileByPath(path)) throw new Error("exists");
		const file = this.add(path) as TFile;
		this.files.set(path, data);
		return file;
	}
	async copy(file: TFile, path: string) {
		if (this.getAbstractFileByPath(path)) throw new Error("exists");
		if (path.startsWith("/")) throw new Error("bad path");
		return this.add(path);
	}
	async cachedRead(file: TFile) {
		return this.files.get(file.path) ?? "";
	}
	async read(file: TFile) {
		return this.cachedRead(file);
	}
}

export class Component {
	registerEvent() {}
	registerDomEvent(el: any, type: string, cb: any) {
		el.addEventListener(type, cb);
	}
	registerInterval(id: number) {
		return id;
	}
	register() {}
}
export class WorkspaceLeaf {
	app: any;
}
export class ItemView extends Component {
	app: any;
	containerEl: HTMLElement;
	contentEl: HTMLElement;
	constructor(leaf: WorkspaceLeaf) {
		super();
		this.app = leaf.app;
		this.containerEl = document.body.createDiv();
		this.contentEl = this.containerEl.createDiv();
	}
}
export class Plugin extends Component {
	app: any;
	manifest = { version: "test" };
	data: unknown = null;
	constructor(app?: any) {
		super();
		this.app = app;
	}
	async loadData() {
		return this.data;
	}
	async saveData(data: unknown) {
		this.data = JSON.parse(JSON.stringify(data));
	}
	addSettingTab() {}
	registerView() {}
	addCommand() {}
	registerMarkdownPostProcessor() {}
}

export const notices: string[] = [];
export class Notice {
	constructor(message: string) {
		notices.push(message);
	}
}

export class Modal {
	static open_: Modal[] = [];
	contentEl = document.createElement("div");
	titleEl = document.createElement("div");
	constructor(public app: any) {}
	setTitle(t: string) {
		this.titleEl.textContent = t;
		return this;
	}
	open() {
		Modal.open_.push(this);
		(this as any).onOpen?.();
	}
	close() {
		Modal.open_ = Modal.open_.filter((m) => m !== this);
		(this as any).onClose?.();
	}
}
export class FuzzySuggestModal<T> extends Modal {
	setPlaceholder() {}
}

class Button {
	buttonEl: HTMLButtonElement;
	constructor(parent: HTMLElement) {
		this.buttonEl = parent.createEl("button");
	}
	setButtonText(t: string) {
		this.buttonEl.textContent = t;
		return this;
	}
	setWarning() {
		return this;
	}
	setCta() {
		return this;
	}
	onClick(cb: () => void) {
		this.buttonEl.addEventListener("click", cb);
		return this;
	}
}
export class DropdownComponent {
	selectEl: HTMLSelectElement;
	private cb: ((v: string) => unknown) | null = null;
	constructor(parent: HTMLElement) {
		this.selectEl = parent.createEl("select");
		this.selectEl.addEventListener("change", () => this.cb?.(this.selectEl.value));
	}
	addOption(value: string, label: string) {
		const o = this.selectEl.createEl("option", { text: label });
		o.value = value;
		return this;
	}
	addOptions(options: Record<string, string>) {
		for (const [v, label] of Object.entries(options)) this.addOption(v, label);
		return this;
	}
	setValue(v: string) {
		this.selectEl.value = v;
		return this;
	}
	onChange(cb: (v: string) => unknown) {
		this.cb = cb;
		return this;
	}
}
/** Chainable no-op for controls the tests do not drive. */
const inert = (): any => {
	const el = document.createElement("div");
	const proxy: any = new Proxy(
		{},
		{ get: (_t, k) => (k === "extraSettingsEl" || k === "inputEl" ? el : () => proxy) }
	);
	return proxy;
};
export class Setting {
	settingEl: HTMLElement;
	controlEl: HTMLElement;
	constructor(parent: HTMLElement) {
		this.settingEl = parent.createDiv("setting-item");
		this.controlEl = this.settingEl.createDiv();
	}
	setName(n: string) {
		this.settingEl.setAttribute("data-name", n);
		return this;
	}
	setDesc() {
		return this;
	}
	setHeading() {
		return this;
	}
	setDisabled() {
		return this;
	}
	setClass() {
		return this;
	}
	addButton(cb: (b: Button) => void) {
		cb(new Button(this.controlEl));
		return this;
	}
	addDropdown(cb: (d: DropdownComponent) => void) {
		cb(new DropdownComponent(this.controlEl));
		return this;
	}
	addToggle(cb: (c: any) => void) {
		cb(inert());
		return this;
	}
	addText(cb: (c: any) => void) {
		cb(inert());
		return this;
	}
	addExtraButton(cb: (c: any) => void) {
		cb(inert());
		return this;
	}
	addSlider(cb: (c: any) => void) {
		cb(inert());
		return this;
	}
}
export class PluginSettingTab {
	containerEl = document.createElement("div");
	constructor(public app: any, public plugin: any) {}
}

export class Menu {
	static last: Menu | null = null;
	items: any[] = [];
	addItem(cb: (item: any) => void) {
		const item: any = { title: "", click: null, titleEl: document.createElement("div") };
		item.setTitle = (t: string) => ((item.title = t), (item.titleEl.textContent = t), item);
		item.onClick = (f: () => void) => ((item.click = f), item);
		item.setIcon = item.setSection = item.setWarning = () => item;
		cb(item);
		this.items.push(item);
		return this;
	}
	addSeparator() {
		return this;
	}
	position: any = null;
	showAtPosition(position: any) {
		this.position = position;
		Menu.last = this;
	}
}

export class MarkdownView {}
export class MarkdownRenderer {}
export const Platform = { isDesktop: false, isMobile: false };
export const setIcon = (el: HTMLElement, id: string) => el.setAttribute("data-icon", id);
export const setTooltip = () => {};
export const addIcon = () => {};
export const debounce = (f: () => void) => Object.assign(() => f(), { cancel() {} });
export const getAllTags = (cache: any) => (cache?.tags ?? []).map((t: any) => t.tag);
export const parseFrontMatterAliases = () => null;
export const loadPdfJs = async () => null;
export const arrayBufferToBase64 = () => "";
export type App = any;

// --- The DOM helpers Obsidian adds to every element ---

function build(parent: Node | null, tag: string, opts?: any): HTMLElement {
	const el = document.createElement(tag);
	if (typeof opts === "string") el.className = opts;
	else if (opts) {
		if (opts.cls) el.className = [opts.cls].flat().join(" ");
		if (opts.text !== undefined) el.textContent = String(opts.text);
	}
	parent?.appendChild(el);
	return el;
}
const proto = HTMLElement.prototype as any;
Object.assign(proto, {
	createEl(tag: string, o?: unknown) {
		return build(this, tag, o);
	},
	createDiv(o?: unknown) {
		return build(this, "div", o);
	},
	createSpan(o?: unknown) {
		return build(this, "span", o);
	},
	empty() {
		this.replaceChildren();
	},
	addClass(...c: string[]) {
		this.classList.add(...c);
	},
	removeClass(...c: string[]) {
		this.classList.remove(...c);
	},
	toggleClass(c: string, on: boolean) {
		this.classList.toggle(c, on);
	},
	hasClass(c: string) {
		return this.classList.contains(c);
	},
	setAttr(k: string, v: string) {
		this.setAttribute(k, v);
	},
	setCssStyles(s: Record<string, string>) {
		Object.assign(this.style, s);
	},
	setCssProps(p: Record<string, string>) {
		for (const [k, v] of Object.entries(p)) this.style.setProperty(k, v);
	},
	scrollIntoView() {},
	instanceOf(type: any) {
		return this instanceof type;
	},
});
Object.assign(globalThis, {
	activeDocument: document,
	activeWindow: window,
	createDiv: (o?: unknown) => build(null, "div", o),
	IntersectionObserver: class {
		observe() {}
		unobserve() {}
		disconnect() {}
	},
});
