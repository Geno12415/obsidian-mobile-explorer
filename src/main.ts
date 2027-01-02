import {
	DropdownComponent,
	MarkdownView,
	Notice,
	addIcon,
	Plugin,
	PluginSettingTab,
	Setting,
	TAbstractFile,
	TFile,
	TFolder,
	Vault,
	debounce,
	setIcon,
} from "obsidian";
import { MobileExplorerView, VIEW_TYPE } from "./view";
import {
	MODIFIED_BANNER_CLASS,
	updateModifiedBanners,
} from "./modifiedBanner";
import { clearNotePreviewCache } from "./previewCache";
import { clearMediaThumbCache } from "./mediaThumbLoader";
import { clampPreviewLines, clampThumbnailMax } from "./preview";
import { TITLE_LINES_DEFAULT, clampTitleLines } from "./titleLines";
import { DISPLAY_SIZE_DEFAULT, clampDisplaySize, displaySizeStep } from "./displaySize";
import {
	compareNames,
	isPathAtOrUnder,
	prunePins,
	rebasePath,
	rebasePins,
	rebaseShortcuts,
	type SortOrder,
} from "./pins";
import {
	pruneManualOrders,
	rebaseManualOrders,
	setFolderOrder,
} from "./manualOrder";
import type { CounterMode } from "./counters";
import { printNote } from "./print";
import { CUSTOM_ICON_SVG } from "./fileType";
import {
	LIST_THUMBS_ICON_ID,
	LIST_THUMBS_ICON_SVG,
	LOCATE_ICON_ID,
	LOCATE_ICON_SVG,
	PIN_ICON_ID,
	PIN_ICON_SVG,
} from "./sortPanelModel";
import { autoRenameTarget, firstHeading, isDefaultNoteName } from "./autoRename";
import { isTrashableEmptyNote } from "./emptyNotes";
import { migrateSettings } from "./settingsMigration";
import {
	DEFAULT_GRID_COLUMNS,
	normalizeGridColumns,
} from "./gridLayout";
import {
	DEFAULT_THUMBNAIL_LEVEL,
	DEFAULT_VIEW_MODE,
	normalizeThumbnailLevel,
	normalizeViewMode,
	thumbnailLevelForViewChange,
	type ThumbnailLevel,
	type ViewMode,
} from "./viewMode";

interface Shortcut {
	folder: string;
	icon: string;
}

interface MobileExplorerSettings {
	shortcuts: Shortcut[];
	// Manual order (1.0.92): per folder (key is the folder path, "/" for the
	// root), the item paths in the order the member dropped them. Synced in
	// data.json with the pins.
	manualOrder: Record<string, string[]>;
	// Same choices as the core File explorer's "Change sort order" menu.
	// "alphabetical" is the original behaviour (folders first, A to Z).
	sortOrder: SortOrder;
	// Follow the active note into its folder, like the core File
	// explorer's "Auto-reveal active file". Off by default so nothing
	// changes for existing users.
	autoReveal: boolean;
	// Folder notes (#9): a note named like its folder (Projects/Projects.md) is
	// listed first inside that folder, and the folder row gets a marker that
	// opens it. Tapping the folder still goes in. Off by default.
	folderNotes: boolean;
	// Show the Recents entry at the top of the home folder.
	showRecents: boolean;
	// Hide attachments and non-Markdown files in the list (#3). Off by default.
	hideAttachments: boolean;
	// How folder/header counts are shown (#4). Default keeps existing UI.
	counterMode: CounterMode;
	// Notes and folders pinned to the top of their own folder (#2; folders since
	// 1.0.87, in the same list, so older data still works). Paths, synced in
	// data.json so every device sees the same pins (owner decision).
	pinned: string[];
	// When true, pinned notes sort above folders (#14). Global, off by default.
	pinnedAboveFolders: boolean;
	// Show each file's size on its row (#5). Off by default.
	showFileSize: boolean;
	// Show how many attachments each note embeds (#5). Off by default.
	showAttachmentCount: boolean;
	// Show "MD" on Markdown notes in the row meta line, like "PDF" on other
	// files (#22). Off by default so nothing changes for existing users.
	showNoteExtension: boolean;
	// Show a file-type icon at the start of each file row's title (#25). On by default.
	showFileTypeIcon: boolean;
	// Show the uppercase type label (PDF, CANVAS...) at the end of a file row's title (#25). On by default.
	showFileTypeLabel: boolean;
	// Show the first lines of each note in the list, with tags, aliases,
	// and the first embedded image (#1). Off by default.
	showNotePreview: boolean;
	// YAML property shown on note preview rows (#1). Empty hides it.
	previewPropertyKey: string;
	// Lines of excerpt per note row, 1 to 3 (#1).
	notePreviewLines: number;
	// Lines of a file name per list row, 1 to 3 (#42). 1 is today's one-line look.
	titleLines: number;
	/** Display size of the list rows, 1 (smallest) to 5 (largest), #28. */
	displaySize: number;
	// Which thumbnails load (#26, #16): 1 = images and video, 2 = plus PDF,
	// 3 = off. Used by the list rows and the image grid alike.
	thumbnailLevel: ThumbnailLevel;
	// List (default) or List + image grid (#16). One choice for all folders.
	viewMode: ViewMode;
	// Pictures per row in the image grid, 2 to 5 (#16). Default 3.
	gridColumns: number;
	// "Pictures in the list order" (#50, #27): in "List + image grid" the pictures
	// stay between the note rows in sort order, as grid blocks. Off by default:
	// the owner has not agreed to it yet.
	pictureGridInOrder: boolean;
	// Sub-settings of Show thumbnails for note images (#1). Only used while
	// the master and Show note preview are on.
	showNotePreviewThumbnails: boolean;
	// Most thumbnails per note row, 1 to 4, spread across the note (#1).
	notePreviewThumbnailMax: number;
	showNotePreviewTags: boolean;
	showNotePreviewAliases: boolean;
	// New notes start with the file name as H1 plus a created date in YAML
	// (#7), and a note named Untitled is renamed from its first heading (#24),
	// including notes created outside the plugin. One switch since the
	// settings reorganisation. On by default.
	newNoteTitles: boolean;
	// Show the last modified date and time at the top of each note (#7).
	// Display only, off by default; never writes to any file.
	showLastModified: boolean;
	// Notes the plugin made that are left empty and still Untitled go to the
	// trash once the user moves off them (#59). On by default; never touches
	// a note with any text, and never a note open in an editor.
	autoDeleteEmptyNotes: boolean;
}

const DEFAULT_SETTINGS: MobileExplorerSettings = {
	shortcuts: [],
	manualOrder: {},
	sortOrder: "alphabetical",
	autoReveal: false,
	folderNotes: false,
	showRecents: true,
	hideAttachments: false,
	counterMode: "current",
	pinned: [],
	pinnedAboveFolders: false,
	showFileSize: false,
	showAttachmentCount: false,
	showNoteExtension: false,
	showFileTypeIcon: true,
	showFileTypeLabel: true,
	showNotePreview: false,
	previewPropertyKey: "",
	notePreviewLines: 2,
	titleLines: TITLE_LINES_DEFAULT,
	displaySize: DISPLAY_SIZE_DEFAULT,
	thumbnailLevel: DEFAULT_THUMBNAIL_LEVEL,
	viewMode: DEFAULT_VIEW_MODE,
	gridColumns: DEFAULT_GRID_COLUMNS,
	pictureGridInOrder: false,
	showNotePreviewThumbnails: true,
	notePreviewThumbnailMax: 4,
	showNotePreviewTags: true,
	showNotePreviewAliases: true,
	newNoteTitles: true,
	showLastModified: false,
	autoDeleteEmptyNotes: true,
};

// Wait this long after the last keystroke before renaming (#24).
const AUTO_RENAME_DELAY_MS = 2000;

// Wait this long after a new note is left before checking it for trash (#59),
// so a save that was still pending reaches the disk first.
const EMPTY_NOTE_LEAVE_DELAY_MS = 2500;

// The home folder is stored per device (in localStorage, not data.json) so
// each device can treat a different folder as the top of the explorer.
// localStorage keys are only scoped per vault, not per plugin, so the key
// carries the plugin id to stay clear of other plugins.
const HOME_FOLDER_KEY = "mobile-explorer-home-folder";

const SHORTCUT_ICONS = [
	"folder-open",
	"inbox",
	"star",
	"bookmark",
	"heart",
	"home",
	"archive",
	"book",
	"briefcase",
	"calendar",
	"camera",
	"clock",
	"code",
	"coffee",
	"edit",
	"file-text",
	"flag",
	"globe",
	"hash",
	"lightbulb",
	"list",
	"map-pin",
	"music",
	"paperclip",
	"tag",
];

export default class MobileExplorerPlugin extends Plugin {
	settings!: MobileExplorerSettings;
	// Cached home folder path; null until first read. Views ask for home on
	// every render and touch event, so this avoids a localStorage round trip
	// each time.
	private homePath: string | null = null;

	// Pending auto-rename timers (#24), keyed by note path.
	private autoRenameTimers = new Map<string, number>();

	// Notes made by this plugin in this session (#59), waiting to see whether
	// the user leaves them empty, and the pending checks for them.
	private newNotePaths = new Set<string>();
	private emptyNoteTimers = new Map<string, number>();

	// Coalesce the bursts of leaf/layout/file events around navigation and
	// mode switches into one banner pass (pattern: Obsidian-Running-Head).
	readonly refreshModifiedBanners = debounce(
		() => updateModifiedBanners(this.app, this.settings.showLastModified),
		50,
		true
	);

	async onload() {
		await this.loadSettings();
		for (const [iconId, svg] of Object.entries(CUSTOM_ICON_SVG)) {
			addIcon(iconId, svg);
		}
		addIcon(LIST_THUMBS_ICON_ID, LIST_THUMBS_ICON_SVG);
		addIcon(PIN_ICON_ID, PIN_ICON_SVG);
		addIcon(LOCATE_ICON_ID, LOCATE_ICON_SVG);
		this.addSettingTab(new MobileExplorerSettingTab(this));

		this.registerView(VIEW_TYPE, (leaf) => new MobileExplorerView(leaf, this));

		this.addCommand({
			id: "open",
			name: "Open",
			callback: () => this.activateView(),
		});

		this.addCommand({
			id: "toggle-auto-reveal",
			name: "Toggle auto-reveal active file",
			callback: () => void this.setAutoReveal(!this.settings.autoReveal),
		});

		this.registerEvent(
			this.app.workspace.on("file-open", (file) => {
				if (!this.settings.autoReveal || !file) return;
				for (const view of this.getViews()) view.autoRevealFile(file);
			})
		);

		this.addCommand({
			id: "reveal-active-file",
			name: "Reveal active file",
			callback: () => void this.revealActiveFile(),
		});

		// Read-only DOM snapshot for diagnosing the duplicate drawer
		// header on device (1.0.49). Writes one text report per run to
		// the vault root; never toggles classes or plugin state.
		this.addCommand({
			id: "header-diagnostic",
			name: "Header diagnostic",
			callback: () => {
				// 1.0.50: the command palette closes the drawer, so the
				// 1.0.49 report was taken with it closed. Capture after a
				// delay so the user can reopen the drawer on Explorer.
				new Notice("Open the sidebar on the explorer tab now. Capturing in 8 seconds...", 7000);
				window.setTimeout(() => void this.writeHeaderDiagnostic(), 8000);
			},
		});

		this.addCommand({
			id: "print-note",
			name: "Print current note",
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== "md") return false;
				if (!checking) this.printNoteSafely(file);
				return true;
			},
		});

		// Adds "Print note" to every file menu: this plugin's long-press /
		// right-click menu (which triggers "file-menu") as well as Obsidian's
		// own file menus.
		this.registerEvent(
			this.app.workspace.on("file-menu", (menu, file) => {
				if (!(file instanceof TFile) || file.extension !== "md") return;
				menu.addItem((item) =>
					item
						.setTitle("Print note")
						.setIcon("lucide-printer")
						.setSection("action")
						.onClick(() => this.printNoteSafely(file))
				);
			})
		);

		// Creating or deleting the home folder (or an ancestor) switches the
		// explorer between that folder and the vault root, so views need to
		// redraw even though the stored path is unchanged.
		const onHomeExistenceChanged = (file: TAbstractFile) => {
			if (!(file instanceof TFolder)) return;
			if (!isPathAtOrUnder(this.getHomeFolderPath(), file.path)) return;
			for (const view of this.getViews()) view.onHomeChanged(false);
		};
		this.registerEvent(this.app.vault.on("delete", onHomeExistenceChanged));

		// Pins follow renames and moves, and drop deleted notes (Pin to top).
		this.registerEvent(
			this.app.vault.on("rename", (file, oldPath) => {
				void this.persistPins(rebasePins(this.settings.pinned, oldPath, file.path));
				void this.persistManualOrders(
					rebaseManualOrders(this.settings.manualOrder, oldPath, file.path)
				);
			})
		);
		this.registerEvent(
			this.app.vault.on("delete", (file) => {
				void this.persistPins(prunePins(this.settings.pinned, file.path));
				void this.persistManualOrders(
					pruneManualOrders(this.settings.manualOrder, file.path)
				);
			})
		);

		// Keep the device-local home folder pointing at the right place when
		// it (or one of its ancestors) is renamed or moved. A folder renamed
		// onto the home path brings home into existence, like a create.
		this.registerEvent(
			this.app.vault.on("rename", (file, oldPath) => {
				if (!(file instanceof TFolder)) return;
				const home = this.getHomeFolderPath();
				if (isPathAtOrUnder(home, oldPath)) {
					this.setHomeFolderPath(
						rebasePath(home, oldPath, file.path),
						false
					);
				} else {
					onHomeExistenceChanged(file);
				}
			})
		);

		// Header shortcuts follow a renamed or moved folder.
		this.registerEvent(
			this.app.vault.on("rename", (file, oldPath) => {
				if (!(file instanceof TFolder)) return;
				const next = rebaseShortcuts(this.settings.shortcuts, oldPath, file.path);
				if (next === this.settings.shortcuts) return;
				this.settings.shortcuts = next;
				void this.saveSettings();
			})
		);

		// Last-modified banner (#7): refresh when the visible note changes,
		// when reading/editing mode re-renders, and after a save updates mtime.
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", () =>
				this.refreshModifiedBanners()
			)
		);
		this.registerEvent(
			this.app.workspace.on("layout-change", () =>
				this.refreshModifiedBanners()
			)
		);
		this.registerEvent(
			this.app.workspace.on("file-open", () =>
				this.refreshModifiedBanners()
			)
		);
		this.registerEvent(
			this.app.vault.on("modify", () => this.refreshModifiedBanners())
		);
		// Auto-rename (#24): every edit restarts the wait; the rename runs once
		// typing pauses. Only notes still named Untitled are considered.
		this.registerEvent(
			this.app.workspace.on("editor-change", (_editor, info) => {
				if (!this.settings.newNoteTitles) return;
				const file = info.file;
				if (file && isDefaultNoteName(file.basename))
					this.scheduleAutoRename(file.path);
			})
		);
		// Empty untitled notes (#59): checked when the user moves off a note.
		this.registerEvent(
			this.app.workspace.on("file-open", () => this.checkLeftNewNotes())
		);
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", () =>
				this.checkLeftNewNotes()
			)
		);
		this.registerEvent(
			this.app.workspace.on("layout-change", () => this.checkLeftNewNotes())
		);
		// Reading mode renders sections asynchronously and can drop the
		// banner; re-inject when a rendered section has no banner above it.
		this.registerMarkdownPostProcessor((el) => {
			if (!this.settings.showLastModified) return;
			if (el.closest(".markdown-embed")) return;
			const container = el.closest(".markdown-preview-view");
			if (
				container &&
				!container.querySelector(`.${MODIFIED_BANNER_CLASS}`)
			)
				this.refreshModifiedBanners();
		});

		this.app.workspace.onLayoutReady(() => {
			// "create" fires for every file during initial vault indexing;
			// registering after layout is ready skips that flood.
			this.registerEvent(
				this.app.vault.on("create", onHomeExistenceChanged)
			);
			void this.activateView();
			this.refreshModifiedBanners();
		});
	}

	onunload() {
		for (const id of this.autoRenameTimers.values()) window.clearTimeout(id);
		this.autoRenameTimers.clear();
		for (const id of this.emptyNoteTimers.values()) window.clearTimeout(id);
		this.emptyNoteTimers.clear();
		this.newNotePaths.clear();
		this.refreshModifiedBanners.cancel();
		updateModifiedBanners(this.app, false);
		clearNotePreviewCache();
		clearMediaThumbCache();
	}

	/** Restart the wait for one note; the rename runs when it ends (#24). */
	private scheduleAutoRename(path: string) {
		const previous = this.autoRenameTimers.get(path);
		if (previous !== undefined) window.clearTimeout(previous);
		this.autoRenameTimers.set(
			path,
			window.setTimeout(() => {
				this.autoRenameTimers.delete(path);
				void this.runAutoRename(path);
			}, AUTO_RENAME_DELAY_MS)
		);
	}

	/**
	 * Rename a note from its first heading if it still has a default name
	 * (#24). Reads the open editor when there is one, so the text is what the
	 * user sees, not what was last saved. Uses renameFile so links update.
	 */
	private async runAutoRename(path: string) {
		if (!this.settings.newNoteTitles) return;
		const file = this.app.vault.getFileByPath(path);
		if (!file) return;

		let content: string | null = null;
		for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
			if (
				leaf.view instanceof MarkdownView &&
				leaf.view.file?.path === path
			) {
				content = leaf.view.editor.getValue();
				break;
			}
		}
		if (content === null) content = await this.app.vault.cachedRead(file);

		// A pause while still typing the heading must not name the note after
		// half a title: wait until the cursor has left that line.
		const active = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (
			active?.file?.path === path &&
			active.getMode() === "source" &&
			firstHeading(content)?.line === active.editor.getCursor().line
		) {
			this.scheduleAutoRename(path);
			return;
		}

		const dir =
			file.parent && file.parent.path !== "/" ? file.parent.path + "/" : "";
		const target = autoRenameTarget(file.basename, content, (name) =>
			this.app.vault.getFileByPath(`${dir}${name}.md`) !== null
		);
		if (target === null) return;
		try {
			await this.app.fileManager.renameFile(file, `${dir}${target}.md`);
		} catch (err) {
			console.error("Mobile Explorer: could not rename note", err);
		}
	}

	/** Remember a note the plugin just made, so an empty one can be cleaned up (#59). */
	trackNewNote(path: string) {
		this.newNotePaths.add(path);
	}

	/** True while the note is open in any markdown editor. */
	private isOpenInEditor(path: string): boolean {
		return this.app.workspace
			.getLeavesOfType("markdown")
			.some(
				(leaf) =>
					leaf.view instanceof MarkdownView && leaf.view.file?.path === path
			);
	}

	/**
	 * After the user moves off a tracked note (opens another note, or closes
	 * this one), start a short wait for each tracked note that is no longer in
	 * an editor. The wait lets a pending save reach the disk first.
	 */
	private checkLeftNewNotes() {
		if (this.newNotePaths.size === 0) return;
		for (const path of this.newNotePaths) {
			if (this.emptyNoteTimers.has(path) || this.isOpenInEditor(path)) continue;
			this.emptyNoteTimers.set(
				path,
				window.setTimeout(() => {
					this.emptyNoteTimers.delete(path);
					void this.trashIfLeftEmpty(path);
				}, EMPTY_NOTE_LEAVE_DELAY_MS)
			);
		}
	}

	/**
	 * Move a tracked note to the trash when it is still empty and still named
	 * Untitled (#59). Uses the user's own deleted-files setting. A note that
	 * was opened again meanwhile stays tracked for the next time it is left.
	 */
	private async trashIfLeftEmpty(path: string) {
		if (!this.newNotePaths.has(path) || this.isOpenInEditor(path)) return;
		this.newNotePaths.delete(path);
		if (!this.settings.autoDeleteEmptyNotes) return;
		const file = this.app.vault.getFileByPath(path);
		if (!file) return;
		const content = await this.app.vault.cachedRead(file);
		if (!isTrashableEmptyNote(file.basename, content)) return;
		// Checked again after the read: the note may have been opened meanwhile.
		if (this.isOpenInEditor(path)) return;
		try {
			await this.app.fileManager.trashFile(file);
		} catch (err) {
			console.error("Mobile Explorer: could not trash empty note", err);
		}
	}

	/**
	 * The configured home folder path for this device, or "" when unset
	 * (meaning the vault root).
	 */
	getHomeFolderPath(): string {
		if (this.homePath === null) {
			const value: unknown = this.app.loadLocalStorage(HOME_FOLDER_KEY);
			this.homePath = typeof value === "string" ? value : "";
		}
		return this.homePath;
	}

	/**
	 * Set the home folder for this device. Pass "" to use the vault root.
	 */
	setHomeFolderPath(path: string, navigate = true) {
		this.homePath = path;
		this.app.saveLocalStorage(HOME_FOLDER_KEY, path || null);
		for (const view of this.getViews()) view.onHomeChanged(navigate);
	}

	/**
	 * The folder the explorer treats as its top level. Falls back to the
	 * vault root when nothing is configured or the configured folder no
	 * longer exists.
	 */
	getHomeFolder(): TFolder {
		const path = this.getHomeFolderPath();
		if (path) {
			const folder = this.app.vault.getAbstractFileByPath(path);
			if (folder instanceof TFolder) return folder;
		}
		return this.app.vault.getRoot();
	}

	async loadSettings() {
		// Old saved keys are migrated and dropped here (settings reorganisation).
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			migrateSettings((await this.loadData()) as Record<string, unknown> | null) as Partial<MobileExplorerSettings>
		);
		if (!Array.isArray(this.settings.pinned)) this.settings.pinned = [];
		if (!this.settings.manualOrder || typeof this.settings.manualOrder !== "object")
			this.settings.manualOrder = {};
		if (typeof this.settings.hideAttachments !== "boolean")
			this.settings.hideAttachments = false;
		if (
			this.settings.counterMode !== "current" &&
			this.settings.counterMode !== "recursive" &&
			this.settings.counterMode !== "hidden"
		)
			this.settings.counterMode = "current";
		if (typeof this.settings.folderNotes !== "boolean")
			this.settings.folderNotes = false;
		if (typeof this.settings.pinnedAboveFolders !== "boolean")
			this.settings.pinnedAboveFolders = false;
		if (typeof this.settings.showFileSize !== "boolean")
			this.settings.showFileSize = false;
		if (typeof this.settings.showAttachmentCount !== "boolean")
			this.settings.showAttachmentCount = false;
		if (typeof this.settings.showNoteExtension !== "boolean")
			this.settings.showNoteExtension = false;
		if (typeof this.settings.showFileTypeIcon !== "boolean")
			this.settings.showFileTypeIcon = true;
		if (typeof this.settings.showFileTypeLabel !== "boolean")
			this.settings.showFileTypeLabel = true;
		if (typeof this.settings.showNotePreview !== "boolean")
			this.settings.showNotePreview = false;
		if (typeof this.settings.previewPropertyKey !== "string")
			this.settings.previewPropertyKey = "";
		this.settings.notePreviewLines = clampPreviewLines(this.settings.notePreviewLines);
		this.settings.titleLines = clampTitleLines(this.settings.titleLines);
		this.settings.displaySize = clampDisplaySize(this.settings.displaySize);
		this.settings.notePreviewThumbnailMax = clampThumbnailMax(this.settings.notePreviewThumbnailMax);
		this.settings.thumbnailLevel = normalizeThumbnailLevel(this.settings.thumbnailLevel);
		this.settings.viewMode = normalizeViewMode(this.settings.viewMode);
		this.settings.gridColumns = normalizeGridColumns(this.settings.gridColumns);
		if (typeof this.settings.pictureGridInOrder !== "boolean") this.settings.pictureGridInOrder = false;
		for (const key of ["showNotePreviewThumbnails", "showNotePreviewTags", "showNotePreviewAliases", "newNoteTitles", "autoDeleteEmptyNotes"] as const) {
			if (typeof this.settings[key] !== "boolean") this.settings[key] = true;
		}
		if (typeof this.settings.showLastModified !== "boolean")
			this.settings.showLastModified = false;
	}

	async saveSettings() {
		await this.saveData(this.settings);
		this.refreshViews();
	}

	isPinned(path: string): boolean {
		return this.settings.pinned.includes(path);
	}

	pinnedSet(): ReadonlySet<string> {
		return new Set(this.settings.pinned);
	}

	/** Pin or unpin a note or folder. A pinned item sorts first among its own folder's items. */
	async setPinned(path: string, pin: boolean) {
		if (this.isPinned(path) === pin) return;
		const rest = this.settings.pinned.filter((p) => p !== path);
		await this.persistPins(pin ? [...rest, path] : rest);
	}

	/** Pin or unpin many notes and folders in one save and one redraw (selection bar, #6). */
	async setPinnedMany(paths: string[], pin: boolean) {
		const next = new Set(this.settings.pinned);
		let changed = false;
		for (const path of paths) {
			if (pin) {
				if (!next.has(path)) {
					next.add(path);
					changed = true;
				}
			} else if (next.delete(path)) {
				changed = true;
			}
		}
		if (changed) await this.persistPins([...next]);
	}

	/** Save a new pin list (no-op when unchanged) and redraw the views. */
	private async persistPins(next: string[]) {
		if (next === this.settings.pinned) return;
		this.settings.pinned = next;
		try {
			await this.saveData(this.settings);
		} catch (e) {
			console.error("Mobile Explorer: could not save pins", e);
			new Notice("Could not save pinned notes");
		}
		for (const view of this.getViews()) view.onSortChanged();
	}

	/** Save a new set of manual orders (no-op when unchanged). Views redraw from the pin save. */
	private async persistManualOrders(next: Record<string, string[]>) {
		if (next === this.settings.manualOrder) return;
		this.settings.manualOrder = next;
		try {
			await this.saveData(this.settings);
		} catch (e) {
			console.error("Mobile Explorer: could not save manual order", e);
		}
	}

	/** Save the manual order of one folder after a drop, then redraw the views (1.0.92). */
	async setManualOrder(folderKey: string, order: string[]) {
		this.settings.manualOrder = setFolderOrder(this.settings.manualOrder, folderKey, order);
		await this.saveData(this.settings);
		for (const view of this.getViews()) view.onSortChanged();
	}

	/** data.json changed on disk (for example a pin synced from another device). */
	async onExternalSettingsChange() {
		await this.loadSettings();
		this.refreshViews();
	}

	async setSortOrder(order: SortOrder) {
		this.settings.sortOrder = order;
		await this.saveData(this.settings);
		for (const view of this.getViews()) view.onSortChanged();
	}

	async setAutoReveal(on: boolean) {
		this.settings.autoReveal = on;
		await this.saveData(this.settings);
		if (on) {
			const file = this.app.workspace.getActiveFile();
			if (file) for (const view of this.getViews()) view.autoRevealFile(file);
		}
	}

	/**
	 * Switches List / List + image grid (#16). Moving to the grid with level 3
	 * (off) moves the level to 2, so the grid has pictures to show. Any other
	 * level stays as it is.
	 */
	async setViewMode(mode: ViewMode) {
		const next = normalizeViewMode(mode);
		if (next === this.settings.viewMode) return;
		this.settings.viewMode = next;
		this.settings.thumbnailLevel = thumbnailLevelForViewChange(
			next,
			this.settings.thumbnailLevel
		);
		await this.saveData(this.settings);
		for (const view of this.getViews()) view.onSettingsChanged();
	}

	/** Columns in the image grid (#16). Saved, then every view is redrawn. */
	async setGridColumns(columns: number) {
		const next = normalizeGridColumns(columns);
		if (next === this.settings.gridColumns) return;
		this.settings.gridColumns = next;
		await this.saveData(this.settings);
		for (const view of this.getViews()) view.onSettingsChanged();
	}

	/** Pictures in the list order in "List + image grid" (#50). Saved, then every view is redrawn. */
	async setPictureGridInOrder(on: boolean) {
		this.settings.pictureGridInOrder = on;
		await this.saveData(this.settings);
		for (const view of this.getViews()) view.onSettingsChanged();
	}

	async setFolderNotes(on: boolean) {
		this.settings.folderNotes = on;
		await this.saveData(this.settings);
		for (const view of this.getViews()) view.onSettingsChanged();
	}

	async setPinnedAboveFolders(on: boolean) {
		this.settings.pinnedAboveFolders = on;
		await this.saveData(this.settings);
		for (const view of this.getViews()) view.onSortChanged();
	}

	async setCounterMode(mode: CounterMode) {
		this.settings.counterMode = mode;
		await this.saveData(this.settings);
		for (const view of this.getViews()) view.onSettingsChanged();
	}

	private printNoteSafely(file: TFile) {
		printNote(this.app, file).catch((error: unknown) => {
			console.error("Mobile Explorer: printing failed", error);
			new Notice(`Could not print "${file.basename}"`);
		});
	}

	private refreshViews() {
		for (const view of this.getViews()) view.onSettingsChanged();
	}

	/** Open explorer views, skipping leaves that are still deferred. */
	getViews(): MobileExplorerView[] {
		return this.app.workspace
			.getLeavesOfType(VIEW_TYPE)
			.map((leaf) => leaf.view)
			.filter((v): v is MobileExplorerView => v instanceof MobileExplorerView);
	}

	private async activateView() {
		const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE);
		if (existing.length > 0) {
			void this.app.workspace.revealLeaf(existing[0]);
			return;
		}
		const leaf = this.app.workspace.getLeftLeaf(false);
		if (leaf) {
			await leaf.setViewState({ type: VIEW_TYPE, active: true });
			void this.app.workspace.revealLeaf(leaf);
		}
	}

	private async revealActiveFile() {
		const file = this.app.workspace.getActiveFile();
		if (!file?.parent) return;
		const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
		if (!leaf) return;
		// A leaf in a background sidebar tab may still be a DeferredView.
		await leaf.loadIfDeferred();
		if (leaf.view instanceof MobileExplorerView) leaf.view.revealFile(file);
		void this.app.workspace.revealLeaf(leaf);
	}

	/** Write the read-only header diagnostic report to the vault root. */
	private async writeHeaderDiagnostic() {
		const path = "mobile-explorer-header-diagnostic.txt";
		const views = this.getViews();
		const sections = views.map((view, index) =>
			`--- leaf ${index + 1} of ${views.length} ---\n${view.buildHeaderDiagnosticReport()}`
		);
		const body =
			sections.length > 0
				? sections.join("\n")
				: `Mobile Explorer header diagnostic (1.0.50, read-only)\n` +
					`time=${new Date().toISOString()}\n` +
					`pluginVersion=${this.manifest.version}\n` +
					`noExplorerLeaves=0\n`;
		try {
			const existing = this.app.vault.getAbstractFileByPath(path);
			if (existing instanceof TFile) {
				await this.app.vault.modify(existing, body);
			} else {
				await this.app.vault.create(path, body);
			}
			new Notice(
				`Header diagnostic saved: ${path} (${views.length} explorer leaf${views.length === 1 ? "" : "es"})`
			);
		} catch (error) {
			console.error("Mobile Explorer: header diagnostic failed", error);
			new Notice("Header diagnostic failed; see console");
		}
	}
}

class MobileExplorerSettingTab extends PluginSettingTab {
	constructor(private plugin: MobileExplorerPlugin) {
		super(plugin.app, plugin);
	}

	private getAllFolders(vault: Vault): string[] {
		const paths: string[] = [];
		const collect = (folder: TFolder) => {
			for (const child of folder.children) {
				if (child instanceof TFolder) {
					paths.push(child.path);
					collect(child);
				}
			}
		};
		collect(vault.getRoot());
		return paths.sort(compareNames);
	}

	display() {
		const { containerEl } = this;
		containerEl.empty();

		const folders = this.getAllFolders(this.plugin.app.vault);
		const shortcuts = this.plugin.settings.shortcuts;

		new Setting(containerEl)
			.setName("Home folder")
			.setDesc(
				"The folder the explorer treats as its top level: where the " +
					"Home button goes and where Recents appears. Recents and " +
					"the back button are limited to this folder. Saved on this " +
					"device only, so each device can have its own home folder."
			)
			.addDropdown((dropdown) => {
				this.fillFolderDropdown(
					dropdown,
					folders,
					"Vault root",
					this.plugin.getHomeFolderPath()
				);
				dropdown.onChange((value) => this.plugin.setHomeFolderPath(value));
			});

		new Setting(containerEl)
			.setName("Show recents")
			.setDesc("Show the recents entry at the top of the home folder.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showRecents)
					.onChange(async (value) => {
						this.plugin.settings.showRecents = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Folder counter")
			.setDesc(
				"How item counts appear on folders and in the header. " +
					"Recursive includes everything inside subfolders."
			)
			.addDropdown((dropdown) =>
				dropdown
					.addOption("current", "This folder only")
					.addOption("recursive", "Including subfolders")
					.addOption("hidden", "Hidden")
					.setValue(this.plugin.settings.counterMode ?? "current")
					.onChange((value) =>
						void this.plugin.setCounterMode(value as import("./counters").CounterMode)
					)
			);

		new Setting(containerEl)
			.setName("Auto-reveal active file")
			.setDesc(
				"When you open a note, jump to its folder and highlight it, like the core file explorer."
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.autoReveal)
					.onChange((value) => void this.plugin.setAutoReveal(value))
			);

		new Setting(containerEl)
			.setName("Folder notes")
			.setDesc(
				"A note with the same name as its folder is listed first inside that folder. The folder row shows a small marker that opens it. Tapping the folder still opens the folder. Off by default."
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.folderNotes)
					.onChange((value) => void this.plugin.setFolderNotes(value))
			);

		new Setting(containerEl)
			.setName("Note rows")
			.setHeading();

		new Setting(containerEl)
			.setName("Show note preview")
			.setDesc(
				"Show the first lines of each note in the list, with its tags, " +
					"aliases, and first image. Text files such as .txt and .json " +
					"show their start too. Files over 1 MB are skipped."
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showNotePreview)
					.onChange(async (value) => {
						this.plugin.settings.showNotePreview = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Preview lines")
			.setDesc("How many lines of each note to show in the list.")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({ "1": "1 line", "2": "2 lines", "3": "3 lines" })
					.setValue(String(this.plugin.settings.notePreviewLines))
					.onChange(async (value) => {
						this.plugin.settings.notePreviewLines = clampPreviewLines(Number(value));
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Title lines")
			.setDesc("How many lines of a file name to show in the list. The card under your finger while dragging uses the same.")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({ "1": "1 line", "2": "2 lines", "3": "3 lines" })
					.setValue(String(clampTitleLines(this.plugin.settings.titleLines)))
					.onChange(async (value) => {
						this.plugin.settings.titleLines = clampTitleLines(Number(value));
						await this.plugin.saveSettings();
					})
			);

		// Display size (#28): one slider, five named steps. The name is shown under it.
		const displaySetting = new Setting(containerEl)
			.setName("Display size")
			.setDesc(displaySizeStep(this.plugin.settings.displaySize).name)
			.addSlider((slider) =>
				slider
					.setLimits(1, 5, 1)
					.setValue(clampDisplaySize(this.plugin.settings.displaySize))
					.setDynamicTooltip()
					.onChange(async (value) => {
						this.plugin.settings.displaySize = clampDisplaySize(value);
						displaySetting.setDesc(displaySizeStep(value).name);
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Preview tags")
			.setDesc("Show the note's tags under its preview.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showNotePreviewTags)
					.onChange(async (value) => {
						this.plugin.settings.showNotePreviewTags = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Preview aliases")
			.setDesc("Show the note's aliases under its preview.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showNotePreviewAliases)
					.onChange(async (value) => {
						this.plugin.settings.showNotePreviewAliases = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Preview property")
			.setDesc(
				"YAML property to show on note preview rows, for example " +
					"status. Empty hides it."
			)
			.addText((text) =>
				text
					.setPlaceholder("Status")
					.setValue(this.plugin.settings.previewPropertyKey)
					.onChange(async (value) => {
						this.plugin.settings.previewPropertyKey = value.trim();
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Show file size")
			.setDesc("Show each file's size on its row.")
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.showFileSize).onChange(async (value) => {
					this.plugin.settings.showFileSize = value;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Show attachment count")
			.setDesc("Show how many images and other files each note embeds.")
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.showAttachmentCount).onChange(async (value) => {
					this.plugin.settings.showAttachmentCount = value;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Show extension on Markdown notes")
			.setDesc("Show the extension on Markdown notes in the row meta line.")
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.showNoteExtension).onChange(async (value) => {
					this.plugin.settings.showNoteExtension = value;
					await this.plugin.saveSettings();
					for (const view of this.plugin.getViews()) view.onSettingsChanged();
				})
			);

		new Setting(containerEl)
			.setName("Show last modified time")
			.setDesc(
				"Show the last modified date and time at the top of each note. " +
					"Display only; note files are never changed."
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showLastModified)
					.onChange(async (value) => {
						this.plugin.settings.showLastModified = value;
						await this.plugin.saveSettings();
						this.plugin.refreshModifiedBanners();
					})
			);

		new Setting(containerEl)
			.setName("Thumbnails")
			.setHeading();

		new Setting(containerEl)
			.setName("Grid columns")
			.setDesc(
				"Pictures per row in \"List + image grid\", 2 to 5. " +
					"More columns make each picture smaller."
			)
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({ "2": "2", "3": "3", "4": "4", "5": "5" })
					.setValue(String(normalizeGridColumns(this.plugin.settings.gridColumns)))
					.onChange(async (value) => {
						await this.plugin.setGridColumns(Number(value));
					})
			);

		new Setting(containerEl)
			.setName("Pictures in the list order")
			.setDesc(
				"In \"List + image grid\": pictures stay between the notes in sort order, " +
					"as picture blocks, instead of all going to the end. " +
					"Not agreed yet, so it is off by default."
			)
			.addToggle((toggle) =>
				toggle
					.setValue(!!this.plugin.settings.pictureGridInOrder)
					.onChange(async (value) => {
						await this.plugin.setPictureGridInOrder(value);
					})
			);

		// Only the level is always usable. The sub-options below keep their
		// saved values, but are greyed out while the level is Off.
		const thumbSubSettings: Setting[] = [];

		new Setting(containerEl)
			.setName("Thumbnail level")
			.setDesc(
				"Which thumbnails load, in the list and in the image grid. " +
					"Off in the grid shows the file type icon and name instead. " +
					"Image rows in the list also need Show note preview."
			)
			.addDropdown((dropdown) =>
				dropdown
					.addOption("1", "Images and video")
					.addOption("2", "Images, video and PDF")
					.addOption("3", "Off")
					.setValue(String(this.plugin.settings.thumbnailLevel))
					.onChange(async (value) => {
						const level = normalizeThumbnailLevel(Number(value));
						this.plugin.settings.thumbnailLevel = level;
						await this.plugin.saveSettings();
						for (const sub of thumbSubSettings) sub.setDisabled(level === 3);
					})
			);

		thumbSubSettings.push(
			new Setting(containerEl)
				.setName("Preview thumbnails")
				.setDesc("Show small images from inside each note.")
				.addToggle((toggle) =>
					toggle
						.setValue(this.plugin.settings.showNotePreviewThumbnails)
						.onChange(async (value) => {
							this.plugin.settings.showNotePreviewThumbnails = value;
							await this.plugin.saveSettings();
						})
				)
		);

		thumbSubSettings.push(
			new Setting(containerEl)
				.setName("Max thumbnails")
				.setDesc("How many images to show per note, 1 to 4. They are picked across the whole note.")
				.addDropdown((dropdown) =>
					dropdown
						.addOptions({ "1": "1", "2": "2", "3": "3", "4": "4" })
						.setValue(String(this.plugin.settings.notePreviewThumbnailMax))
						.onChange(async (value) => {
							this.plugin.settings.notePreviewThumbnailMax = clampThumbnailMax(Number(value));
							await this.plugin.saveSettings();
						})
				)
		);

		for (const sub of thumbSubSettings) {
			sub.setDisabled(this.plugin.settings.thumbnailLevel === 3);
		}

		new Setting(containerEl)
			.setName("File types")
			.setHeading();

		new Setting(containerEl)
			.setName("Show file type icon")
			.setDesc("Show a small file-type icon at the start of each file's title in the list.")
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.showFileTypeIcon).onChange(async (value) => {
					this.plugin.settings.showFileTypeIcon = value;
					await this.plugin.saveSettings();
					for (const view of this.plugin.getViews()) view.onSettingsChanged();
				})
			);

		new Setting(containerEl)
			.setName("Show file type label")
			.setDesc("Show the file type at the end of the title of files that are not Markdown notes.")
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.showFileTypeLabel).onChange(async (value) => {
					this.plugin.settings.showFileTypeLabel = value;
					await this.plugin.saveSettings();
					for (const view of this.plugin.getViews()) view.onSettingsChanged();
				})
			);

		new Setting(containerEl)
			.setName("Filters")
			.setHeading();

		new Setting(containerEl)
			.setName("Hide attachments and non-Markdown files")
			.setDesc(
				"Hide images, video, audio, PDF, archives, and other non-note files. " +
					"Folders, Markdown, Canvas, and Base stay visible. Off by default."
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.hideAttachments)
					.onChange(async (value) => {
						this.plugin.settings.hideAttachments = value;
						await this.plugin.saveSettings();
						for (const view of this.plugin.getViews()) view.onSettingsChanged();
					})
			);

		new Setting(containerEl)
			.setName("New notes")
			.setHeading();

		new Setting(containerEl)
			.setName("Titles for new notes")
			.setDesc(
				"New notes start with an empty heading and a created date in YAML. " +
					"A note named Untitled, including one made outside this plugin, " +
					"is renamed from its first heading once you leave that line. Notes " +
					"with a name are never renamed. Links update."
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.newNoteTitles)
					.onChange(async (value) => {
						this.plugin.settings.newNoteTitles = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Delete empty untitled notes")
			.setDesc(
				"A new note that you leave while it is still empty and still named " +
					"Untitled goes to the trash (your deleted-files setting decides " +
					"how). Notes with any text are never deleted, and a note still " +
					"open in an editor is never deleted. Turn off to keep empty notes."
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.autoDeleteEmptyNotes)
					.onChange(async (value) => {
						this.plugin.settings.autoDeleteEmptyNotes = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Shortcut buttons")
			.setDesc("Up to 3 folder shortcuts displayed in the header bar.")
			.setHeading();

		for (let i = 0; i < 3; i++) {
			const shortcut = shortcuts[i] ?? { folder: "", icon: "folder-open" };
			this.addShortcutSetting(containerEl, i, shortcut, folders);
		}
	}

	/**
	 * Fill a dropdown with a "none" sentinel followed by every vault folder,
	 * and select `current`. A configured path that no longer exists is kept
	 * as a "(missing)" option so the selection is visible rather than blank.
	 */
	private fillFolderDropdown(
		dropdown: DropdownComponent,
		folders: string[],
		noneLabel: string,
		current: string
	) {
		dropdown.addOption("", noneLabel);
		if (current && !folders.includes(current)) {
			dropdown.addOption(current, `${current} (missing)`);
		}
		for (const path of folders) {
			dropdown.addOption(path, path);
		}
		dropdown.setValue(current);
	}

	private addShortcutSetting(
		containerEl: HTMLElement,
		index: number,
		shortcut: Shortcut,
		folders: string[]
	) {
		const setting = new Setting(containerEl)
			.setName(`Shortcut ${index + 1}`)
			.addDropdown((dropdown) => {
				this.fillFolderDropdown(dropdown, folders, "None", shortcut.folder);
				dropdown.onChange(async (value) => {
					this.updateShortcut(index, value, this.shortcutAt(index).icon);
					await this.plugin.saveSettings();
					// Show or hide the icon controls for the new choice.
					this.display();
				});
			});

		if (shortcut.folder) {
			const preview = setting.controlEl.createSpan(
				"mobile-explorer-icon-preview"
			);
			setIcon(preview, shortcut.icon || "folder-open");

			setting.addDropdown((dropdown) => {
				dropdown.selectEl.addClass("mobile-explorer-icon-dropdown");
				for (const id of SHORTCUT_ICONS) {
					dropdown.addOption(id, id);
				}
				dropdown
					.setValue(shortcut.icon || "folder-open")
					.onChange(async (value) => {
						this.updateShortcut(index, this.shortcutAt(index).folder, value);
						setIcon(preview, value);
						await this.plugin.saveSettings();
					});
			});

			setting.addExtraButton((btn) => {
				btn.setIcon("chevron-up").setTooltip("Move up").onClick(async () => {
					this.swapShortcuts(index, index - 1);
					await this.plugin.saveSettings();
					this.display();
				});
				if (index === 0) btn.extraSettingsEl.setCssStyles({ visibility: "hidden" });
			});
			setting.addExtraButton((btn) => {
				btn.setIcon("chevron-down").setTooltip("Move down").onClick(async () => {
					this.swapShortcuts(index, index + 1);
					await this.plugin.saveSettings();
					this.display();
				});
				if (index === 2) btn.extraSettingsEl.setCssStyles({ visibility: "hidden" });
			});
		}
	}

	/** The shortcut as saved now, not as it was when the row was drawn. */
	private shortcutAt(index: number): Shortcut {
		return (
			this.plugin.settings.shortcuts[index] ?? { folder: "", icon: "folder-open" }
		);
	}

	private swapShortcuts(a: number, b: number) {
		const shortcuts = this.plugin.settings.shortcuts;
		const empty: Shortcut = { folder: "", icon: "folder-open" };
		const itemA = shortcuts[a] ?? empty;
		const itemB = shortcuts[b] ?? empty;
		while (shortcuts.length <= Math.max(a, b)) {
			shortcuts.push({ folder: "", icon: "folder-open" });
		}
		shortcuts[a] = itemB;
		shortcuts[b] = itemA;
		while (
			shortcuts.length > 0 &&
			shortcuts[shortcuts.length - 1].folder === ""
		) {
			shortcuts.pop();
		}
	}

	private updateShortcut(index: number, folder: string, icon: string) {
		const shortcuts = this.plugin.settings.shortcuts;
		while (shortcuts.length <= index) {
			shortcuts.push({ folder: "", icon: "folder-open" });
		}
		shortcuts[index] = { folder, icon };
		while (
			shortcuts.length > 0 &&
			shortcuts[shortcuts.length - 1].folder === ""
		) {
			shortcuts.pop();
		}
	}
}
