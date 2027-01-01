import {
	FuzzySuggestModal,
	getAllTags,
	ItemView,
	MarkdownView,
	Menu,
	Notice,
	Platform,
	TAbstractFile,
	TFile,
	type Editor,
	type MarkdownFileInfo,
	TFolder,
	WorkspaceLeaf,
	setIcon,
	setTooltip,
} from "obsidian";
import type MobileExplorerPlugin from "./main";
import { isPathAtOrUnder, isSizeOrder, rebasePath, sortEntries, splitPinnedNotes } from "./pins";
import { manualRankFor, placeMoved } from "./manualOrder";
import { calendarDaysAgo, startOfDay } from "./dates";
import { SortPanel, type SortPanelActions, type SortPanelState } from "./sortPanel";
import { isShownFile } from "./filters";
import { folderNotePath, isFolderNoteName, moveFolderNoteFirst } from "./folderNotes";
import { matchesSearch, parseSearch, searchUsesTags } from "./searchFilter";
import { canMoveInto, type DragSource } from "./dropTarget";
import { capitalTitleLetter, newNoteContent, newNoteTitleCursor } from "./newFile";
import { attachmentCount, folderSize, formatSize, metaExtension, showsFileStats, type SizeNode } from "./sizes";
import {
	countCurrent,
	countRecursive,
	folderBadgeText,
	headerSubtitle,
	type CountNode,
} from "./counters";
import {
	canPreviewTextSize,
	clampPreviewLines,
	clampThumbnailMax,
	getPropertyValue,
	isPlainTextExtension,
	pickSpreadImages,
	splitPreviewParts,
} from "./preview";
import { buildThumbGrid } from "./thumbGrid";
import {
	gridColumnsClass,
	gridPictureBucket,
	normalizeGridColumns,
} from "./gridLayout";
import { allowImageFileThumb, allowMediaRowThumb, allowNoteImageThumbs } from "./thumbGate";
import { loadMediaThumb, peekMediaThumb } from "./mediaThumbLoader";
import { tileContentFor } from "./fullGrid";
import { gridChunkRanges, sortRuns } from "./gridChunks";
import {
	isGridMediaExtension,
	isTilesMode,
	normalizeViewMode,
	splitForViewMode,
} from "./viewMode";
import { fileTypeIcon, fileTypeLabel } from "./fileType";
import { isVideoBadgeExtension, mediaThumbKind } from "./mediaThumb";
import { loadVideoDuration, peekVideoDuration } from "./videoDuration";
import { titleLinesClass, titleLinesFor } from "./titleLines";
import { buildTagLine } from "./tagLine";
import { DISPLAY_SIZE_CLASSES, displaySizeClass } from "./displaySize";
import {
	GHOST_TILE_PX,
	ghostPlan,
	ghostFitWidthPx,
	ghostTopPx,
	ghostTileShowsPicture,
	gridGhostPlacement,
	tileInsertAfter,
	touchDragHoldsScroll,
} from "./dragGhost";
import {
	invalidateNotePreview,
	loadNotePreview,
	peekNotePreview,
	type NotePreview,
} from "./previewCache";
import {
	folderContentsNote,
	allRowsSelected,
	dragActionZones,
	headerVariant,
	navigationKeepsSelection,
	selectionPinPlan,
} from "./selection";
import { ConfirmTrashModal } from "./confirmTrash";
import {
	EDGE_SPRING_DELAY_MS,
	EDGE_STRIP_PX,
	HIT_SLOP_PX,
	dragZoneAction,
	edgeStripRect,
	inflateRect,
	zoneForDrag,
	type DragZone,
	type ZoneHit,
	type ZoneRect,
} from "./dragZones";

/** Pick a destination folder by name, like the core "Move file to..." dialog. */
class FolderSuggestModal extends FuzzySuggestModal<TFolder> {
	constructor(
		app: import("obsidian").App,
		private folders: TFolder[],
		private onPick: (folder: TFolder) => void
	) {
		super(app);
		this.setPlaceholder("Type a folder");
	}
	getItems(): TFolder[] {
		return this.folders;
	}
	getItemText(folder: TFolder): string {
		return folder.isRoot() ? "/" : folder.path;
	}
	onChooseItem(folder: TFolder): void {
		this.onPick(folder);
	}
}

export const VIEW_TYPE = "mobile-explorer";

// History entry marking the Recents view. NUL can never appear in a vault
// path, so it can't collide with a real folder.
/** Runs the next chunk of a big grid after the frame is drawn (#54). */
function nextFrame(run: () => void): void {
	if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
		window.requestAnimationFrame(() => run());
	} else {
		window.setTimeout(run, 0);
	}
}

const RECENTS_LOCATION = "\u0000recents";
/**
 * Obsidian's mobile drawer vault-name header. The class changed across
 * versions (`.workspace-drawer-header` before 1.11,
 * `.workspace-drawer-active-tab-header` in early 1.11 builds), so match
 * both. Hiding is driven by a class on <body> (see
 * applyDrawerHeaderVisibility): the header is not guaranteed to be a
 * descendant of any ancestor of this view, so ancestor-keyed rules and
 * marking a possibly-wrong element both failed on device.
 * Current builds also spell the vault-name switcher
 * `.workspace-drawer-vault-switcher` / `.workspace-drawer-header-switcher`
 * inside the header row (Vault Nickname main.ts:171, Motions
 * hint-mode.ts:56, Sidebar Manager main.ts:598), so match those too.
 * Deliberately NOT matched: `.workspace-drawer-tab-options` - in
 * current builds that is the drawer tab-selector row (Sidebar
 * Manager obsidian-internals.ts:12, "the view selector plus its
 * pop-up list"), not the vault-name header; hiding it would remove
 * tab switching.
 */
const DRAWER_HEADER_SELECTOR =
	".workspace-drawer-header, .workspace-drawer-active-tab-header, .workspace-drawer-vault-switcher, .workspace-drawer-header-switcher, .workspace-sidedock-vault-profile";
/** Hide class toggled on the header node(s) themselves (1.0.48 ownership). */
const DRAWER_HIDE_CLASS = "mobile-explorer-hide-drawer-header";
/** Legacy ancestor class, still toggled under the same ownership rule. */
const DRAWER_OWNS_CLASS = "mobile-explorer-owns-header";
/** Vault-switcher click targets inside the drawer header, newest first. */
const DRAWER_HEADER_SWITCHER_SELECTOR =
	".workspace-drawer-header-switcher, .workspace-drawer-vault-switcher, .workspace-drawer-header-name, .workspace-drawer-header-name-text";
/** Body class: hide the drawer header while this view is the visible tab. */
const DRAWER_HEADER_BODY_CLASS = "mobile-explorer-drawer-header-hidden";

interface DropZoneOptions {
	canDrop?: () => boolean;
	onDrop?: () => void;
	springNavigate?: () => void;
	// Hover time before springNavigate fires (default 700ms).
	springDelay?: number;
	// Spring once per hover: after it fires, the zone does not spring
	// again until the drag leaves it (used by the header's back block,
	// which is rebuilt in place by the navigation).
	springOnce?: boolean;
}

export class MobileExplorerView extends ItemView {
	private plugin: MobileExplorerPlugin;
	private currentFolder: TFolder;
	private folderHistory = new Map<string, string>();
	private headerEl!: HTMLElement;
	private wrapperEl!: HTMLElement;
	private listEl!: HTMLElement;
	private isAnimating = false;
	private longPressTriggered = false;
	private lastMenuOpenedAt = 0;
	private refreshTimer: number | null = null;
	// While an inline rename input is on screen, list re-renders are held
	// back so they don't replace the input mid-edit; the refresh runs once
	// the rename finishes. The input element is the source of truth: if a
	// swipe or navigation rebuilt the list underneath it, it is no longer
	// connected and the guard lifts on its own.
	private renameInput: HTMLInputElement | null = null;
	private refreshDeferred = false;
	/** A file was modified since the user last left a note (#5). */
	private noteEdited = false;
	private refreshedAfterFirstResolve = false;

	private readonly isDesktop = Platform.isDesktop;
	/** The sort and view popup from the header's sort button (#16). */
	private readonly sortPanel = new SortPanel();
	private selectedPaths = new Set<string>();
	private itemEls = new Map<string, HTMLElement>();
	// Note previews load only for rows that scroll into view (#1).
	private previewObserver: IntersectionObserver | null = null;
	private previewWaiters = new Map<Element, () => void>();
	// Grid pictures (#16) load only for cells on screen, like note previews.
	private gridObserver: IntersectionObserver | null = null;
	/** Tiles of a big grid that are not drawn yet (#54); the selection keeps them. */
	private pendingGridPaths = new Set<string>();
	private gridWaiters = new Map<HTMLElement, () => void>();
	private gridVisible = new Set<HTMLElement>();
	private draggedPaths: string[] = [];
	private springTimer: number | null = null;
	private activeDropEl: HTMLElement | null = null;
	/** The row a touch or mouse release would land beside, and which side (1.0.92, Manual order). */
	private insertDrop: { path: string; after: boolean } | null = null;
	// True after a springOnce zone fired for the current hover.
	private springSpent = false;
	// Last finger position of a touch drag, to re-sync the drop target
	// after the header is rebuilt by a spring-navigate.
	private lastDragPoint: { x: number; y: number } | null = null;
	private dropZones = new WeakMap<HTMLElement, DropZoneOptions>();
	// Left-edge go-up strip, present only while items are dragged (#16, 1.0.80).
	private edgeStripEl: HTMLElement | null = null;
	private touchGhostEl: HTMLElement | null = null;
	// Old lists kept in the DOM while a drag runs, so the row the finger is on
	// still gets its end events (1.0.81, #16). Hidden, and removed at drag end.
	private parkedLists: HTMLElement[] = [];
	// Ghost size measured once at drag start, while the box sits at its
	// final width. Re-reading offsetWidth on every touchmove is unsafe:
	// once a transform is applied the measured width can collapse, and
	// the clamp then pins the box against the wrong edge.
	private touchGhostWidth = 0;
	// True while a grid cell or tile is dragged: its ghost is centred on the finger (#48).
	private touchGhostGrid = false;
	private touchGhostHeight = 0;
	// Picture edge of the grid being shown, so a grid drag ghost can reuse
	// the pictures already cached at that size (#16).
	private gridEdge = 0;
	private touchScrollTimer: number | null = null;
	private touchScrollSpeed = 0;
	// Latest finger point of a touch drag, and the animation frame that will
	// apply it. Touch moves only record the point; the ghost, drop target and
	// auto-scroll update once per frame, so the ghost is painted with the
	// newest finger position instead of trailing it.
	private pendingTouchPoint: { x: number; y: number } | null = null;
	private touchFrame: number | null = null;
	private showingRecents = false;
	private navBackStack: string[] = [];
	private navForwardStack: string[] = [];
	// Touch selection mode: entered from "Select" in the long-press menu.
	// While on, a tap toggles a row instead of opening it. Desktop keeps
	// its Ctrl/Cmd-click selection and never enters this mode.
	private selectionMode = false;
		private drawerHeaderObserver: MutationObserver | null = null;
	// Drawer open/close is a transform on the drawer container: a
	// ResizeObserver on that container fires on every open/close/tab
	// switch (its box changes) without watching class attributes, so it
	// cannot re-enter from our own class toggles (freeze-safe, 1.0.44).
	// NOTE (1.0.48): on 1.16.2 open/close is transform-only, so this
	// observer alone does not fire for open/close; the 1s re-check in
	// setupDrawerHeader is the reliable trigger.
	private drawerResizeObserver: ResizeObserver | null = null;
	private drawerResizeTarget: HTMLElement | null = null;
	private drawerWatchRoot: HTMLElement | null = null;
	private drawerInnerEl: HTMLElement | null = null;
	private drawerHeaderElCached: HTMLElement | null = null;
		private drawerSwitcherRendered = false;
	// Coalesced re-check scheduled from drawer mutations; cleared on close.
	private drawerReconcileTimer: number | null = null;
	private drawerHeaderHiddenByUs = false;
	// 1.0.48 ownership: only the instance that marked a node (or set
	// the body class) may unmark it, so background explorer leaves
	// cannot fight the visible one over the shared body class.
	private drawerMarkedHeaders = new Set<HTMLElement>();
	private drawerMarkedRoot: HTMLElement | null = null;
	private drawerBodyOwned = false;
	private lastTouchAt = 0;

	constructor(leaf: WorkspaceLeaf, plugin: MobileExplorerPlugin) {
		super(leaf);
		this.plugin = plugin;
		this.currentFolder = this.home;
	}

	/** The folder this device treats as the top of the explorer. */
	private get home(): TFolder {
		return this.plugin.getHomeFolder();
	}

	private isHome(folder: TFolder): boolean {
		return folder.path === this.home.path;
	}

	/**
	 * The folder the back button / swipe-back leads to, or null when there
	 * is nowhere to go up to. Navigation stops at the home folder (and at
	 * the vault root for folders outside the home subtree), except that a
	 * user who stepped down into home from its parent can step back out.
	 */
	private parentForNav(): TFolder | null {
		const parent = this.currentFolder.parent;
		if (!this.isHome(this.currentFolder)) return parent;
		const cameFrom = this.navBackStack[this.navBackStack.length - 1];
		return parent && parent.path === cameFrom ? parent : null;
	}

	/** Display name for a folder: the vault name for the root. */
	private locationName(folder: TFolder): string {
		return folder.isRoot() ? this.app.vault.getName() : folder.name;
	}

	getViewType() {
		return VIEW_TYPE;
	}
	getDisplayText() {
		return "Explorer";
	}
	getIcon() {
		return "folder";
	}

	// The new note whose first title letter is still to be capitalised (new-note
	// request, 2027-01-02): its path and the line of its empty H1.
	private newTitle: { path: string; line: number } | null = null;

	async onOpen() {
		// The first letter typed in a new note's title is capitalised (new-note
		// request, 2027-01-02). Only the note created here is watched.
		this.registerEvent(
			this.app.workspace.on("editor-change", (editor, info) =>
				this.capitaliseNewTitle(editor, info)
			)
		);
		const el = this.contentEl;
		el.empty();
		el.addClass("mobile-explorer-container");
		this.syncDisplaySize();

		this.headerEl = el.createDiv("mobile-explorer-header");
		this.wrapperEl = el.createDiv("mobile-explorer-wrapper");
		this.listEl = this.wrapperEl.createDiv("mobile-explorer-list");

		// Dropping on the list background (not on a folder row) moves the
		// dragged items into the folder currently being viewed.
		this.setupDropZone(this.wrapperEl, {
			canDrop: () =>
				!this.showingRecents &&
				(this.canReorderDragged() ||
					(this.canDropInto(this.currentFolder) &&
						this.draggedPaths.some(
							(p) =>
								this.app.vault.getAbstractFileByPath(p)?.parent?.path !==
								this.currentFolder.path
						))),
			onDrop: () => this.dropOnList(),
		});

		this.registerDragSafetyNet();
		this.registerVaultEvents();
		this.setupDrawerHeader();
		this.setupSwipeBack();
		this.setupMouseNav();

		// The vault index may still be loading when a restored leaf opens
		// (notably on mobile); resolving home before then falls back to the
		// vault root. Wait for the index so the configured home is honoured.
		this.app.workspace.onLayoutReady(() => {
			const active = this.app.workspace.getActiveFile();
			if (active?.parent) {
				this.setFolder(active.parent, active.path);
			} else {
				this.setFolder(this.home);
			}
		});
	}

	async onClose() {
		this.sortPanel.close();
		this.resetPreviewObserver();
		this.drawerHeaderObserver?.disconnect();
		this.drawerHeaderObserver = null;
		this.drawerResizeObserver?.disconnect();
		this.drawerResizeObserver = null;
		this.drawerResizeTarget = null;
		this.drawerWatchRoot = null;
		if (this.drawerReconcileTimer !== null) {
			window.clearTimeout(this.drawerReconcileTimer);
			this.drawerReconcileTimer = null;
		}
		const internalsHeader = this.mobileDrawerInternals().headerEl;
		if (internalsHeader && this.drawerMarkedHeaders.has(internalsHeader)) {
			this.setHeaderHidden(internalsHeader, false);
		}
		this.drawerMarkedHeaders.forEach((el) =>
			this.setHeaderHidden(el, false)
		);
		this.drawerMarkedHeaders.clear();
		this.drawerHeaderElCached = null;
		this.drawerMarkedRoot?.removeClass(DRAWER_OWNS_CLASS);
		this.drawerMarkedRoot = null;
		this.drawerInnerEl = null;
		if (this.drawerBodyOwned || this.drawerHeaderHiddenByUs) {
			this.drawerDoc().body.removeClass(DRAWER_HEADER_BODY_CLASS);
			this.drawerBodyOwned = false;
			this.drawerHeaderHiddenByUs = false;
		}
		this.drawerSwitcherRendered = false;
		this.cancelPendingRefresh();
		this.endOrphanedDrag(false);
	}

	// --- Mobile drawer header ---

	/**
	 * On mobile, Obsidian's drawer has its own header with the vault name,
	 * which repeats our root title in a different style. While this view
	 * is the visible mobile drawer tab, hide that header directly on the
	 * header element itself and let our root title open the vault switcher.
	 *
	 * The previous fix only toggled a class on an ancestor found with
	 * closest(".workspace-drawer") / closest(".workspace-drawer-inner") and
	 * relied on CSS `.mobile-explorer-owns-header .workspace-drawer-header`.
	 * On Obsidian 1.11+ mobile markup the header is not a descendant of the
	 * ancestor closest() returns for this view (it can be a sibling of the
	 * inner container, or the view sits in a nested container), so the class
	 * never matched the header and both headers showed. Marking the found
	 * element itself (1.0.38) still failed on device: the walk-up can miss
	 * the header entirely when Obsidian mounts it outside this view's
	 * ancestor chain. The robust fix (1.0.40) toggles a class on <body>
	 * while this view is the visible drawer tab, and CSS hides the header
	 * wherever it is mounted; the element is still located (now matching
	 * both the pre-1.11 and 1.11 header classes) for the vault switcher.
	 */
	private setupDrawerHeader() {
		if (this.isDesktop || !Platform.isMobile) return;
		// The drawer is sometimes not in its final place when onOpen runs.
		// Resolve lazily and retry once layout is ready.
		this.applyDrawerHeaderVisibility();
		this.app.workspace.onLayoutReady(() => {
			this.retargetDrawerObservers();
			this.applyDrawerHeaderVisibility();
		});
		// Tab switches and layout rebuilds are what change whether this view
		// is the visible drawer tab (a switch away must restore Obsidian's
		// header; a switch back must hide it again). Re-check through the
		// same coalesced 50ms reconcile as the mutation observer - never
		// synchronously - so these events cannot re-enter apply() or loop.
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", () => {
				this.scheduleDrawerReconcile();
				this.refreshEditedStats();
			})
		);
		this.registerEvent(
			this.app.workspace.on("layout-change", () => {
				this.scheduleDrawerReconcile();
			})
		);
		// Periodic re-check (1.0.47, Sidebar Manager pattern:
		// main.ts:93 `this.registerInterval(window.setInterval(() =>
		// this.refresh(), 2000))`). Drawer open/close is a transform, so
		// ResizeObserver never fires for it, and if apply() ran with
		// visible=false before layout was ready every event-driven
		// trigger could miss the moment and the state stayed wrong
		// forever (1.0.46 device screenshot). Re-checking through the
		// same coalesced 50ms reconcile every second self-heals within
		// a second; registerInterval cleans up automatically on unload,
		// and onClose still disconnects the observers and removes the
		// body class.
		this.registerInterval(
			window.setInterval(() => this.scheduleDrawerReconcile(), 1000)
		);
		// No IntersectionObserver (1.0.48): on Obsidian 1.16.2 the drawer
		// opens via transform motion, which intersection tracking cannot
		// see; applyDrawerHeaderVisibility() polls live geometry instead.
		// Obsidian can rebuild the drawer header (tab switch, sidebar
		// reopen) after we hid it. Watch the drawer subtree so a recreated
		// header gets hidden again while this tab stays visible. The
		// watched root is re-resolved on every apply: Obsidian can move
		// the view into its final drawer after onOpen, and watching the
		// node captured here would miss the rebuilt header entirely.
		// Only childList is observed (1.0.44): watching class attributes
		// while toggling classes on the watched drawer looped forever
		// and froze the app. Open/close re-evaluates via the 1s periodic
		// re-check (1.0.48) and the ResizeObserver below; no class
		// attributes are watched, so our own toggles cannot loop.
		if (typeof MutationObserver !== "undefined") {
			// Never re-enter apply synchronously from a mutation callback:
			// apply mutates the watched subtree (classes, header redraw),
			// which re-fires the observer — on Android that loop presents
			// as a frozen app (1.0.44). Coalesce to one deferred re-check.
			this.drawerHeaderObserver = new MutationObserver(() => {
				this.scheduleDrawerReconcile();
			});
			this.retargetDrawerObservers();
		}
		// Drawer-open re-check (1.0.46, corrected in 1.0.48): on 1.16.2 the
		// drawer opens by transform motion with no box change and no
		// open/close class, so neither IntersectionObserver nor
		// ResizeObserver fires for open/close, and the childList observer
		// cannot see a transform change at all. The 1s periodic re-check
		// in setupDrawerHeader is the reliable trigger; this observer
		// only catches genuine resizes. No class attributes are watched,
		// so our own toggles cannot loop.
		if (typeof ResizeObserver !== "undefined") {
			this.drawerResizeObserver = new ResizeObserver(() => {
				this.scheduleDrawerReconcile();
			});
			this.retargetDrawerResizeObserver();
		}
	}

	/**
	 * Point the mutation observer at the current drawer tab root (or
	 * the document body before the view is placed). No-op when the
	 * target has not changed, so repeated applies stay cheap.
	 */
	private retargetDrawerObservers() {
		// Observers are created after the first apply() calls in
		// setupDrawerHeader; until they exist there is nothing to
		// point anywhere, and recording the target now would make
		// the real retarget below a no-op.
		if (!this.drawerHeaderObserver) return;
		const target =
			this.findDrawerTabRoot() ??
			this.containerEl.closest<HTMLElement>(
				".workspace-drawer, .workspace-drawer-inner"
			) ??
			this.mobileDrawerInternals().containerEl ??
			this.drawerDoc().body;
		if (target === this.drawerWatchRoot) return;
		this.drawerWatchRoot = target;
		this.drawerHeaderObserver.disconnect();
		// ONE observer only, on the drawer element itself (1.0.44):
		// the old class observer watched the drawer for class changes
		// while apply() toggled classes on that same element — a
		// self-triggering loop. Watching childList on the tab root
		// still catches a rebuilt header; open/close is covered by the
		// 1s periodic re-check (1.0.48). Attributes are NOT
		// observed, so our own class toggles cannot re-enter.
		this.drawerHeaderObserver.observe(target, {
			childList: true,
			subtree: true,
		});
		// Keep the resize trigger on the same drawer container (1.0.46).
		this.retargetDrawerResizeObserver();
	}

	/**
	 * Point the ResizeObserver at the mobile drawer container (the
	 * internals containerEl, else the closest drawer element). Opening
	 * or closing the drawer transforms this box, so the observer fires
	 * on every open/close without watching class attributes. Re-resolved
	 * on every apply/retarget; no-op when unchanged or when the observer
	 * does not exist yet.
	 */
	private retargetDrawerResizeObserver() {
		if (!this.drawerResizeObserver) return;
		const target =
			this.mobileDrawerInternals().containerEl ??
			this.containerEl.closest<HTMLElement>(
				".workspace-drawer, .workspace-drawer-inner"
			) ??
			this.findDrawerTabRoot();
		if (!target || target === this.drawerResizeTarget) return;
		this.drawerResizeTarget = target;
		this.drawerResizeObserver.disconnect();
		this.drawerResizeObserver.observe(target);
	}

	/**
	 * Coalesce drawer-mutation callbacks into one deferred re-check.
	 * applyDrawerHeaderVisibility() mutates the watched subtree, so
	 * calling it synchronously from the observer re-fires the observer;
	 * deferring + coalescing breaks that loop (freeze fix, 1.0.44).
	 */
	private scheduleDrawerReconcile() {
		if (this.drawerReconcileTimer !== null) return;
		this.drawerReconcileTimer = window.setTimeout(() => {
			this.drawerReconcileTimer = null;
			this.applyDrawerHeaderVisibility();
		}, 50);
	}

	/**
	 * The mobile drawer's undocumented internals, read defensively
	 * (the Sidebar Manager pattern, obsidian-internals.ts): the
	 * left split IS the mobile drawer, and its `headerEl` holds the
	 * vault name / switcher, file counts, settings and pin buttons.
	 * DOM walks miss this element when Obsidian mounts it outside
	 * this view's ancestor chain, which is how the duplicate header
	 * survived the 1.0.40 body-class fix on current builds. Every
	 * field is optional: a missing field just falls back to the DOM
	 * search, never throws.
	 */
	/**
	 * The document that actually holds the drawer (1.0.50). Device
	 * diagnostic on Obsidian 1.16.2 Android (body class
	 * has-sidebar-web-view) showed zero drawer elements in
	 * activeDocument while leftSplit's drawer nodes were connected
	 * elsewhere, so every drawer query must use the drawer's own
	 * ownerDocument, never activeDocument.
	 */
	private drawerDoc(): Document {
		return (
			this.mobileDrawerInternals().containerEl?.ownerDocument ??
			this.containerEl.ownerDocument ??
			activeDocument
		);
	}

	/** The document this view renders in (the sidebar WebView on Android 1.16+). */
	private viewDoc(): Document {
		return this.containerEl.ownerDocument;
	}

	/**
	 * Global safety net for a drag (1.0.81, #16). The row the finger started on
	 * can be removed by a list change, and then its own end events never come.
	 * The document hears the lift, the cancel and the hidden-app events instead,
	 * and ends the drag once. Registered with the view, so Obsidian removes it on close.
	 */
	private registerDragSafetyNet() {
		const doc = this.viewDoc();
		// pointercancel is not listened to: a browser can send it while a
		// drag is running, and it must not end the drag (#16).
		this.registerDomEvent(doc, "touchend", () => this.endOrphanedDrag(true));
		this.registerDomEvent(doc, "pointerup", () => this.endOrphanedDrag(true));
		for (const type of ["touchcancel", "dragend"] as const) {
			this.registerDomEvent(doc, type, () => this.endOrphanedDrag(false));
		}
		this.registerDomEvent(doc, "visibilitychange", () => {
			if (doc.hidden) this.endOrphanedDrag(false);
		});
	}

	/** Ends a drag that is still running, with or without a drop. Does nothing otherwise. */
	private endOrphanedDrag(drop: boolean) {
		if (!this.touchGhostEl && this.draggedPaths.length === 0 && !this.edgeStripEl) return;
		this.endTouchDrag(drop);
	}

	/** Removes every drop highlight in the view, including ones on rows that were replaced. */
	private clearDropHighlights() {
		this.containerEl
			.querySelectorAll<HTMLElement>(".is-drop-target")
			.forEach((el) => el.removeClass("is-drop-target"));
		this.clearInsertLine();
	}

	/** Removes the thin insertion line from every row (1.0.90). */
	private clearInsertLine() {
		this.insertDrop = null;
		this.listEl
			.querySelectorAll<HTMLElement>(".is-insert-above, .is-insert-below")
			.forEach((el) => el.removeClass("is-insert-above", "is-insert-below"));
		this.listEl
			.querySelectorAll<HTMLElement>(".is-insert-start, .is-insert-end")
			.forEach((el) => el.removeClass("is-insert-start", "is-insert-end"));
	}

	/**
	 * The thin line above or below the row a release would land beside (1.0.90).
	 * It shows only when the list background is the drop target (a note row, or
	 * a folder that cannot take the drop), on the half of the row the finger is
	 * on. A folder row that takes the drop keeps its own highlight instead, and
	 * an empty area shows nothing.
	 */
	private syncInsertLine(x: number, y: number) {
		this.clearInsertLine();
		if (this.activeDropEl !== this.wrapperEl) return;
		const node = this.viewDoc().elementFromPoint(x, y);
		// A file tile in the Grid (#48): the line on its start or end side, as tall as the tile.
		// Only when a release reorders (Manual order); empty space and folder
		// tiles (which take the drop themselves) show nothing.
		const tile = node?.closest<HTMLElement>(".mobile-explorer-grid-item.is-file");
		if (tile && this.listEl.contains(tile)) {
			if (!this.canReorderDragged()) return;
			const rect = tile.getBoundingClientRect();
			const after = tileInsertAfter(x, rect.left + rect.width / 2, this.isRtl());
			tile.addClass(after ? "is-insert-end" : "is-insert-start");
			for (const [path, el] of this.itemEls) {
				if (el === tile) {
					this.insertDrop = { path, after };
					break;
				}
			}
			return;
		}
		const row = node?.closest<HTMLElement>(".mobile-explorer-item");
		if (!row || !this.listEl.contains(row)) return;
		const rect = row.getBoundingClientRect();
		const after = y >= rect.top + rect.height / 2;
		row.addClass(after ? "is-insert-below" : "is-insert-above");
		// The row's path, so a release in Manual order knows where to put the items (1.0.92).
		for (const [path, el] of this.itemEls) {
			if (el === row) {
				this.insertDrop = { path, after };
				break;
			}
		}
	}

	/**
	 * True when every dragged item is in the folder on screen and the sort is
	 * Manual: a release on the list then reorders them (1.0.92).
	 */
	private canReorderDragged(): boolean {
		if (this.plugin.settings.sortOrder !== "manual") return false;
		if (this.showingRecents || this.draggedPaths.length === 0) return false;
		return this.draggedPaths.every(
			(p) => this.app.vault.getAbstractFileByPath(p)?.parent?.path === this.currentFolder.path
		);
	}

	/**
	 * A release on the list background. In Manual order, the dragged items
	 * from this folder move to the insertion point; anything else moves into
	 * the folder as before.
	 */
	private dropOnList() {
		const insert = this.insertDrop;
		if (insert && this.canReorderDragged()) {
			this.reorderDragged(insert.path, insert.after);
			return;
		}
		void this.moveItemsToFolder(this.draggedPaths, this.currentFolder);
	}

	/** Saves the new order of this folder with the dragged items placed beside the target row. */
	private reorderDragged(targetPath: string, after: boolean) {
		const folder = this.currentFolder;
		const visible = this.visibleChildren(folder).map((f) => f.path);
		const next = placeMoved(visible, this.draggedPaths, targetPath, after);
		if (next.every((p, i) => p === visible[i])) return;
		void this.plugin.setManualOrder(this.folderKey(folder), next);
	}

	/** Removes the old lists that were kept while a drag ran. */
	private releaseParkedLists() {
		for (const list of this.parkedLists) list.remove();
		this.parkedLists = [];
	}

	/** Size of `doc`'s viewport: the visual viewport (what touch coordinates use) first. */
	private viewportSize(doc: Document): { vw: number; vh: number } {
		const win = doc.defaultView ?? activeWindow;
		const visual = win.visualViewport;
		return {
			vw: visual?.width || doc.documentElement.clientWidth || win.innerWidth,
			vh: visual?.height || doc.documentElement.clientHeight || win.innerHeight,
		};
	}

	/**
	 * Hide/show one header node (1.0.50): class for older builds plus
	 * an inline display:none, which works even when our
	 * stylesheet is not injected into the drawer's document. Only the
	 * style attribute changes, and the observer watches childList only,
	 * so this cannot loop (1.0.44 freeze rules).
	 */
	private setHeaderHidden(el: HTMLElement, hidden: boolean) {
		if (hidden) {
			el.addClass(DRAWER_HIDE_CLASS);
			if (el.style.getPropertyValue("display") !== "none") {
				el.setCssProps({ display: "none" });
			}
		} else {
			el.removeClass(DRAWER_HIDE_CLASS);
			if (el.style.getPropertyValue("display") === "none") {
				el.setCssProps({ display: "" });
			}
		}
	}

	private mobileDrawerInternals(): {
		containerEl: HTMLElement | null;
		headerEl: HTMLElement | null;
		innerEl: HTMLElement | null;
		collapsed: boolean | null;
		currentTab: number | null;
		children: unknown[] | null;
		readable: boolean;
	} {
		const none = {
			containerEl: null,
			headerEl: null,
			innerEl: null,
			collapsed: null,
			currentTab: null,
			children: null,
			readable: false,
		};
		try {
			const split = this.app.workspace.leftSplit as unknown as
				| {
					type?: string;
					containerEl?: HTMLElement;
					headerEl?: HTMLElement;
					innerEl?: HTMLElement;
					collapsed?: boolean;
					currentTab?: number;
					children?: unknown[];
				}
				| null;
			if (!split) return none;
			// 1.0.46: do not gate on the exact `type` string. On some builds
			// the left split is the drawer without type "mobile-drawer" (or
			// the type was renamed); the old strict gate returned all-null
			// and silently disabled every internals path, including the
			// headerEl hide. Accept the split when it carries drawer
			// evidence (headerEl / tabsContainerEl / children+currentTab),
			// and let `readable` record whether the full shape was present
			// so callers know how much to trust a negative answer.
			const raw = split as unknown as {
				tabsContainerEl?: HTMLElement;
				tabsListEl?: HTMLElement;
			};
			const hasDrawerEvidence =
				split.type === "mobile-drawer" ||
				!!split.headerEl ||
				!!raw.tabsContainerEl ||
				!!raw.tabsListEl ||
				(Array.isArray(split.children) && typeof split.currentTab === "number");
			if (!hasDrawerEvidence) return none;
			const readable =
				Array.isArray(split.children) &&
				typeof split.currentTab === "number" &&
				!!split.headerEl;
			return {
				containerEl: split.containerEl ?? null,
				headerEl: split.headerEl ?? null,
				innerEl: split.innerEl ?? null,
				collapsed:
					typeof split.collapsed === "boolean" ? split.collapsed : null,
				currentTab: typeof split.currentTab === "number" ? split.currentTab : null,
				children: Array.isArray(split.children) ? split.children : null,
				readable,
			};
		} catch {
			return none;
		}
	}

	/**
	 * The drawer/tab container that owns both this view and Obsidian's
	 * drawer header. Walk up from the view and take the nearest ancestor
	 * that actually contains a .workspace-drawer-header; that ancestor is
	 * the one whose header belongs to the visible tab. Falls back to the
	 * document's left drawer header on mobile when no ancestor matches.
	 */
	private findDrawerTabRoot(): HTMLElement | null {
		const internals = this.mobileDrawerInternals();
		if (internals.innerEl?.isConnected) return internals.innerEl;
		if (
			internals.containerEl?.isConnected &&
			internals.headerEl?.isConnected
		)
			return internals.containerEl;
		let node: HTMLElement | null = this.containerEl;
		const rootBody = this.drawerDoc().body;
		while (node && node !== rootBody) {
			if (node.querySelector?.(DRAWER_HEADER_SELECTOR)) return node;
			node = node.parentElement;
		}
		return null;
	}

	/**
	 * Locate Obsidian's drawer header for this view's drawer. Prefers the
	 * header inside the tab root found above; otherwise falls back to the
	 * header belonging to the left mobile drawer in the document. Returns
	 * null (never throws) when no header exists yet.
	 */
	private findDrawerHeader(): HTMLElement | null {
		// Current builds: the drawer internals name the header element
		// directly (Sidebar Manager reads `headerEl` the same way). It
		// is the same element the selector below matches, so this also
		// keeps the vault-switcher click working when DOM walks miss.
		const internalsHeader = this.mobileDrawerInternals().headerEl;
		if (internalsHeader?.isConnected) return internalsHeader;
		const root = this.findDrawerTabRoot();
		const inRoot = root?.querySelector<HTMLElement>(DRAWER_HEADER_SELECTOR);
		if (inRoot) return inRoot;
		// Fallbacks: the mobile drawer in the document. Only used when
		// this view is connected; the visibility guard decides whether
		// the header is actually hidden, so a wrong-subtree match here
		// cannot hide another drawer's header spuriously.
		if (!this.containerEl.isConnected) return null;
		const doc = this.drawerDoc();
		const drawer =
			doc.querySelector<HTMLElement>(".workspace-drawer.mod-primary") ??
		doc.querySelector<HTMLElement>(".workspace-drawer.mod-left") ??
			doc.querySelector<HTMLElement>(".workspace-drawer") ??
			doc.querySelector<HTMLElement>(".workspace-drawer-inner");
		const found = drawer?.querySelector<HTMLElement>(DRAWER_HEADER_SELECTOR) ?? null;
		if (found) return found;
		// Last resort: any drawer header in the document (Obsidian may
		// mount it outside the drawer subtree this view can reach).
		return doc.querySelector<HTMLElement>(DRAWER_HEADER_SELECTOR);
	}

	/**
	 * Show/hide Obsidian's drawer header to match whether this explorer is
	 * the visible mobile drawer tab. Marks the header element itself (and
	 * keeps the legacy ancestor class for older markup), and cleans up the
	 * previously marked header when the target moves.
	 */
	private applyDrawerHeaderVisibility() {
		if (this.isDesktop || !Platform.isMobile) return;
		this.retargetDrawerObservers();
		const header = this.findDrawerHeader();
		if (header !== this.drawerHeaderElCached) {
			this.drawerSwitcherRendered = false;
			this.drawerHeaderElCached = header;
		}
		this.retargetDrawerResizeObserver();
		const root = this.findDrawerTabRoot();
		if (root !== this.drawerInnerEl) {
			this.drawerInnerEl = root;
		}
		// Visibility (1.0.48, verified against the official Obsidian
		// 1.16.2 APK app.js/app.css): the drawer opens by translating
		// its container (motion targets on the root split and the
		// innerEl opacity) - no box change and no open/close class -
		// so neither IntersectionObserver nor ResizeObserver fires for
		// open/close, and enhance.js isShown() (offsetParent-based)
		// cannot see transforms either. The 1s periodic re-check is
		// the reliable trigger; decide from live state every apply.
		const internals = this.mobileDrawerInternals();
		const drawerEl =
			this.containerEl.closest<HTMLElement>(".workspace-drawer") ??
			internals.containerEl;
		const rect = this.containerEl.getBoundingClientRect();
		const onScreen =
			this.containerEl.isConnected &&
			this.containerEl.getClientRects().length > 0 &&
			rect.width > 0 &&
			rect.height > 0 &&
			rect.right > 0 &&
			rect.bottom > 0 &&
			rect.left < (this.drawerDoc().defaultView ?? window).innerWidth &&
			rect.top < (this.drawerDoc().defaultView ?? window).innerHeight;
		const drawerDisplayNone = drawerEl
			? drawerEl.style.display === "none"
			: true;
		const currentTab = this.isCurrentDrawerTab();
		const visible =
			currentTab === true ||
			(onScreen && internals.collapsed !== true && !drawerDisplayNone) ||
			(onScreen && this.isViewInOpenDrawerDom());
		// Opening the drawer after editing a note counts as leaving it (#5).
		if (visible && onScreen) this.refreshEditedStats();
		// Mark every header node in the document while hiding (a
		// rebuilt or duplicate node cannot slip past), and unmark
		// only nodes this instance marked. Guarded toggles only
		// (1.0.44 freeze rules): a class changes solely when the
		// wanted state differs, so the childList observer cannot
		// re-enter from our own writes.
		const targets = new Set<HTMLElement>();
		if (header) targets.add(header);
		if (internals.headerEl) targets.add(internals.headerEl);
		if (visible) {
			this.drawerDoc()
				.querySelectorAll<HTMLElement>(DRAWER_HEADER_SELECTOR)
				.forEach((el) => targets.add(el));
		}
		targets.forEach((el) => {
			const marked = this.drawerMarkedHeaders.has(el);
			if (visible && !marked) {
				this.setHeaderHidden(el, true);
				this.drawerMarkedHeaders.add(el);
			} else if (visible && marked) {
				// Obsidian may reset inline style on reopen; re-assert.
				this.setHeaderHidden(el, true);
			} else if (!visible && marked) {
				this.setHeaderHidden(el, false);
				this.drawerMarkedHeaders.delete(el);
			}
		});
		// Unmark any previously marked node that is no longer a target
		// (for example after Obsidian rebuilds the header) so a stale
		// node cannot stay hidden after this tab stops being visible.
		if (!visible) {
			this.drawerMarkedHeaders.forEach((el) => {
				this.setHeaderHidden(el, false);
			});
			this.drawerMarkedHeaders.clear();
		}
		// The switcher root follows the same ownership rule: only
		// this instance's own mark is ever removed.
		if (root) {
			if (visible && this.drawerMarkedRoot !== root) {
				root.addClass(DRAWER_OWNS_CLASS);
				this.drawerMarkedRoot = root;
			} else if (!visible && this.drawerMarkedRoot === root) {
				root.removeClass(DRAWER_OWNS_CLASS);
				this.drawerMarkedRoot = null;
			}
		}
		// Body class: only the instance that set it may clear it, so
		// a background explorer leaf cannot unhide the header while
		// the visible explorer needs it hidden (multi-leaf fight).
		const body = this.drawerDoc().body;
		if (visible && !this.drawerBodyOwned) {
			if (!body.hasClass(DRAWER_HEADER_BODY_CLASS)) {
				body.addClass(DRAWER_HEADER_BODY_CLASS);
			}
			this.drawerBodyOwned = true;
		} else if (!visible && this.drawerBodyOwned) {
			body.removeClass(DRAWER_HEADER_BODY_CLASS);
			this.drawerBodyOwned = false;
		}
		this.drawerHeaderHiddenByUs = visible;
		if (visible && header && !this.drawerSwitcherRendered) {
			this.drawerSwitcherRendered = true;
			this.renderHeader();
		} else if (!header) {
			this.drawerSwitcherRendered = false;
		}
}

	/**
	 * Whether this view's leaf is the mobile drawer's current tab,
	 * read from the drawer internals (Sidebar Manager pattern:
	 * `drawer.children[drawer.currentTab]`, main.ts:434). Returns null
	 * when the internals do not name this leaf, so callers fall back
	 * to the DOM checks. Callers must check `readable` before trusting
	 * a false (see applyDrawerHeaderVisibility precedence, 1.0.46).
	 */
	private isCurrentDrawerTab(): boolean | null {
		const internals = this.mobileDrawerInternals();
		if (
			!internals.children ||
			internals.currentTab === null ||
			!internals.children.includes(this.leaf)
		) {
			return null;
		}
		return internals.children[internals.currentTab] === this.leaf;
	}

	/**
	 * DOM-only open/closed check (no internals). Kept separate so a
	 * guessed internals shape can never veto positive DOM evidence:
	 * the drawer element is found via closest() or the internals
	 * containerEl, an explicit open class wins, an explicit closed
	 * class settles it the other way, otherwise the drawer's own box
	 * must overlap the viewport.
	 */
	private isViewInOpenDrawerDom(): boolean {
		const drawer =
			this.containerEl.closest<HTMLElement>(".workspace-drawer") ??
			this.containerEl.closest<HTMLElement>(".workspace-drawer-inner") ??
			this.mobileDrawerInternals().containerEl;
		if (!drawer) return false;
		// Obsidian marks the open drawer with is-open / mod-open in recent
		// versions. Any of these classes settles it immediately.
		if (
			drawer.hasClass("is-open") ||
			drawer.hasClass("mod-open") ||
			drawer.hasClass("is-visible")
		) {
			return true;
		}
		// Explicit closed markers settle it the other way.
		if (
			drawer.hasClass("is-collapsed") ||
			drawer.hasClass("is-sidedock-collapsed") ||
			drawer.hasClass("is-closed") ||
			drawer.hasClass("mod-closed") ||
			drawer.hasClass("is-hidden")
		) {
			return false;
		}
		// No state class either way: the drawer's own box must overlap
		// the viewport (a closed transform-driven drawer sits outside).
		const rect = drawer.getBoundingClientRect();
		return (
			rect.width > 0 &&
			rect.height > 0 &&
			rect.bottom > 0 &&
			rect.right > 0 &&
			rect.top < window.innerHeight &&
			rect.left < window.innerWidth
		);
	}

	/**
	 * Backward-compatible combined check: fully-readable internals
	 * decide, otherwise the DOM check. Prefer the explicit precedence
	 * in applyDrawerHeaderVisibility() for new code.
	 */
	private isViewInOpenDrawer(): boolean {
		const current = this.isCurrentDrawerTab();
		if (current !== null && this.mobileDrawerInternals().readable) {
			return current;
		}
		return this.isViewInOpenDrawerDom();
	}

	/**
	 * Read-only snapshot for the "Header diagnostic" command (1.0.49).
	 * Builds text only: it never calls applyDrawerHeaderVisibility,
	 * never toggles a class and never mutates plugin state, so it is
	 * safe to run with the drawer open or closed. The command in
	 * main.ts calls this on every explorer leaf and concatenates the
	 * reports, so each leaf gets its own section.
	 */
	buildHeaderDiagnosticReport(): string {
		const doc = activeDocument;
		const win = doc.defaultView ?? window;
		const lines: string[] = [];
		const fmtRect = (el: Element | null): string => {
			if (!el) return "none";
			const r = el.getBoundingClientRect();
			return (
				`x=${Math.round(r.x)} y=${Math.round(r.y)} ` +
				`w=${Math.round(r.width)} h=${Math.round(r.height)} ` +
				`left=${Math.round(r.left)} right=${Math.round(r.right)} ` +
				`top=${Math.round(r.top)} bottom=${Math.round(r.bottom)}`
			);
		};
		const classesOf = (el: Element | null): string =>
			el ? (el.getAttribute("class") ?? "") : "none";
		const computedOf = (el: Element | null): string => {
			if (!el) return "none";
			const cs = win.getComputedStyle(el);
			return (
				`display=${cs.display} transform=${cs.transform} ` +
				`opacity=${cs.opacity} visibility=${cs.visibility}`
			);
		};
		lines.push("Mobile Explorer header diagnostic (1.0.50, read-only)");
		lines.push(`time=${new Date().toISOString()}`);
		lines.push(`pluginVersion=${this.plugin.manifest.version}`);
		lines.push(
			`platformIsMobile=${String(Platform.isMobile)} isDesktop=${String(this.isDesktop)}`
		);
		lines.push(`innerWidth=${win.innerWidth} innerHeight=${win.innerHeight}`);
		lines.push(`bodyClasses=${doc.body.getAttribute("class") ?? ""}`);
		lines.push(
			`bodyHasHideClass=${String(doc.body.hasClass(DRAWER_HEADER_BODY_CLASS))}`
		);
		// Every drawer/vault-profile element currently in the document:
		// this is what shows whether the visible vault-name bar is the
		// node our selectors and CSS rules actually target.
		const drawerish = doc.querySelectorAll(
			'[class*="drawer"], [class*="sidedock-vault-profile"], [class*="vault-switcher"]'
		);
		lines.push(`drawerishElementCount=${drawerish.length}`);
		drawerish.forEach((el, index) => {
			if (index >= 80) return;
			const drawer = el.closest(".workspace-drawer");
			lines.push(
				`drawerish[${index}] tag=${el.tagName} classes=${classesOf(el)} ` +
					`rect=${fmtRect(el)} computed=${computedOf(el)} ` +
					`closestDrawer=${drawer ? classesOf(drawer) : "none"} ` +
					`hasHideClass=${String(el.hasClass(DRAWER_HIDE_CLASS))}`
			);
		});
		// 1.0.50: which document holds the drawer, and what the
		// header looks like in THAT document (read-only).
		const dDoc = this.drawerDoc();
		const dWin = dDoc.defaultView ?? win;
		const dComputed = (el: Element | null): string => {
			if (!el) return "none";
			const cs = dWin.getComputedStyle(el);
			return `display=${cs.display} transform=${cs.transform} opacity=${cs.opacity} visibility=${cs.visibility}`;
		};
		lines.push(
			`docs drawerDoc===document=${String(dDoc === document)} drawerDoc===activeDocument=${String(dDoc === activeDocument)} ` +
				`leafDoc===document=${String(this.containerEl.ownerDocument === document)} leafDoc===drawerDoc=${String(this.containerEl.ownerDocument === dDoc)} ` +
				`windowFrames=${window.frames.length}`
		);
		lines.push(`drawerDoc url=${dDoc.URL} bodyClasses=${dDoc.body?.getAttribute("class") ?? "none"}`);
		lines.push(`drawerDoc size=${dWin.innerWidth}x${dWin.innerHeight}`);
		const ourCss = Array.from(dDoc.querySelectorAll("style")).some((st) =>
			(st.textContent ?? "").includes(DRAWER_HIDE_CLASS)
		);
		lines.push(`drawerDoc hasOurStylesheet=${String(ourCss)}`);
		const dHeaders = dDoc.querySelectorAll<HTMLElement>(DRAWER_HEADER_SELECTOR);
		lines.push(`drawerDoc headerCount=${dHeaders.length}`);
		dHeaders.forEach((el, i) => {
			if (i >= 20) return;
			lines.push(
				`drawerDoc header[${i}] tag=${el.tagName} classes=${classesOf(el)} inlineStyle=${el.getAttribute("style") ?? ""} rect=${fmtRect(el)} computed=${dComputed(el)} text=${(el.textContent ?? "").trim().slice(0, 40)}`
			);
		});
		const dDrawerish = dDoc.querySelectorAll('[class*="drawer"]');
		lines.push(`drawerDoc drawerishCount=${dDrawerish.length}`);
		dDrawerish.forEach((el, i) => {
			if (i >= 40) return;
			lines.push(`drawerDoc drawerish[${i}] tag=${el.tagName} classes=${classesOf(el)} rect=${fmtRect(el)} computed=${dComputed(el)}`);
		});
		// Drawer internals as this leaf reads them (no state changes).
		const internals = this.mobileDrawerInternals();
		const rawSplit = this.app.workspace.leftSplit as unknown as
			| {
					type?: string;
					collapsed?: boolean;
					currentTab?: number;
					children?: unknown[];
			  }
			| null;
		lines.push(
			`leftSplit type=${rawSplit?.type ?? "none"} collapsed=${String(rawSplit?.collapsed ?? "none")} ` +
				`currentTab=${String(rawSplit?.currentTab ?? "none")} children=${rawSplit?.children?.length ?? "none"}`
		);
		lines.push(
			`leftSplit headerEl classes=${classesOf(internals.headerEl)} connected=${String(internals.headerEl?.isConnected ?? false)} rect=${fmtRect(internals.headerEl)} computed=${computedOf(internals.headerEl)}`
		);
		lines.push(
			`leftSplit containerEl classes=${classesOf(internals.containerEl)} innerEl classes=${classesOf(internals.innerEl)}`
		);
		// This leaf's own live state.
		const drawerEl =
			this.containerEl.closest<HTMLElement>(".workspace-drawer") ??
			internals.containerEl;
		const innerEl =
			internals.innerEl ??
			this.containerEl.closest<HTMLElement>(".workspace-drawer-inner") ??
			this.drawerInnerEl;
		lines.push(
			`leaf containerClasses=${classesOf(this.containerEl)} rect=${fmtRect(this.containerEl)} clientRects=${this.containerEl.getClientRects().length} connected=${String(this.containerEl.isConnected)}`
		);
		lines.push(
			`leaf isViewInOpenDrawerDom=${String(this.isViewInOpenDrawerDom())} isCurrentDrawerTab=${String(this.isCurrentDrawerTab())} internalsCollapsed=${String(internals.collapsed)} internalsReadable=${String(internals.readable)}`
		);
		lines.push(
			`leaf drawerEl classes=${classesOf(drawerEl)} computed=${computedOf(drawerEl)} inlineDisplay=${drawerEl?.style.display ?? "none"}`
		);
		lines.push(
			`leaf innerEl classes=${classesOf(innerEl)} computed=${computedOf(innerEl)}`
		);
		lines.push(
			`leaf drawerHeaderHiddenByUs=${String(this.drawerHeaderHiddenByUs)} drawerBodyOwned=${String(this.drawerBodyOwned)} markedHeaderCount=${this.drawerMarkedHeaders.size}`
		);
		lines.push(
			`leaf headerNow classes=${classesOf(this.drawerHeaderElCached)} hasHideClass=${String(this.drawerHeaderElCached?.hasClass(DRAWER_HIDE_CLASS) ?? false)} computed=${computedOf(this.drawerHeaderElCached)}`
		);
		return lines.join("\n") + "\n";
	}

	/**
	 * Obsidian's own drawer header (vault name), or null. Used for the
	 * vault switcher; never throws when the header does not exist yet.
	 */
	private drawerHeaderEl(): HTMLElement | null {
		return this.drawerHeaderElCached ?? this.findDrawerHeader();
	}

	/** Open Obsidian's vault switcher the way its own header would. */
	private openVaultSwitcher() {
		const header = this.drawerHeaderEl();
		const select = header?.querySelector<HTMLSelectElement>("select");
		if (select) {
			try {
				const picker = select as HTMLSelectElement & {
					showPicker?: () => void;
				};
				if (typeof picker.showPicker === "function") {
					picker.showPicker();
					return;
				}
			} catch {
				/* fall through */
			}
		}
		const target =
			header?.querySelector<HTMLElement>(
				DRAWER_HEADER_SWITCHER_SELECTOR
			) ?? null;
		if (target) {
			target.click();
			return;
		}
		const app = this.app as typeof this.app & { openVaultChooser?: () => void };
		if (typeof app.openVaultChooser === "function") app.openVaultChooser();
	}

	revealFile(file: TFile) {
		if (file.parent) {
			this.setFolder(file.parent, file.path);
		}
	}

	onSettingsChanged() {
		this.renderHeader();
		// The Recents entry can be switched off in settings.
		if (!this.plugin.settings.showRecents && this.showingRecents) {
			this.showingRecents = false;
			this.renderHeader();
		}
		this.debouncedRefresh();
	}

	onSortChanged() {
		this.renderHeader();
		this.debouncedRefresh();
	}

	/**
	 * Auto-reveal: follow a note opened anywhere into its folder and
	 * highlight it. Skipped while the user is busy in the explorer
	 * (renaming, selecting, dragging, animating) or browsing Recents.
	 */
	autoRevealFile(file: TFile) {
		if (!file.parent) return;
		if (
			this.isAnimating ||
			this.isRenaming() ||
			this.selectionMode ||
			this.draggedPaths.length > 0 ||
			this.showingRecents
		) {
			return;
		}
		if (file.parent.path === this.currentFolder.path) {
			const el = this.itemEls.get(file.path);
			if (el) this.highlightItem(el);
			return;
		}
		this.setFolder(file.parent, file.path);
	}

	private highlightItem(el: HTMLElement) {
		el.addClass("is-highlighted");
		el.scrollIntoView({ block: "center" });
		window.setTimeout(() => el.removeClass("is-highlighted"), 1000);
	}

	/**
	 * The device's home folder changed. Jump to the new home, or, when home
	 * merely moved or appeared/disappeared, redraw in place. The list only
	 * depends on home for its Recents entry, so that redraw goes through the
	 * debounce and coalesces with the refresh the vault event itself causes.
	 */
	onHomeChanged(navigate: boolean) {
		if (navigate) {
			this.setFolder(this.home);
		} else {
			this.renderHeader();
			this.debouncedRefresh();
		}
	}

	/**
	 * Size and attachment count (#5) update after the user leaves an edited
	 * note (opens another note or the drawer), not on every keystroke (owner, 2026-12-30).
	 */
	private refreshEditedStats() {
		if (!this.noteEdited) return;
		// Any edit may change a subfolder's size, so do not filter by folder.
		this.noteEdited = false;
		if (showsFileStats(this.plugin.settings)) this.debouncedRefresh();
	}

	// --- Vault events ---

	private registerVaultEvents() {
		this.registerEvent(
			this.app.vault.on("modify", (file) => {
				if (file instanceof TFile) this.noteEdited = true;
			})
		);
		// Embeds are only known once the metadata cache has indexed the vault.
		this.registerEvent(
			this.app.metadataCache.on("resolved", () => {
				if (
					(this.plugin.settings.showAttachmentCount ||
						this.plugin.settings.showNotePreview) &&
					!this.refreshedAfterFirstResolve
				) {
					this.refreshedAfterFirstResolve = true;
					this.debouncedRefresh();
				}
			})
		);
		// Preview text and thumbnails follow note edits: the cache entry
		// drops and the visible row refills in place (#1).
		this.registerEvent(
			this.app.metadataCache.on("changed", (file) => {
				invalidateNotePreview(file.path);
				if (this.isPathInCurrentFolder(file.path)) {
					this.updateNotePreview(file);
				}
			})
		);
		// Text files have no metadata events, so their edits refresh here (#1).
		this.registerEvent(
			this.app.vault.on("modify", (file) => {
				if (!(file instanceof TFile) || !isPlainTextExtension(file.extension)) {
					return;
				}
				invalidateNotePreview(file.path);
				if (this.isPathInCurrentFolder(file.path)) {
					this.updateNotePreview(file);
				}
			})
		);
		this.registerEvent(
			this.app.vault.on("create", (file) => {
				if (this.showingRecents || this.isPathInCurrentFolder(file.path)) {
					this.debouncedRefresh();
				} else this.updateSubfolderCount(file.path);
			})
		);
		this.registerEvent(
			this.app.vault.on("delete", (file) => {
				invalidateNotePreview(file.path);
				// A deleted item must not stay selected: a new file at the
				// same path would come up already selected.
				for (const path of this.selectedPaths) {
					if (isPathAtOrUnder(path, file.path)) this.selectedPaths.delete(path);
				}
				// If the current folder (or one of its ancestors) was deleted,
				// fall back to home so we're not showing a defunct folder.
				if (this.isCurrentFolderAtOrUnder(file.path)) {
					this.setFolder(this.home);
					return;
				}
				if (this.showingRecents) {
					this.debouncedRefresh();
					return;
				}
				// Note: Obsidian nulls file.parent before firing "delete", so the
				// parent must be derived from the path rather than file.parent.
				if (this.isPathInCurrentFolder(file.path)) this.debouncedRefresh();
				else this.updateSubfolderCount(file.path);
			})
		);
		this.registerEvent(
			this.app.vault.on("rename", (file, oldPath) => {
				invalidateNotePreview(oldPath);
				// The selection follows a renamed item or folder.
				for (const path of [...this.selectedPaths]) {
					if (!isPathAtOrUnder(path, oldPath)) continue;
					this.selectedPaths.delete(path);
					this.selectedPaths.add(rebasePath(path, oldPath, file.path));
				}
				if (
					oldPath === this.currentFolder.path &&
					file instanceof TFolder
				) {
					this.currentFolder = file;
					this.resetFilter();
					this.renderHeader();
					this.debouncedRefresh();
					return;
				}
				// An ancestor moved (the TFolder already has its new path), or
				// Recents is showing: the rows are stale.
				if (this.showingRecents || this.isCurrentFolderAtOrUnder(file.path)) {
					this.renderHeader();
					this.debouncedRefresh();
					return;
				}
				if (
					this.isPathInCurrentFolder(file.path) ||
					this.isPathInCurrentFolder(oldPath)
				) {
					this.debouncedRefresh();
				} else {
					this.updateSubfolderCount(oldPath);
					this.updateSubfolderCount(file.path);
				}
			})
		);
	}

	private parentPathOf(path: string): string {
		const lastSlash = path.lastIndexOf("/");
		return lastSlash === -1 ? "/" : path.substring(0, lastSlash);
	}

	private isPathInCurrentFolder(path: string): boolean {
		return this.parentPathOf(path) === this.currentFolder.path;
	}

	/**
	 * Keep a subfolder row's item count current when something is added to
	 * or removed from that subfolder (e.g. by sync). Changes directly in the
	 * current folder are covered by the full refresh instead.
	 */
	private updateSubfolderCount(path: string) {
		const folderPath = this.parentPathOf(path);
		if (!this.isPathInCurrentFolder(folderPath)) return;
		const el = this.itemEls.get(folderPath);
		const folder = this.app.vault.getAbstractFileByPath(folderPath);
		if (!el || !(folder instanceof TFolder)) return;
		const countEl = el.querySelector(".mobile-explorer-item-count");
		const text = this.folderCountLabel(folder);
		if (!text) {
			countEl?.remove();
			return;
		}
		if (countEl) countEl.textContent = text;
		else {
			const badge = el.createDiv("mobile-explorer-item-count");
			badge.textContent = text;
			// place before chevron if present
			const chevron = el.querySelector(".mobile-explorer-item-chevron");
			if (chevron) el.insertBefore(badge, chevron);
		}
	}

	private isCurrentFolderAtOrUnder(path: string): boolean {
		return isPathAtOrUnder(this.currentFolder.path, path);
	}

	private cancelPendingRefresh() {
		if (this.refreshTimer !== null) {
			window.clearTimeout(this.refreshTimer);
			this.refreshTimer = null;
		}
	}

	/** True while an inline rename input is live in the list. */
	private isRenaming(): boolean {
		if (this.renameInput === null) return false;
		if (this.renameInput.isConnected) return true;
		// The input was torn down by a re-render that bypassed the rename's
		// own finish (swipe-back, delete handler, history navigation). The
		// list was rebuilt anyway, so no refresh is owed.
		this.renameInput = null;
		this.refreshDeferred = false;
		return false;
	}

	private debouncedRefresh() {
		if (this.isRenaming()) {
			this.refreshDeferred = true;
			return;
		}
		this.cancelPendingRefresh();
		this.refreshTimer = window.setTimeout(() => {
			this.refreshTimer = null;
			this.renderList();
		}, 100);
	}

	// --- Navigation ---

	/**
	 * Shows a folder. Clears the selection unless keepSelection is set, which
	 * only a spring navigation during a drag does (#16, 1.0.85).
	 */
	private setFolder(folder: TFolder, restorePath?: string, keepSelection = false) {
		if (this.showingRecents || folder.path !== this.currentFolder.path) {
			this.recordHistory();
		}
		this.showingRecents = false;
		if (!keepSelection) this.resetSelection();
		this.currentFolder = folder;
		this.resetFilter();
		this.renderHeader();
		this.renderList(restorePath);
	}

	/** The current location as a history entry. */
	private currentLocation(): string {
		return this.showingRecents ? RECENTS_LOCATION : this.currentFolder.path;
	}

	private recordHistory() {
		this.navBackStack.push(this.currentLocation());
		if (this.navBackStack.length > 100) this.navBackStack.shift();
		this.navForwardStack.length = 0;
	}

	private navigateToParent(spring = false) {
		if (this.isAnimating) return;
		if (this.showingRecents) {
			this.animateTransition("back", () => {
				this.recordHistory();
				this.showingRecents = false;
				this.resetSelection();
				this.renderHeader();
				this.renderList();
			});
			return;
		}
		const parent = this.parentForNav();
		if (!parent) return;
		const returnTo = this.currentFolder.path;
		const keepSelection = navigationKeepsSelection(spring, this.draggedPaths.length > 0);
		this.animateTransition("back", () => {
			this.setFolder(parent, returnTo, keepSelection);
		});
	}

	private enterFolder(folder: TFolder, spring = false) {
		if (this.isAnimating) return;
		const keepSelection = navigationKeepsSelection(spring, this.draggedPaths.length > 0);
		this.animateTransition("forward", () => {
			this.setFolder(folder, undefined, keepSelection);
		});
	}

	private openFile(file: TFile) {
		void this.app.workspace.getLeaf(false).openFile(file);
	}

	// --- Mouse back/forward buttons ---

	private setupMouseNav() {
		const isNavButton = (e: MouseEvent) => e.button === 3 || e.button === 4;
		// Capture phase + stopPropagation so Obsidian's own note-history
		// handling of these buttons doesn't also fire while the pointer is
		// over the explorer.
		this.registerDomEvent(
			this.containerEl,
			"mousedown",
			(e) => {
				if (!isNavButton(e)) return;
				e.preventDefault();
				e.stopPropagation();
			},
			{ capture: true }
		);
		this.registerDomEvent(
			this.containerEl,
			"mouseup",
			(e) => {
				if (!isNavButton(e)) return;
				e.preventDefault();
				e.stopPropagation();
				if (e.button === 3) this.goBack();
				else this.goForward();
			},
			{ capture: true }
		);
	}

	private goBack() {
		if (this.isAnimating) return;
		while (this.navBackStack.length > 0) {
			const target = this.resolveLocation(this.navBackStack.pop()!);
			if (!target) continue; // deleted or renamed since it was visited
			this.navForwardStack.push(this.currentLocation());
			this.applyLocation(target, "back");
			return;
		}
		// No history to return to — fall back to going up a level.
		this.navigateToParent();
	}

	private goForward() {
		if (this.isAnimating) return;
		while (this.navForwardStack.length > 0) {
			const target = this.resolveLocation(this.navForwardStack.pop()!);
			if (!target) continue;
			this.navBackStack.push(this.currentLocation());
			this.applyLocation(target, "forward");
			return;
		}
	}

	private resolveLocation(entry: string): TFolder | "recents" | null {
		if (entry === RECENTS_LOCATION) return "recents";
		const f = this.app.vault.getAbstractFileByPath(entry);
		return f instanceof TFolder ? f : null;
	}

	/** Navigate to a history entry without recording it as a new step. */
	private applyLocation(target: TFolder | "recents", direction: "forward" | "back") {
		const cameFrom = this.showingRecents ? undefined : this.currentFolder.path;
		this.animateTransition(direction, () => {
			this.resetSelection();
			if (target === "recents") {
				this.showingRecents = true;
			} else {
				this.showingRecents = false;
				this.currentFolder = target;
				this.resetFilter();
			}
			this.renderHeader();
			this.renderList(direction === "back" ? cameFrom : undefined);
		});
	}

	// --- Animation ---

	private animateTransition(
		direction: "forward" | "back",
		update: () => void
	) {
		this.isAnimating = true;
		const oldList = this.listEl;
		const newList = this.wrapperEl.createDiv("mobile-explorer-list");

		if (direction === "forward") {
			newList.setCssStyles({ transform: "translateX(100%)", opacity: "1" });
		} else {
			newList.setCssStyles({ transform: "translateX(-30%)", opacity: "0.3" });
		}

		this.listEl = newList;
		// The strip stays above the new list.
		if (this.edgeStripEl) this.wrapperEl.appendChild(this.edgeStripEl);
		update();

		void newList.offsetHeight;

		if (direction === "forward") {
			oldList.setCssStyles({ transform: "translateX(-30%)", opacity: "0" });
		} else {
			oldList.setCssStyles({ transform: "translateX(100%)", opacity: "0" });
		}

		newList.setCssStyles({ transform: "translateX(0)", opacity: "1" });

		const cleanup = () => {
			// A drag still running keeps the old list in the DOM, hidden, so the
			// row it started on still receives its touch end (1.0.81, #16).
			if (this.draggedPaths.length > 0) {
				oldList.addClass("is-parked");
				this.parkedLists.push(oldList);
			} else {
				oldList.remove();
			}
			this.isAnimating = false;
		};

		let cleaned = false;
		const safeCleanup = () => {
			if (cleaned) return;
			cleaned = true;
			cleanup();
		};

		newList.addEventListener("transitionend", safeCleanup, { once: true });
		window.setTimeout(safeCleanup, 350);
	}

	// --- Swipe back gesture ---

	private setupSwipeBack() {
		let startX = 0;
		let startY = 0;
		let tracking = false;
		let axis: "none" | "horizontal" | "vertical" = "none";
		let prevList: HTMLElement | null = null;
		let width = 1;

		this.wrapperEl.addEventListener("touchstart", (e) => {
			if (!this.parentForNav() || this.isAnimating) {
				tracking = false;
				return;
			}
			const touch = e.touches[0];
			if (!touch) return;
			startX = touch.clientX;
			startY = touch.clientY;
			axis = "none";
			tracking = true;
		});

		this.wrapperEl.addEventListener(
			"touchmove",
			(e) => {
				if (!tracking) return;
				const touch = e.touches[0];
				if (!touch) return;
				const dx = touch.clientX - startX;
				const dy = touch.clientY - startY;

				if (axis === "none" && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
					axis = Math.abs(dx) > Math.abs(dy) ? "horizontal" : "vertical";
				}
				if (axis !== "horizontal") return;

				const parent = this.parentForNav();
				if (!parent) return;

				// Engage only on a rightward drag; a leftward horizontal swipe is
				// left to Obsidian (e.g. closing the sidebar).
				if (!prevList) {
					if (dx <= 0) return;
					width = this.wrapperEl.clientWidth || 1;
					prevList = this.wrapperEl.createDiv("mobile-explorer-list");
					this.wrapperEl.insertBefore(prevList, this.listEl);
					this.renderFolderInto(prevList, parent, this.currentFolder.path);
					prevList.setCssStyles({ transition: "none" });
					this.listEl.setCssStyles({ transition: "none" });
				}

				// Claim the gesture so it drags the view instead of scrolling
				// the list or triggering Obsidian's panel gestures.
				e.preventDefault();
				e.stopPropagation();

				const offset = Math.max(0, Math.min(dx, width));
				const progress = offset / width;
				this.listEl.setCssStyles({ transform: `translateX(${offset}px)` });
				prevList.setCssStyles({
					transform: `translateX(${-30 * (1 - progress)}%)`,
					opacity: String(0.3 + 0.7 * progress),
				});
			},
			{ passive: false }
		);

		// Ends the gesture: on a lift past 40% of the width it goes up a
		// level, otherwise (or when the touch is cancelled) it snaps back.
		const settleSwipe = (endX: number | null) => {
			tracking = false;
			if (!prevList) return;

			const incoming = prevList;
			prevList = null;
			const outgoing = this.listEl;
			const parent = this.parentForNav();

			const dx = endX === null ? 0 : endX - startX;
			const complete = !!parent && dx > width * 0.4;

			this.isAnimating = true;
			const settle =
				"transform 0.3s cubic-bezier(0.2, 0.9, 0.3, 1), opacity 0.3s ease";
			outgoing.setCssStyles({ transition: settle });
			incoming.setCssStyles({ transition: settle });

			if (complete && parent) {
				outgoing.setCssStyles({ transform: "translateX(100%)", opacity: "0" });
				incoming.setCssStyles({ transform: "translateX(0)", opacity: "1" });
				this.onSettle(incoming, () => {
					outgoing.remove();
					incoming.setCssStyles({ transition: "" });
					this.listEl = incoming;
					// setFolder records history, clears the selection and
					// rebuilds the rows, so itemEls matches what is on screen.
					// Passing the folder just left keeps its row highlighted,
					// as it was while the finger dragged the parent into view.
					this.setFolder(parent, this.currentFolder.path);
					this.isAnimating = false;
				});
			} else {
				outgoing.setCssStyles({ transform: "translateX(0)", opacity: "1" });
				incoming.setCssStyles({ transform: "translateX(-30%)", opacity: "0" });
				this.onSettle(outgoing, () => {
					incoming.remove();
					outgoing.setCssStyles({ transition: "" });
					this.isAnimating = false;
				});
			}
		};
		this.wrapperEl.addEventListener("touchend", (e) => {
			settleSwipe(e.changedTouches[0]?.clientX ?? null);
		});
		this.wrapperEl.addEventListener("touchcancel", () => settleSwipe(null));
	}

	private onSettle(el: HTMLElement, cb: () => void) {
		let done = false;
		const fire = () => {
			if (done) return;
			done = true;
			cb();
		};
		el.addEventListener("transitionend", fire, { once: true });
		window.setTimeout(fire, 350);
	}

	// --- Rendering ---

	/** In-list filter (#8): whether the bar is open, its text, and the input element. */
	private filterOpen = false;
	private filterQuery = "";
	private filterInputEl: HTMLInputElement | null = null;

	private resetFilter() {
		this.filterOpen = false;
		this.filterQuery = "";
		this.filterInputEl = null;
	}

	private toggleFilter() {
		this.filterOpen = !this.filterOpen;
		if (!this.filterOpen) this.filterQuery = "";
		this.renderHeader();
		this.renderList();
		// Focus inside the tap handler so the phone keyboard opens.
		if (this.filterOpen) this.filterInputEl?.focus();
	}

	/** Rows of a folder after the filter. Only the folder on screen is filtered. */
	private visibleChildren(folder: TFolder): TAbstractFile[] {
		const all = this.getSortedChildren(folder);
		if (!this.filterOpen || folder !== this.currentFolder) return all;
		return this.applySearch(all);
	}

	private applySearch(items: TAbstractFile[]): TAbstractFile[] {
		const search = parseSearch(this.filterQuery);
		if (search.length === 0) return items;
		const withTags = searchUsesTags(search);
		return items.filter((item) => {
			if (item instanceof TFile) {
				const tags = withTags ? this.tagsOf(item) : [];
				return matchesSearch(search, item.basename, tags);
			}
			return matchesSearch(search, item.name);
		});
	}

	private tagsOf(file: TFile): string[] {
		const cache = this.app.metadataCache.getFileCache(file);
		return (cache && getAllTags(cache)) || [];
	}

	/** The filter bar under the title row. Typing re-renders only the list, so the input keeps focus. */
	private renderFilterBar() {
		const bar = this.headerEl.createDiv("mobile-explorer-filter-bar");
		const input = bar.createEl("input", { cls: "mobile-explorer-filter-input" });
		input.type = "text";
		input.value = this.filterQuery;
		input.placeholder = "Filter: word -skip tag:#work";
		input.setAttr("aria-label", "Filter this folder");
		input.setAttr("autocapitalize", "off");
		input.setAttr("autocorrect", "off");
		input.spellcheck = false;
		this.filterInputEl = input;
		input.addEventListener("input", () => {
			this.filterQuery = input.value;
			this.renderList();
		});
		const clear = bar.createDiv("mobile-explorer-filter-clear");
		setIcon(clear, "x");
		clear.setAttr("aria-label", "Clear filter");
		clear.addEventListener("click", () => {
			this.filterQuery = "";
			input.value = "";
			this.renderList();
			input.focus();
		});
	}

	private renderHeader() {
		this.headerEl.empty();
		// Leaving Recents returns to the folder it was opened from.
		const backTarget = this.showingRecents
			? this.currentFolder
			: this.parentForNav();
		// Selection mode keeps the selection bar. A drag from a plain row keeps
		// this same left half and swaps only the right-hand actions for drop
		// buttons (#16, 1.0.84).
		const variant = headerVariant(this.selectionMode, this.draggedPaths.length > 0);
		if (variant === "selection") {
			this.renderSelectionBar();
			return;
		}

		const titleRow = this.headerEl.createDiv("mobile-explorer-title-row");
		// The back control and the folder title are one tappable block
		// (no separate row). The block is also the drop zone that moves
		// dragged items to the back target.
		let back: HTMLElement | null = null;
		if (backTarget) {
			back = titleRow.createDiv("mobile-explorer-back");
			back.setAttr("aria-label", `Back to ${this.locationName(backTarget)}`);
			const backIcon = back.createDiv("mobile-explorer-back-icon");
			setIcon(backIcon, "chevron-left");
		}
		const title = (back ?? titleRow).createDiv("mobile-explorer-title");
		if (this.showingRecents) {
			title.textContent = "Recents";
		} else {
			title.textContent = this.locationName(this.currentFolder);
			// At the vault root on mobile the title stands in for Obsidian's
			// hidden vault name: tapping it opens the vault switcher.
			if (!this.isDesktop && this.currentFolder.isRoot()) {
				// 1.0.51: Obsidian 1.16+ on Android draws the vault bar as
				// native chrome above the sidebar WebView (body classes
				// has-native-chrome / is-sidebar-web-view; device
				// diagnostic 2026-12-29). No plugin can hide it, so drop
				// our duplicate root title there instead (user approved).
				const body = this.containerEl.ownerDocument.body;
				if (
					body.hasClass("has-native-chrome") ||
					body.hasClass("is-sidebar-web-view")
				) {
					title.addClass("is-native-duplicate");
				} else if (this.drawerHeaderEl()) {
					title.addClass("is-vault-switcher");
					const chevron = title.createSpan("mobile-explorer-title-chevron");
					setIcon(chevron, "chevrons-up-down");
					title.addEventListener("click", () => this.openVaultSwitcher());
				}
			}
		}

		if (back && backTarget) {
			// Name of the back target; shown only while a drag hovers the block.
			const backLabel = back.createSpan("mobile-explorer-back-label");
			backLabel.textContent = `→ ${this.locationName(backTarget)}`;
			back.addEventListener("click", () => this.navigateToParent());
			back.setAttr("data-drag-zone", "back");
			this.setupDropZone(back, this.backDropOptions());
		}

		// The count line sits in the icon row, left of the icons (header polish).
		const countText = this.headerCountText();
		if (countText) {
			const subtitle = titleRow.createDiv("mobile-explorer-subtitle");
			subtitle.textContent = countText;
		}

		const shortcuts = titleRow.createDiv("mobile-explorer-shortcuts");
		this.renderShortcutButtons(shortcuts);

		const actions = titleRow.createDiv("mobile-explorer-actions");

		if (variant === "drag") {
			this.renderDragDropButtons(actions);
		} else if (!this.showingRecents) {
			const searchBtn = actions.createDiv("mobile-explorer-action-btn");
			setIcon(searchBtn, "search");
			searchBtn.setAttr("aria-label", this.filterOpen ? "Close filter" : "Filter this folder");
			searchBtn.addEventListener("click", () => this.toggleFilter());

			const sortBtn = actions.createDiv("mobile-explorer-action-btn");
			setIcon(sortBtn, "arrow-up-narrow-wide");
			if (this.isDesktop) {
				setTooltip(sortBtn, "Change sort order", { placement: "bottom" });
			}
			sortBtn.addEventListener("click", () =>
				this.sortPanel.toggle(sortBtn, this.sortPanelState(), this.sortPanelActions())
			);
		}

		if (this.filterOpen && variant === "normal" && !this.showingRecents) {
			this.renderFilterBar();
		}

		if (variant === "normal") {
			const newFolderBtn = actions.createDiv("mobile-explorer-action-btn");
			setIcon(newFolderBtn, "folder-plus");
			newFolderBtn.addEventListener("click", () =>
				void this.createNewFolder(this.currentFolder)
			);

			const newNoteBtn = actions.createDiv("mobile-explorer-action-btn");
			setIcon(newNoteBtn, "square-pen");
			newNoteBtn.addEventListener("click", () => void this.createNewNote());
		}
	}

	/** The count line under the header title: recents note count or folder counts. Null when hidden. */
	private headerCountText(): string | null {
		const mode = this.plugin.settings.counterMode ?? "current";
		if (this.showingRecents) {
			if (mode === "hidden") return null;
			const allFiles = this.getAllVaultFiles();
			return `${allFiles.length} note${allFiles.length !== 1 ? "s" : ""}`;
		}
		const tree = this.buildCountTree(this.currentFolder);
		const counts = mode === "recursive" ? countRecursive(tree) : countCurrent(tree);
		return headerSubtitle(mode, counts, tree.folders.length > 0) || null;
	}

	/** Current values for the sort and view popup (#16). */
	private sortPanelState(): SortPanelState {
		const s = this.plugin.settings;
		return {
			sortOrder: s.sortOrder,
			viewMode: normalizeViewMode(s.viewMode),
			columns: normalizeGridColumns(s.gridColumns),
			pinnedAboveFolders: !!s.pinnedAboveFolders,
			autoReveal: !!s.autoReveal,
		};
	}

	/** Actions the sort and view popup calls; each one saves and redraws. */
	private sortPanelActions(): SortPanelActions {
		return {
			setSortOrder: (order) => void this.plugin.setSortOrder(order),
			setViewMode: (mode) => void this.plugin.setViewMode(mode),
			setGridColumns: (n) => void this.plugin.setGridColumns(n),
			setPinnedAboveFolders: (on) => void this.plugin.setPinnedAboveFolders(on),
			setAutoReveal: (on) => void this.plugin.setAutoReveal(on),
		};
	}

	// --- Touch selection mode ---

	private enterSelectionMode(file: TAbstractFile) {
		this.selectionMode = true;
		this.selectedPaths.clear();
		for (const el of this.itemEls.values()) el.removeClass("is-selected");
		this.toggleSelection(file);
	}

	private exitSelectionMode() {
		this.selectionMode = false;
		this.clearSelection();
		this.renderHeader();
	}

	private renderSelectionBar() {
		// The bar stays during a drag (#16, 1.0.80). Its left block is always
		// Done + count, so it does not change mid-drag (1.0.84). Going up
		// during a drag uses the left edge strip and the spring, as in the
		// normal header. The action buttons on the right are drop targets for
		// pin, move and trash, and act on the dragged set during a drag.
		const dragging = this.draggedPaths.length > 0;
		const items = dragging ? this.draggedItems() : this.getSelectedItems();
		const titleRow = this.headerEl.createDiv("mobile-explorer-title-row");
		const start = titleRow.createDiv("mobile-explorer-selection-start");
		const done = start.createDiv({
			cls: "mobile-explorer-selection-done",
			text: "Done",
		});
		done.addEventListener("click", () => this.exitSelectionMode());
		start.createDiv({
			cls: "mobile-explorer-title",
			text: `${dragging ? items.length : this.selectedPaths.size} selected`,
		});
		const actions = titleRow.createDiv("mobile-explorer-actions");
		// Select all / Deselect all (#6), like FTA's selection header. Acts
		// on the rows currently in the list; the button only appears in the
		// folder view, not in Recents. Not a drop target (#16).
		const renderedPaths = this.showingRecents ? [] : [...this.itemEls.keys()];
		if (renderedPaths.length > 0) {
			const allSelected = allRowsSelected(renderedPaths, this.selectedPaths);
			const selectAllBtn = actions.createDiv("mobile-explorer-action-btn");
			setIcon(selectAllBtn, allSelected ? "list-x" : "list-checks");
			if (this.isDesktop) {
				setTooltip(selectAllBtn, allSelected ? "Deselect all" : "Select all", {
					placement: "bottom",
				});
			}
			selectAllBtn.addEventListener("click", () => {
				if (allSelected) {
					this.exitSelectionMode();
					return;
				}
				for (const path of renderedPaths) {
					if (this.selectedPaths.has(path)) continue;
					this.selectedPaths.add(path);
					this.itemEls.get(path)?.addClass("is-selected");
				}
				this.renderHeader();
			});
		}
		const moveBtn = actions.createDiv("mobile-explorer-action-btn");
		setIcon(moveBtn, "folder-input");
		moveBtn.addEventListener("click", () => {
			if (this.selectedPaths.size === 0) return;
			this.promptMove(this.getSelectedItems());
		});
		this.markDragZone(moveBtn, "move");
		// Pin / Unpin the selected notes and folders (#6, 1.0.87 adds folders).
		// The plan flips to Unpin when every selected item is already pinned
		// (FTA allFilesPinned/togglePinFiles). Exits selection afterwards,
		// like Move and Delete.
		const plan = selectionPinPlan(
			items.map((f) => ({
				path: f.path,
				isFile: f instanceof TFile,
			})),
			this.plugin.pinnedSet()
		);
		if (plan.action !== "none") {
			const pinBtn = actions.createDiv("mobile-explorer-action-btn");
			setIcon(pinBtn, plan.action === "pin" ? "pin" : "pin-off");
			if (this.isDesktop) {
				setTooltip(pinBtn, plan.action === "pin" ? "Pin" : "Unpin", {
					placement: "bottom",
				});
			}
			pinBtn.addEventListener("click", () => {
				void this.pinItems(this.getSelectedItems());
			});
			this.markDragZone(pinBtn, "pin");
		}
		const deleteBtn = actions.createDiv("mobile-explorer-action-btn");
		setIcon(deleteBtn, "trash-2");
		deleteBtn.addEventListener("click", () => {
			this.confirmTrash(this.getSelectedItems());
		});
		this.markDragZone(deleteBtn, "trash");
		const subtitle = this.headerEl.createDiv("mobile-explorer-subtitle");
		subtitle.textContent = "Tap items to select them";
	}

	/**
	 * The right-hand drop buttons of a plain drag (#16, 1.0.84): pin (when the
	 * dragged notes or folders can be pinned, 1.0.87), move and trash. Built once when the drag starts, and
	 * not rebuilt during the drag, so the buttons stay put under the finger.
	 */
	private renderDragDropButtons(actions: HTMLElement) {
		const plan = selectionPinPlan(
			this.draggedItems().map((f) => ({
				path: f.path,
				isFile: f instanceof TFile,
			})),
			this.plugin.pinnedSet()
		);
		for (const zone of dragActionZones(plan.action !== "none")) {
			const btn = actions.createDiv("mobile-explorer-action-btn");
			if (zone === "move") {
				setIcon(btn, "folder-input");
				btn.setAttr("aria-label", "Move to folder");
			} else if (zone === "pin") {
				setIcon(btn, plan.action === "pin" ? "pin" : "pin-off");
				btn.setAttr("aria-label", plan.action === "pin" ? "Pin" : "Unpin");
			} else {
				setIcon(btn, "trash-2");
				btn.setAttr("aria-label", "Move to trash");
			}
			this.markDragZone(btn, zone);
		}
	}

	/** Pin or unpin the notes and folders among `items`, then leave selection mode. */
	private async pinItems(items: TAbstractFile[]) {
		const plan = selectionPinPlan(
			items.map((f) => ({ path: f.path, isFile: f instanceof TFile })),
			this.plugin.pinnedSet()
		);
		if (plan.action === "none") return;
		await this.plugin.setPinnedMany(plan.paths, plan.action === "pin");
		const noun = plan.paths.length === 1 ? "item" : "items";
		new Notice(
			plan.action === "pin"
				? `Pinned ${plan.paths.length} ${noun}`
				: `Unpinned ${plan.paths.length} ${noun}`
		);
		this.exitSelectionMode();
	}

	/**
	 * The one delete confirmation (1.0.90). Used by the drag-to-trash zone, the
	 * selection bar's trash button and "Delete N items" in the long-press menu.
	 * One item gets Obsidian's own "Delete file" dialog (folders get the folder
	 * wording), which deletes it when confirmed. Several items get the same
	 * style of card with the count. Cancel deletes nothing.
	 */
	private confirmTrash(items: TAbstractFile[]) {
		if (items.length === 0) return;
		if (items.length === 1) {
			const [item] = items;
			void this.app.fileManager.promptForDeletion(item).then((deleted) => {
				if (deleted && this.selectionMode) this.exitSelectionMode();
			});
			return;
		}
		let folders = 0;
		let files = 0;
		const count = (folder: TFolder) => {
			for (const child of folder.children) {
				if (child instanceof TFolder) count(child);
				else files++;
			}
		};
		for (const item of items) {
			if (item instanceof TFolder) {
				folders++;
				count(item);
			}
		}
		const vault = this.app.vault as unknown as { getConfig?: (key: string) => unknown };
		new ConfirmTrashModal(
			this.app,
			items.length,
			() => void this.trashItems(items),
			folderContentsNote(folders, files),
			vault.getConfig?.("trashOption")
		).open();
	}

	/**
	 * Move `items` to the trash, then leave selection mode. One failure does
	 * not stop the rest, and the user is told how many failed.
	 */
	private async trashItems(items: TAbstractFile[]) {
		let failed = 0;
		for (const item of items) {
			try {
				await this.app.fileManager.trashFile(item);
			} catch (err) {
				failed++;
				console.error("Mobile Explorer: could not trash", item.path, err);
			}
		}
		if (failed > 0) {
			new Notice(`Moved ${items.length - failed} to trash, ${failed} failed`);
		}
		this.exitSelectionMode();
	}

	private resetSelection() {
		this.selectedPaths.clear();
		this.selectionMode = false;
	}

	/**
	 * Keeps the selection to rows that are on screen, so no action can reach
	 * something the user cannot see. A running drag is left alone: a spring
	 * navigation keeps its selection until the drag ends (#16).
	 */
	private syncSelection() {
		if (this.draggedPaths.length > 0) return;
		for (const path of this.selectedPaths) {
			if (!this.itemEls.has(path) && !this.pendingGridPaths.has(path)) this.selectedPaths.delete(path);
		}
		if (!this.selectionMode) return;
		if (this.selectedPaths.size === 0) this.exitSelectionMode();
		else this.renderHeader();
	}

	/** Makes a selection-bar button a drop target for the dragged items (#16). */
	private markDragZone(el: HTMLElement, zone: DragZone) {
		el.setAttr("data-drag-zone", zone);
		this.setupDropZone(el, {
			canDrop: () => this.draggedPaths.length > 0,
			onDrop: () => this.onZoneDrop(zone),
		});
	}

	/**
	 * Runs the action for a drop on a zone (#16, 1.0.80). The dragged set is
	 * captured now. Pin, move and trash open after the touch that ended the
	 * drag has finished, so the release cannot reach what opens under it.
	 * Trash asks first.
	 */
	private onZoneDrop(zone: DragZone) {
		const action = dragZoneAction(zone);
		const paths = [...this.draggedPaths];
		const items = this.itemsFor(paths);
		if (items.length === 0) return;
		const target = action === "up" ? this.dragBackTarget() : null;
		if (action === "up" && !target) return;
		window.setTimeout(() => {
			switch (action) {
				case "pin":
					void this.pinItems(items);
					break;
				case "move":
					this.promptMove(items);
					break;
				case "trash":
					this.confirmTrash(items);
					break;
				case "up":
					if (target) {
						void this.moveItemsToFolder(paths, target).then(() => {
							// A drop from selection mode ends the selection (as Move does).
							if (this.selectionMode) this.exitSelectionMode();
						});
					}
					break;
				default:
					break;
			}
		}, 0);
	}

	/** Ask for a destination folder, then move `items` into it. */
	private promptMove(items: TAbstractFile[]) {
		const all: TFolder[] = [];
		const collect = (folder: TFolder) => {
			all.push(folder);
			for (const c of folder.children) if (c instanceof TFolder) collect(c);
		};
		collect(this.app.vault.getRoot());
		const folders = all.filter((target) =>
			items.every(
				(f) =>
					f.parent?.path !== target.path &&
					!(f instanceof TFolder && isPathAtOrUnder(target.path, f.path))
			)
		);
		new FolderSuggestModal(this.app, folders, (target) => {
			void (async () => {
				await this.moveItemsToFolder(
					items.map((f) => f.path),
					target
				);
				if (this.selectionMode) this.exitSelectionMode();
			})();
		}).open();
	}

	private renderShortcutButtons(container: HTMLElement) {
		if (!this.isHome(this.currentFolder)) {
			const homeBtn = container.createDiv("mobile-explorer-action-btn");
			setIcon(homeBtn, "house");
			if (this.isDesktop) {
				setTooltip(homeBtn, this.locationName(this.home), {
					placement: "bottom",
				});
			}
			homeBtn.addEventListener("click", () => this.setFolder(this.home));
		}

		for (const shortcut of this.plugin.settings.shortcuts) {
			if (!shortcut.folder) continue;
			const folder = this.app.vault.getAbstractFileByPath(shortcut.folder);
			if (!(folder instanceof TFolder) || folder === this.currentFolder)
				continue;
			const btn = container.createDiv("mobile-explorer-action-btn");
			setIcon(btn, shortcut.icon || "folder-open");
			if (this.isDesktop) {
				setTooltip(btn, folder.name, { placement: "bottom" });
			}
			btn.addEventListener("click", () => this.setFolder(folder));
		}
	}

	// --- Recents ---

	private renderRecentsEntry(target: HTMLElement) {
		const allFiles = this.getAllVaultFiles();
		if (allFiles.length === 0) return;

		const section = target.createDiv("mobile-explorer-section");
		const card = section.createDiv("mobile-explorer-section-card");
		const item = card.createDiv({
			cls: "mobile-explorer-item is-folder",
		});
		const icon = item.createDiv("mobile-explorer-item-icon");
		setIcon(icon, "clock");
		item.createDiv("mobile-explorer-item-content").createDiv({
			cls: "mobile-explorer-item-name",
			text: "Recents",
		});
		const count = item.createDiv("mobile-explorer-item-count");
		count.textContent = String(allFiles.length);
		const chevron = item.createDiv("mobile-explorer-item-chevron");
		setIcon(chevron, "chevron-right");
		item.addEventListener("click", () => {
			if (this.isAnimating) return;
			this.animateTransition("forward", () => {
				this.recordHistory();
				this.showingRecents = true;
				this.resetSelection();
				this.renderHeader();
				this.renderList();
			});
		});
	}

	/**
	 * Every shown file under the home folder, most recently modified first.
	 * The Recents entry, its header count and its list all read this.
	 */
	private getAllVaultFiles(): TFile[] {
		const files: TFile[] = [];
		const hide = !!this.plugin.settings.hideAttachments;
		const collect = (folder: TFolder) => {
			for (const child of folder.children) {
				if (child instanceof TFile) {
					if (isShownFile(child.name, hide)) files.push(child);
				}
				else if (child instanceof TFolder) collect(child);
			}
		};
		collect(this.home);
		return files.sort((a, b) => b.stat.mtime - a.stat.mtime);
	}

	private renderRecentsInto(target: HTMLElement) {
		target.empty();
		const files = this.getAllVaultFiles();

		if (files.length === 0) {
			target.createDiv({
				cls: "mobile-explorer-empty",
				text: "No notes",
			});
			return;
		}

		const groups = this.groupByTimePeriod(files);
		for (const group of groups) {
			const section = target.createDiv("mobile-explorer-section");
			section.createDiv({
				cls: "mobile-explorer-section-label mobile-explorer-time-group",
				text: group.label,
			});
			const card = section.createDiv("mobile-explorer-section-card");
			for (const file of group.files) {
				this.renderRecentFileItem(card, file);
			}
		}
	}

	private renderRecentFileItem(container: HTMLElement, file: TFile) {
		const item = container.createDiv({
			cls: "mobile-explorer-item is-file",
		});
		item.addClass(titleLinesClass(titleLinesFor("file", this.plugin.settings.titleLines)));
		const content = item.createDiv("mobile-explorer-item-content");
		content.createDiv({
			cls: "mobile-explorer-item-name",
			text: file.basename,
		});

		const metaParts: string[] = [];
		metaParts.push(this.formatDate(file.stat.mtime));
		if (file.parent) metaParts.push(this.locationName(file.parent));
		content.createDiv({
			cls: "mobile-explorer-item-meta",
			text: metaParts.join("  ·  "),
		});
		this.renderPinMarker(item, file.path);

		if (this.selectedPaths.has(file.path)) item.addClass("is-selected");
		// Tracked like folder rows, so selecting and renaming work here too.
		this.itemEls.set(file.path, item);
		this.bindFileClick(item, file);
		this.addContextMenu(item, file);
	}

	private groupByTimePeriod(
		files: TFile[]
	): { label: string; files: TFile[] }[] {
		const now = new Date();
		const today = startOfDay(now);
		const yesterday = startOfDay(now, 1);
		const weekAgo = startOfDay(now, 7);
		const monthAgo = startOfDay(now, 30);

		const groups: Map<string, { label: string; files: TFile[] }> = new Map();

		const addToGroup = (key: string, label: string, file: TFile) => {
			let group = groups.get(key);
			if (!group) {
				group = { label, files: [] };
				groups.set(key, group);
			}
			group.files.push(file);
		};

		for (const file of files) {
			const d = new Date(file.stat.mtime);
			if (d >= today) {
				addToGroup("today", "Today", file);
			} else if (d >= yesterday) {
				addToGroup("yesterday", "Yesterday", file);
			} else if (d >= weekAgo) {
				addToGroup("week", "Previous 7 Days", file);
			} else if (d >= monthAgo) {
				addToGroup("month", "Previous 30 Days", file);
			} else if (d.getFullYear() === now.getFullYear()) {
				const monthName = d.toLocaleDateString(undefined, {
					month: "long",
				});
				addToGroup(`month-${d.getMonth()}`, monthName, file);
			} else {
				addToGroup(`year-${d.getFullYear()}`, String(d.getFullYear()), file);
			}
		}

		return [...groups.values()];
	}

	private formatDate(ts: number): string {
		const d = new Date(ts);
		const now = new Date();
		// Calendar days, as in the Recents groups: 11pm last night is
		// "Yesterday", not a time of day.
		const diffDays = calendarDaysAgo(d, now);

		if (diffDays <= 0) {
			return d.toLocaleTimeString(undefined, {
				hour: "numeric",
				minute: "2-digit",
			});
		}
		if (diffDays === 1) return "Yesterday";
		if (diffDays < 7) {
			return d.toLocaleDateString(undefined, { weekday: "long" });
		}
		return d.toLocaleDateString(undefined, {
			month: "short",
			day: "numeric",
			year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
		});
	}

	private formatFullDateTime(ts: number): string {
		const d = new Date(ts);
		const pad = (n: number) => String(n).padStart(2, "0");
		return (
			`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
			`${pad(d.getHours())}:${pad(d.getMinutes())}`
		);
	}

	/** Puts the Display size class (#28) on the view root. Rows read it from CSS. */
	private syncDisplaySize() {
		this.contentEl.removeClass(...DISPLAY_SIZE_CLASSES);
		this.contentEl.addClass(displaySizeClass(this.plugin.settings.displaySize));
	}

	private renderList(restorePath?: string) {
		this.syncDisplaySize();
		if (this.showingRecents) {
			this.itemEls.clear();
			this.renderRecentsInto(this.listEl);
		} else {
			this.renderFolderInto(this.listEl, this.currentFolder, restorePath);
		}
		this.syncSelection();
	}

	private renderFolderInto(
		target: HTMLElement,
		folder: TFolder,
		restorePath?: string
	) {
		target.empty();
		// Track item elements only for the live list so selection/drag classes
		// can be updated without a full re-render. Transient lists (swipe,
		// animation) are excluded.
		const track = target === this.listEl;
		if (track) {
			this.itemEls.clear();
			this.pendingGridPaths.clear();
		}
		if (track) this.resetPreviewObserver();
		const children = this.visibleChildren(folder);

		if (children.length === 0) {
			const empty = target.createDiv("mobile-explorer-empty");
			empty.textContent = this.filterOpen && this.filterQuery.trim() !== "" ? "No matches" : "No items";
			return;
		}

		const folders = children.filter((c): c is TFolder => c instanceof TFolder);
		const allFiles = children.filter((c): c is TFile => c instanceof TFile);
		// In "List + image grid" (#16) image and video files leave the rows and
		// go to the grid at the end. Their order is the sort order already.
		const mode = normalizeViewMode(this.plugin.settings.viewMode);
		const tiles = isTilesMode(mode);
		// "Pictures in the list order" (#50, off by default): in List + image
		// grid the pictures stay between the note rows in sort order, as grid
		// blocks, instead of all going to the end.
		const inOrder = mode === "grid" && !!this.plugin.settings.pictureGridInOrder;
		const { rows: files, grid: gridFiles } = inOrder
			? {
				rows: allFiles.filter((file) => !isGridMediaExtension(file.extension)),
				grid: [] as TFile[],
			}
			: splitForViewMode(allFiles, mode, (file) => file.extension);
		// Pinned notes go in their own section above the folders when the
		// "Pinned notes above folders" option is on (#14).
		const { pinnedNotes, otherNotes } = splitPinnedNotes(
			files,
			this.plugin.pinnedSet(),
			!!this.plugin.settings.pinnedAboveFolders
		);

		let restoreEl: HTMLElement | null = null;

		if (this.isHome(folder) && this.plugin.settings.showRecents) {
			this.renderRecentsEntry(target);
		}

		if (pinnedNotes.length > 0) {
			const section = target.createDiv("mobile-explorer-section");
			section.createDiv({
				cls: "mobile-explorer-section-label",
				text: "Pinned",
			});
			const card = section.createDiv("mobile-explorer-section-card");
			for (const file of pinnedNotes) {
				const el = this.renderFileItem(card, file);
				if (track) this.itemEls.set(file.path, el);
				if (restorePath && file.path === restorePath) restoreEl = el;
			}
		}

		// In the full Grid (#43) folders are tiles in the grid below, so there is
		// no Folders row section.
		if (folders.length > 0 && !tiles) {
			const section = target.createDiv("mobile-explorer-section");
			if (allFiles.length > 0) {
				section.createDiv({
					cls: "mobile-explorer-section-label",
					text: "Folders",
				});
			}
			const card = section.createDiv("mobile-explorer-section-card");
			for (const folder of folders) {
				const el = this.renderFolderItem(card, folder);
				if (track) this.itemEls.set(folder.path, el);
				if (restorePath && folder.path === restorePath) restoreEl = el;
			}
		}

		if (inOrder) {
			const otherSet = new Set(otherNotes.map((file) => file.path));
			const ordered = allFiles.filter(
				(file) => isGridMediaExtension(file.extension) || otherSet.has(file.path)
			);
			let labelled = folders.length > 0 || pinnedNotes.length > 0;
			for (const run of sortRuns(ordered, (file) => isGridMediaExtension(file.extension))) {
				if (run.picture) {
					this.renderGridBlock(target, run.items, track, restorePath);
					continue;
				}
				const section = target.createDiv("mobile-explorer-section");
				if (labelled) {
					section.createDiv({
						cls: "mobile-explorer-section-label",
						text: "Notes",
					});
				}
				labelled = false;
				const card = section.createDiv("mobile-explorer-section-card");
				for (const file of run.items) {
					const el = this.renderFileItem(card, file);
					if (track) this.itemEls.set(file.path, el);
					if (restorePath && file.path === restorePath) restoreEl = el;
				}
			}
		} else if (otherNotes.length > 0) {
			const section = target.createDiv("mobile-explorer-section");
			if (folders.length > 0 || pinnedNotes.length > 0) {
				section.createDiv({
					cls: "mobile-explorer-section-label",
					text: "Notes",
				});
			}
			const card = section.createDiv("mobile-explorer-section-card");
			for (const file of otherNotes) {
				const el = this.renderFileItem(card, file);
				if (track) this.itemEls.set(file.path, el);
				if (restorePath && file.path === restorePath) restoreEl = el;
			}
		}

		if (gridFiles.length > 0 || (tiles && folders.length > 0)) {
			this.renderGridBlock(target, tiles ? [...folders, ...gridFiles] : gridFiles, track, restorePath);
		}

		if (restoreEl) this.highlightItem(restoreEl);
	}

	/**
	 * One grid block (#16, #43). Tiles are drawn in chunks (#54): the first
	 * screens at once, then a chunk per frame, so a big folder opens at once and
	 * scrolling stays smooth. A block that has left the screen (the list was drawn
	 * again) stops drawing. A restored item is highlighted once it is drawn.
	 */
	private renderGridBlock(target: HTMLElement, items: (TFile | TFolder)[], track: boolean, restorePath?: string) {
		const grid = target.createDiv("mobile-explorer-section mobile-explorer-grid");
		// Columns (#16) set the cell size; the picture is made at that size
		// times the screen density, so it stays sharp (see gridLayout.ts).
		const columns = normalizeGridColumns(this.plugin.settings.gridColumns);
		grid.addClass(gridColumnsClass(columns));
		const edge = gridPictureBucket(grid.clientWidth, columns, activeWindow.devicePixelRatio);
		this.gridEdge = edge;
		if (track) for (const item of items) this.pendingGridPaths.add(item.path);
		const drawRange = ([start, end]: [number, number]) => {
			for (let i = start; i < end; i++) {
				const item = items[i];
				if (!item) continue;
				const el = item instanceof TFolder
					? this.renderFolderTile(grid, item)
					: this.renderGridItem(grid, item, edge);
				if (track) {
					this.itemEls.set(item.path, el);
					this.pendingGridPaths.delete(item.path);
				}
				if (restorePath && item.path === restorePath) this.highlightItem(el);
			}
		};
		const [first, ...rest] = gridChunkRanges(items.length);
		if (first) drawRange(first);
		const drawFrom = (k: number) => {
			const range = rest[k];
			if (!range) return;
			nextFrame(() => {
				if (!grid.isConnected) {
					for (const item of items) this.pendingGridPaths.delete(item.path);
					return;
				}
				drawRange(range);
				drawFrom(k + 1);
			});
		};
		drawFrom(0);
	}

	// --- List + image grid (#16) ---

	/**
	 * One grid cell: a square picture (or the file-type icon while it loads,
	 * or at level 3), the name under it, a pin corner and a selection tick. It
	 * takes the same taps, long-press, selection and drag as a row.
	 */
	private renderGridItem(container: HTMLElement, file: TFile, edge: number): HTMLElement {
		const item = container.createDiv({ cls: "mobile-explorer-grid-item is-file" });
		const thumb = item.createDiv("mobile-explorer-grid-thumb");
		// The type icon holds the square until a picture is ready, and stays
		// on level 3 or when a picture fails.
		this.showGridIcon(thumb, file);
		this.addVideoBadge(thumb, file);
		// Tile content (#44, #45): a picture, a note's text, or the icon and name.
		const content = tileContentFor(
			this.plugin.settings.thumbnailLevel,
			file.extension,
			this.plugin.settings.showNotePreview
		);
		if (content === "picture") this.showGridThumb(item, thumb, file, edge);
		if (content === "excerpt") this.showGridExcerpt(item, thumb, file);
		this.showGridDuration(item, thumb, file);
		item.createDiv({ cls: "mobile-explorer-grid-name", text: file.basename });
		setIcon(item.createDiv("mobile-explorer-grid-check"), "check");
		this.renderPinMarker(item, file.path);
		if (this.selectedPaths.has(file.path)) item.addClass("is-selected");
		if (this.isDesktop) {
			setTooltip(item, file.name, { placement: "top" });
		}
		this.setupDragSource(item, file);
		this.bindFileClick(item, file);
		this.makeGridCellKeyboardOpen(item);
		this.addContextMenu(item, file, true, true);
		return item;
	}

	/**
	 * A video tile shows its length under the picture once it is read (#53).
	 * The line goes right after the picture, so a picture set later does not
	 * remove it. Nothing shows for other files or when the read fails.
	 */
	private showGridDuration(item: HTMLElement, thumb: HTMLElement, file: TFile) {
		if (!isVideoBadgeExtension(file.extension)) return;
		this.showVideoDuration(item, file, (duration) => {
			if (!item.isConnected || item.querySelector(".mobile-explorer-grid-duration")) return;
			const line = item.createDiv({ cls: "mobile-explorer-grid-duration", text: duration });
			thumb.after(line);
		});
	}

	/**
	 * A note tile shows the start of its text once its note preview is read
	 * (#44). The type icon stays when there is no text or the read fails.
	 */
	private showGridExcerpt(item: HTMLElement, thumb: HTMLElement, file: TFile) {
		const apply = (preview: NotePreview) => {
			this.endGridWait(item);
			if (!preview.excerpt || !item.isConnected) return;
			thumb.empty();
			thumb.createDiv({
				cls: "mobile-explorer-grid-excerpt",
				text: preview.excerpt,
			});
		};
		const cached = peekNotePreview(file);
		if (cached) {
			apply(cached);
			return;
		}
		this.whenGridVisible(item, () => {
			loadNotePreview(file, this.app)
				.then(apply)
				.catch((error: unknown) => {
					this.endGridWait(item);
					console.error("Mobile Explorer: grid note preview failed", error);
				});
		});
	}

	private showGridIcon(thumb: HTMLElement, file: TFile) {
		thumb.empty();
		const icon = thumb.createDiv("mobile-explorer-grid-icon");
		setIcon(icon, fileTypeIcon(file.extension));
	}

	/**
	 * Fill a grid cell with its picture. A cached picture applies at once.
	 * Otherwise the picture is made only while the cell is on screen (with a
	 * margin). Work for a cell that scrolls away before it starts is skipped,
	 * and it is asked for again when the cell comes back. Only that cell's
	 * picture changes, so the list is not rebuilt.
	 */
	private showGridThumb(item: HTMLElement, thumb: HTMLElement, file: TFile, edge: number) {
		const apply = (url: string) => {
			this.endGridWait(item);
			if (!url || !item.isConnected) return;
			thumb.empty();
			const img = thumb.createEl("img", { cls: "mobile-explorer-grid-image" });
			img.src = url;
			img.decoding = "async";
			img.draggable = false;
			img.alt = "";
			this.addVideoBadge(thumb, file);
		};
		const cached = peekMediaThumb(file, edge);
		if (cached !== null) {
			apply(cached);
			return;
		}
		const load = (): void => {
			loadMediaThumb(
				file,
				this.app,
				() => item.isConnected && this.gridVisible.has(item),
				edge
			)
				.then((url) => {
					if (url === null) {
						// Scrolled away before it started: wait for the next time it is seen.
						if (item.isConnected) this.gridWaiters.set(item, load);
						return;
					}
					apply(url);
				})
				.catch((error: unknown) => {
					this.endGridWait(item);
					console.error("Mobile Explorer: grid thumbnail failed", error);
				});
		};
		this.whenGridVisible(item, load);
	}

	/**
	 * Play-triangle badge in the corner of a video's thumbnail or type icon
	 * (1.0.90, #G). Added after each change of the slot, since that empties it.
	 */
	private addVideoBadge(slot: HTMLElement, file: TFile) {
		if (!isVideoBadgeExtension(file.extension)) return;
		slot.addClass("has-video-badge");
		slot.createSpan({ cls: "mobile-explorer-video-badge", attr: { "aria-hidden": "true" } });
	}

	/** Run `load` when the grid cell is on screen (with a margin). */
	private whenGridVisible(item: HTMLElement, load: () => void) {
		if (typeof IntersectionObserver === "undefined") {
			this.gridVisible.add(item);
			load();
			return;
		}
		if (!this.gridObserver) {
			this.gridObserver = new IntersectionObserver(
				(entries) => {
					for (const entry of entries) {
						const el = entry.target as HTMLElement;
						if (!entry.isIntersecting) {
							this.gridVisible.delete(el);
							continue;
						}
						this.gridVisible.add(el);
						const waiting = this.gridWaiters.get(el);
						if (waiting) {
							this.gridWaiters.delete(el);
							waiting();
						}
					}
				},
				{ rootMargin: "200px 0px" }
			);
		}
		this.gridWaiters.set(item, load);
		this.gridObserver.observe(item);
	}

	/** A cell has its picture (or failed): stop watching it. */
	private endGridWait(item: HTMLElement) {
		this.gridObserver?.unobserve(item);
		this.gridWaiters.delete(item);
		this.gridVisible.delete(item);
	}

	/** Tap, Ctrl/Cmd-click and selection-mode taps for a file (row or grid cell). */
	private bindFileClick(item: HTMLElement, file: TFile) {
		item.addEventListener("click", (e) => {
			if (this.longPressTriggered) {
				this.longPressTriggered = false;
				return;
			}
			if (
				this.selectionMode ||
				(this.isDesktop && (e.metaKey || e.ctrlKey))
			) {
				this.toggleSelection(file);
				return;
			}
			if (this.selectedPaths.size > 0) this.clearSelection();
			this.openFile(file);
		});
	}

	private renderFolderItem(container: HTMLElement, folder: TFolder): HTMLElement {
		const item = container.createDiv({
			cls: "mobile-explorer-item is-folder",
		});

		const icon = item.createDiv("mobile-explorer-item-icon");
		setIcon(icon, "folder");

		const content = item.createDiv("mobile-explorer-item-content");
		content.createDiv({ cls: "mobile-explorer-item-name", text: folder.name });
		if (this.plugin.settings.showFileSize) {
			content.createDiv({
				cls: "mobile-explorer-item-meta",
				text: formatSize(this.folderBytes(folder)),
			});
		}

		const label = this.folderCountLabel(folder);
		if (label) {
			const count = item.createDiv("mobile-explorer-item-count");
			count.textContent = label;
		}

		this.renderPinMarker(item, folder.path);
		this.renderFolderNoteMarker(item, folder);
		const chevron = item.createDiv("mobile-explorer-item-chevron");
		setIcon(chevron, "chevron-right");

		this.bindFolderItem(item, folder);
		return item;
	}

	/**
	 * A folder as a tile in the full Grid (#43). Same tap, selection, drag,
	 * drop and menu as the folder row; only the look differs.
	 */
	/**
	 * A grid cell can be reached with Tab and opened with Enter or Space (#55).
	 * It runs the same click as a tap, so selection and opening stay one path.
	 */
	private makeGridCellKeyboardOpen(item: HTMLElement) {
		item.tabIndex = 0;
		item.setAttribute("role", "button");
		item.addEventListener("keydown", (e) => {
			if (e.target !== item) return;
			if (e.key !== "Enter" && e.key !== " ") return;
			e.preventDefault();
			item.click();
		});
	}

	private renderFolderTile(container: HTMLElement, folder: TFolder): HTMLElement {
		const item = container.createDiv({
			cls: "mobile-explorer-grid-item is-folder",
		});
		const thumb = item.createDiv("mobile-explorer-grid-thumb");
		setIcon(thumb.createDiv("mobile-explorer-grid-icon"), "folder");
		item.createDiv({ cls: "mobile-explorer-grid-name", text: folder.name });
		setIcon(item.createDiv("mobile-explorer-grid-check"), "check");
		this.renderPinMarker(item, folder.path);
		if (this.isDesktop) {
			setTooltip(item, folder.name, { placement: "top" });
		}
		this.bindFolderItem(item, folder);
		this.makeGridCellKeyboardOpen(item);
		return item;
	}

	/** Tap, selection, drag, drop and menu for a folder row or folder tile. */
	private bindFolderItem(item: HTMLElement, folder: TFolder) {
		item.addEventListener("click", (e) => {
			if (this.longPressTriggered) {
				this.longPressTriggered = false;
				return;
			}
			if (
				this.selectionMode ||
				(this.isDesktop && (e.metaKey || e.ctrlKey))
			) {
				this.toggleSelection(folder);
				return;
			}
			if (this.selectedPaths.size > 0) this.clearSelection();
			this.enterFolder(folder);
		});

		if (this.selectedPaths.has(folder.path)) item.addClass("is-selected");
		this.setupDragSource(item, folder);
		this.setupDropZone(item, {
			canDrop: () => this.canDropInto(folder),
			onDrop: () => void this.moveItemsToFolder(this.draggedPaths, folder),
			springNavigate: () => this.enterFolder(folder, true),
		});

		this.addContextMenu(item, folder, true);
	}

	/** The pin icon on a pinned note or folder row (folders since 1.0.87). */
	private renderPinMarker(item: HTMLElement, path: string) {
		if (!this.plugin.isPinned(path)) return;
		setIcon(item.createDiv("mobile-explorer-item-pin"), "pin");
	}

	/**
	 * The title line of a file row (#25): file-type icon at the start side, the
	 * name in the middle (it truncates first), and the type label at the end
	 * side for non-Markdown files. Both extras are optional settings. The line
	 * is a flex row with overflow hidden, so the name is cut before the label
	 * and the row sits beside the floated thumbnail grid, as the name did.
	 */
	private renderFileTitle(content: HTMLElement, file: TFile) {
		const settings = this.plugin.settings;
		const title = content.createDiv("mobile-explorer-item-title");
		if (settings.showFileTypeIcon) {
			const icon = title.createSpan("mobile-explorer-item-type-icon");
			setIcon(icon, fileTypeIcon(file.extension));
		}
		title.createDiv({ cls: "mobile-explorer-item-name", text: file.basename });
		const label = settings.showFileTypeLabel ? fileTypeLabel(file.extension) : null;
		if (label) {
			title.createSpan({ cls: "mobile-explorer-item-type-label", text: label });
		}
	}

	private renderFileItem(container: HTMLElement, file: TFile): HTMLElement {
		const item = container.createDiv({
			cls: "mobile-explorer-item is-file",
		});
		// Lines of the file name follow the Title lines setting (#42).
		item.addClass(titleLinesClass(titleLinesFor("file", this.plugin.settings.titleLines)));

		const icon = item.createDiv("mobile-explorer-item-icon");
		if (allowImageFileThumb(this.plugin.settings, file.extension)) {
			// Image files show a small thumbnail in place of the file icon (#1).
			// getResourcePath carries the mtime, so edits bust the cache.
			item.addClass("has-image-thumb");
			const img = icon.createEl("img", { cls: "mobile-explorer-item-image-thumb" });
			img.src = this.app.vault.getResourcePath(file);
			img.loading = "lazy";
			img.decoding = "async";
			img.alt = "";
		} else {
			setIcon(icon, "file-text");
			// Video and PDF files get a first-frame or first-page thumbnail (#26).
			// The type icon stays until one is ready, and on any failure.
			if (allowMediaRowThumb(this.plugin.settings, file.extension)) {
				this.showMediaRowThumb(item, icon, file);
			}
		}

		const content = item.createDiv("mobile-explorer-item-content");
		this.renderFileTitle(content, file);
		this.renderPinMarker(item, file.path);

		const dateText = this.formatDate(file.stat.mtime);
		const restParts: string[] = [];
		const ext = metaExtension(file.extension, !!this.plugin.settings.showNoteExtension);
		if (ext) restParts.push(ext);
		if (this.plugin.settings.showFileSize) restParts.push(formatSize(file.stat.size));
		if (this.plugin.settings.showAttachmentCount) {
			const embeds = this.app.metadataCache.getFileCache(file)?.embeds ?? [];
			const n = attachmentCount(
				embeds.map(
					(e) => this.app.metadataCache.getFirstLinkpathDest(e.link.split(/[#|]/)[0], file.path)?.path ?? null
				)
			);
			if (n > 0) restParts.push(n === 1 ? "1 attachment" : `${n} attachments`);
		}
		// Videos show their length right after the date (#41). It is read in
		// the background and the text is filled in when it arrives.
		const isVideoRow = mediaThumbKind(file.extension) === "video";
		const metaText = (duration: string | null) =>
			[dateText, ...(duration ? [duration] : []), ...restParts].join("  ·  ");
		const knownDuration = isVideoRow ? peekVideoDuration(file) : null;
		let metaEl: HTMLElement;
		if (this.isPreviewableFile(file)) {
			// Preview on (#1, FTA order): the meta text and tag chips form the
			// bottom line; the title line and excerpt are placed above it.
			const foot = content.createDiv({
				cls: "mobile-explorer-item-meta mobile-explorer-item-foot",
			});
			metaEl = foot.createSpan({
				cls: "mobile-explorer-item-meta-text",
				text: metaText(knownDuration),
			});
			this.renderNotePreview(item, content, file);
		} else {
			metaEl = content.createDiv({
				cls: "mobile-explorer-item-meta",
				text: metaText(knownDuration),
			});
		}
		if (isVideoRow) {
			this.showVideoDuration(item, file, (duration) => {
				metaEl.textContent = metaText(duration);
			});
		}

		if (this.isDesktop) {
			setTooltip(
				item,
				`Last modified at ${this.formatFullDateTime(file.stat.mtime)}\n` +
					`Created at ${this.formatFullDateTime(file.stat.ctime)}`,
				{ placement: "right" }
			);
		}
		if (this.selectedPaths.has(file.path)) item.addClass("is-selected");
		this.setupDragSource(item, file);
		this.bindFileClick(item, file);

		this.addContextMenu(item, file, true);
		return item;
	}

	// --- Note preview (#1) ---

	/**
	 * Rows that get an excerpt: Markdown notes, and text files (TXT, JSON…)
	 * that are small enough to read. Text previews are always on with note
	 * preview (#1, owner asked to drop the separate toggle).
	 */
	private isPreviewableFile(file: TFile): boolean {
		const settings = this.plugin.settings;
		if (!settings.showNotePreview) return false;
		if (file.extension === "md") return true;
		return (
			isPlainTextExtension(file.extension) &&
			canPreviewTextSize(file.stat.size)
		);
	}

	/**
	 * Fill a note row's preview in FTA order: title, then the configured
	 * YAML property and aliases, the excerpt (1-3 lines), and the bottom
	 * line (meta text from renderFileItem, then tag chips). Up to 3 small
	 * thumbnails of images inside the note sit on the end side. A cached
	 * preview applies at once. Otherwise the note is read only when its row
	 * scrolls into view (see whenPreviewVisible), so opening a big folder
	 * reads nothing.
	 */
	private renderNotePreview(
		item: HTMLElement,
		content: HTMLElement,
		file: TFile
	) {
		const settings = this.plugin.settings;
		const foot = content.querySelector<HTMLElement>(".mobile-explorer-item-foot");
		if (!foot) return;
		item.addClass("has-preview");
		item.addClass(`has-preview-lines-${clampPreviewLines(settings.notePreviewLines)}`);
		const apply = (preview: NotePreview) => {
			if (!item.isConnected) return;
			item.removeClass("has-preview-thumbs");
			item
				.querySelectorAll(
					".mobile-explorer-item-preview, .mobile-explorer-item-preview-meta, .mobile-explorer-item-thumbs, .mobile-explorer-item-tags"
				)
				.forEach((el) => el.remove());
			const { titleLine, tagChips } = splitPreviewParts(
				{
					property: getPropertyValue(
						preview.frontmatter,
						settings.previewPropertyKey
					),
					aliases: preview.aliases,
					tags: preview.tags,
				},
				{
					showAliases: settings.showNotePreviewAliases,
					showTags: settings.showNotePreviewTags,
				}
			);
			if (titleLine.length > 0) {
				foot.before(
					content.createDiv({
						cls: "mobile-explorer-item-preview-meta",
						text: titleLine.join("  ·  "),
					})
				);
			}
			if (preview.excerpt) {
				foot.before(
					content.createDiv({
						cls: "mobile-explorer-item-preview",
						text: preview.excerpt,
					})
				);
			}
			// Tags sit on their own full-width line under the meta text (#60).
			const tagLine = buildTagLine(tagChips, content.ownerDocument);
			if (tagLine) foot.after(tagLine);
			// Notes show no side thumbnails in "List + image grid" (#16).
			const sideThumbs =
				normalizeViewMode(settings.viewMode) === "list" && allowNoteImageThumbs(settings);
			if (sideThumbs && preview.imagePaths.length > 0) {
				const images = preview.imagePaths
					.map((path) => this.app.vault.getAbstractFileByPath(path))
					.filter((image): image is TFile => image instanceof TFile);
				// Spread across the whole note: first, last and evenly between (#1).
				const picked = pickSpreadImages(
					images,
					clampThumbnailMax(settings.notePreviewThumbnailMax)
				);
				const grid = buildThumbGrid(
					content,
					picked.map((image) => this.app.vault.getResourcePath(image))
				);
				if (grid) item.addClass("has-preview-thumbs");
			}
		};
		const cached = peekNotePreview(file);
		if (cached) {
			apply(cached);
			return;
		}
		this.whenPreviewVisible(item, () => {
			loadNotePreview(file, this.app)
				.then((preview) => apply(preview))
				.catch((error: unknown) => {
					console.error("Mobile Explorer: note preview failed", error);
				});
		});
	}

	/** Swap the type icon of a video or PDF row for its thumbnail (#26). */
	/** Reads the video length once the row is on screen, then hands it to `apply` (#41). */
	private showVideoDuration(item: HTMLElement, file: TFile, apply: (duration: string) => void) {
		if (peekVideoDuration(file) !== null) {
			const known = peekVideoDuration(file);
			if (known) apply(known);
			return;
		}
		this.whenPreviewVisible(item, () => {
			loadVideoDuration(file, this.app, () => item.isConnected)
				.then((duration) => {
					if (duration && item.isConnected) apply(duration);
				})
				.catch((error: unknown) => {
					console.error("Mobile Explorer: video duration failed", error);
				});
		});
	}

	private showMediaRowThumb(item: HTMLElement, icon: HTMLElement, file: TFile) {
		const apply = (url: string) => {
			if (!url || !item.isConnected) return;
			icon.empty();
			item.addClass("has-image-thumb");
			const img = icon.createEl("img", { cls: "mobile-explorer-item-image-thumb" });
			img.src = url;
			img.decoding = "async";
			img.draggable = false;
			img.alt = "";
			this.addVideoBadge(icon, file);
		};
		const cached = peekMediaThumb(file);
		if (cached !== null) {
			apply(cached);
			return;
		}
		this.whenPreviewVisible(item, () => {
			loadMediaThumb(file, this.app, () => item.isConnected)
				.then((url) => {
					if (url !== null) apply(url);
				})
				.catch((error: unknown) => {
					console.error("Mobile Explorer: media thumbnail failed", error);
				});
		});
	}

	/**
	 * Run `load` once the row is on screen (with a small margin). Without
	 * IntersectionObserver the load runs at once.
	 */
	private whenPreviewVisible(el: HTMLElement, load: () => void) {
		if (typeof IntersectionObserver === "undefined") {
			load();
			return;
		}
		if (!this.previewObserver) {
			this.previewObserver = new IntersectionObserver(
				(entries) => {
					for (const entry of entries) {
						if (!entry.isIntersecting) continue;
						const waiting = this.previewWaiters.get(entry.target);
						this.previewWaiters.delete(entry.target);
						this.previewObserver?.unobserve(entry.target);
						waiting?.();
					}
				},
				{ rootMargin: "200px 0px" }
			);
		}
		this.previewWaiters.set(el, load);
		this.previewObserver.observe(el);
	}

	/** Stop waiting for rows of the list that is being replaced. */
	private resetPreviewObserver() {
		this.previewObserver?.disconnect();
		this.previewObserver = null;
		this.previewWaiters.clear();
		this.gridObserver?.disconnect();
		this.gridObserver = null;
		this.gridWaiters.clear();
		this.gridVisible.clear();
	}

	/** Rebuild one row's preview after its note or metadata changed. */
	private updateNotePreview(file: TFile) {
		// Recents rows have no preview.
		if (this.showingRecents || !this.isPreviewableFile(file)) return;
		const item = this.itemEls.get(file.path);
		const content = item?.querySelector<HTMLElement>(
			".mobile-explorer-item-content"
		);
		if (item && content) this.renderNotePreview(item, content, file);
	}

	// --- Context menu: right-click (desktop) and long-press (touch) ---

	// On touch devices a long-press lifts the row (with a short vibration).
	// If the finger then moves, the row is dragged (when `canDrag` is set);
	// if it lifts without moving, the menu opens. The menu is opened only
	// after the finger is up: an Obsidian menu shown mid-gesture takes over
	// the touch on Android (and the WebView's own long-press "contextmenu"
	// cancels it), which used to leave the menu on screen and kill the drag.
	private addContextMenu(el: HTMLElement, file: TAbstractFile, canDrag = false, fromGrid = false) {
		const open = (x: number, y: number): Menu | null => {
			// A long-press can also raise a native "contextmenu" event (Android);
			// make sure only one menu opens per gesture.
			const now = Date.now();
			if (now - this.lastMenuOpenedAt < 800) return null;
			this.lastMenuOpenedAt = now;

			// If the item is part of an active multi-selection, act on the whole
			// group. Opening the menu on anything else clears the selection.
			if (
				(this.selectedPaths.size > 1 || this.selectionMode) &&
				this.selectedPaths.has(file.path)
			) {
				return this.showSelectionMenu(x, y);
			}
			if (this.selectionMode) {
				this.selectionMode = false;
				this.renderHeader();
			}
			if (this.selectedPaths.size > 0) this.clearSelection();
			return this.showContextMenu(x, y, file);
		};

		el.addEventListener("contextmenu", (e) => {
			e.preventDefault();
			// A touch long-press is handled by the touch listeners below (menu
			// on lift, drag on move). Android also raises "contextmenu" for it;
			// ignore that one so it can't open a menu under the finger.
			if (Date.now() - this.lastTouchAt < 1500) return;
			open(e.clientX, e.clientY);
		});

		// iOS never fires "contextmenu" for a long-press, so detect it from
		// touch events.
		let state: "idle" | "pending" | "pressed" | "dragging" = "idle";
		let timer: number | null = null;
		let startX = 0;
		let startY = 0;
		const clearTimer = () => {
			if (timer !== null) {
				window.clearTimeout(timer);
				timer = null;
			}
		};
		const movedFar = (touch: Touch) =>
			Math.abs(touch.clientX - startX) > 10 ||
			Math.abs(touch.clientY - startY) > 10;

		el.addEventListener(
			"touchstart",
			(e) => {
				clearTimer();
				if (state === "dragging") this.endTouchDrag(false);
				state = "idle";
				this.longPressTriggered = false;
				this.lastTouchAt = Date.now();
				if (e.touches.length !== 1) return;
				const touch = e.touches[0];
				if (!touch) return;
				startX = touch.clientX;
				startY = touch.clientY;
				state = "pending";
				timer = window.setTimeout(() => {
					timer = null;
					if (this.isAnimating || !el.isConnected) {
						state = "idle";
						return;
					}
					state = "pressed";
					// Swallow the click that follows when the finger lifts.
					this.longPressTriggered = true;
					el.addClass("is-lifted");
					navigator.vibrate?.(15);
				}, 500);
			},
			{ passive: true }
		);
		el.addEventListener(
			"touchmove",
			(e) => {
				this.lastTouchAt = Date.now();
				const touch = e.touches[0];
				if (!touch) return;
				if (state === "pending") {
					// Moved before the hold completed: it's a scroll or swipe.
					if (movedFar(touch)) {
						clearTimer();
						state = "idle";
					}
					return;
				}
				if (state === "idle") return;

				// The hold completed: this gesture is ours, not a scroll or the
				// swipe-back gesture. The list must not scroll during the hold
				// or the drag (1.0.89).
				if (touchDragHoldsScroll(state) && e.cancelable) e.preventDefault();
				e.stopPropagation();
				if (state === "pressed") {
					if (!canDrag || !movedFar(touch)) return;
					el.removeClass("is-lifted");
					state = "dragging";
					this.beginTouchDrag(file, fromGrid);
				}
				this.updateTouchDrag(touch.clientX, touch.clientY);
			},
			{ passive: false }
		);
		const finish = (drop: boolean) => (e: TouchEvent) => {
			clearTimer();
			this.lastTouchAt = Date.now();
			el.removeClass("is-lifted");
			if (state === "dragging") {
				e.stopPropagation();
				this.endTouchDrag(drop);
			} else if (state === "pressed" && drop) {
				// Held and lifted without moving: now show the menu.
				if (e.cancelable) e.preventDefault();
				open(startX, startY);
			}
			state = "idle";
		};
		el.addEventListener("touchend", finish(true));
		el.addEventListener("touchcancel", finish(false));
	}

	private showSelectionMenu(x: number, y: number): Menu {
		const items = this.getSelectedItems();
		const files = items.filter((f) => f instanceof TFile);
		const menu = new Menu();
		menu.addItem((item) =>
			item
				.setTitle(`Move ${items.length} item${items.length !== 1 ? "s" : ""} to...`)
				.setIcon("lucide-folder-input")
				.onClick(() => this.promptMove(items))
		);
		if (files.length > 0) {
			menu.addItem((item) =>
				item
					.setTitle(`Copy ${files.length} file${files.length !== 1 ? "s" : ""}`)
					.setIcon("lucide-files")
					.onClick(async () => {
						for (const f of files) await this.duplicateFile(f);
					})
			);
		}
		menu.addItem((item) =>
			item
				.setTitle(`Delete ${items.length} item${items.length !== 1 ? "s" : ""}`)
				.setIcon("lucide-trash-2")
				.setWarning(true)
				.onClick(() => this.confirmTrash(items))
		);
		menu.showAtPosition({ x, y });
		return menu;
	}

	/** Lower-cased titles of the items already in `menu` (best effort). */
	private menuTitles(menu: Menu): Set<string> {
		const titles = new Set<string>();
		const items = (menu as unknown as { items?: unknown[] }).items;
		if (!Array.isArray(items)) return titles;
		for (const it of items) {
			const el = (it as { titleEl?: HTMLElement }).titleEl;
			const text = el?.textContent?.trim().toLowerCase();
			if (text) titles.add(text);
		}
		return titles;
	}

	private internalPlugin(id: string): unknown {
		const ip = (
			this.app as unknown as {
				internalPlugins?: { getEnabledPluginById?: (id: string) => unknown };
			}
		).internalPlugins;
		return ip?.getEnabledPluginById?.(id) ?? null;
	}

	private addFolderMenuItems(
		menu: Menu,
		folder: TFolder,
		has: (...names: string[]) => boolean
	) {
		if (this.internalPlugin("canvas") && !has("New canvas")) {
			menu.addItem((item) =>
				item
					.setTitle("New canvas")
					.setIcon("lucide-layout-dashboard")
					.setSection("action")
					.onClick(() => void this.createInFolder(folder, "Untitled", "canvas",
						'{"nodes":[],"edges":[]}'))
			);
		}
		if (this.internalPlugin("bases") && !has("New base")) {
			menu.addItem((item) =>
				item
					.setTitle("New base")
					.setIcon("lucide-table")
					.setSection("action")
					.onClick(() => void this.createInFolder(folder, "Untitled", "base", ""))
			);
		}
		if (folder.isRoot()) return;
		// Pin / Unpin a folder (1.0.87): pinned folders go to the top of the
		// folder list, like pinned notes.
		const pinned = this.plugin.isPinned(folder.path);
		menu.addItem((item) =>
			item
				.setTitle(pinned ? "Unpin" : "Pin to top")
				.setIcon(pinned ? "lucide-pin-off" : "lucide-pin")
				.setSection("action")
				.onClick(() => void this.plugin.setPinned(folder.path, !pinned))
		);
		this.addFolderNoteMenuItem(menu, folder);
		if (!has("Duplicate")) {
			menu.addItem((item) =>
				item
					.setTitle("Duplicate")
					.setIcon("lucide-copy")
					.setSection("action")
					.onClick(() => void this.duplicateFolder(folder))
			);
		}
		if (!has("Move folder to...", "Move file to...")) {
			menu.addItem((item) =>
				item
					.setTitle("Move folder to...")
					.setIcon("lucide-folder-tree")
					.setSection("action")
					.onClick(() => this.promptMove([folder]))
			);
		}
		const search = this.internalPlugin("global-search") as {
			openGlobalSearch?: (q: string) => void;
		} | null;
		if (search?.openGlobalSearch && !has("Search in folder")) {
			menu.addItem((item) =>
				item
					.setTitle("Search in folder")
					.setIcon("lucide-search")
					.setSection("action")
					.onClick(() => search.openGlobalSearch?.(`path:"${folder.path}/"`))
			);
		}
		if (!has("Copy path")) {
			menu.addItem((item) =>
				item
					.setTitle("Copy path")
					.setIcon("lucide-clipboard")
					.setSection("info")
					.onClick(() => {
						void navigator.clipboard.writeText(folder.path).then(
							() => new Notice("Path copied"),
							() => new Notice("Could not copy the path")
						);
					})
			);
		}
	}

	private async createInFolder(
		folder: TFolder,
		baseName: string,
		ext: string,
		content: string
	) {
		const prefix = folder.isRoot() ? "" : folder.path + "/";
		let path = `${prefix}${baseName}.${ext}`;
		let n = 0;
		while (this.app.vault.getAbstractFileByPath(path)) {
			n++;
			path = `${prefix}${baseName} ${n}.${ext}`;
		}
		const created = await this.app.vault.create(path, content);
		void this.app.workspace.getLeaf(false).openFile(created);
	}

	/** Copy a folder and everything in it next to the original. */
	private async duplicateFolder(folder: TFolder) {
		const parent = folder.parent ?? this.app.vault.getRoot();
		const prefix = parent.isRoot() ? "" : parent.path + "/";
		let target = `${prefix}${folder.name} copy`;
		let n = 1;
		while (this.app.vault.getAbstractFileByPath(target)) {
			n++;
			target = `${prefix}${folder.name} copy ${n}`;
		}
		const copyInto = async (src: TFolder, dest: string) => {
			await this.app.vault.createFolder(dest);
			for (const child of src.children) {
				const childDest = `${dest}/${child.name}`;
				if (child instanceof TFolder) await copyInto(child, childDest);
				else if (child instanceof TFile)
					await this.app.vault.copy(child, childDest);
			}
		};
		try {
			await copyInto(folder, target);
		} catch {
			new Notice(`Could not duplicate "${folder.name}"`);
		}
	}

	private showContextMenu(x: number, y: number, file: TAbstractFile): Menu {
		const menu = new Menu();

		// The native file explorer adds core items (Open in new tab, Rename,
		// Delete, etc.) directly to the Menu *before* firing the "file-menu"
		// event.  The event only lets other plugins append their own items.
		// We must therefore add the core items ourselves.

		if (file instanceof TFile) {
			menu.addItem((item) =>
				item
					.setTitle("Open in new tab")
					.setIcon("lucide-file-plus")
					.setSection("open")
					.onClick(() => {
						void this.app.workspace.getLeaf("tab").openFile(file);
					})
			);
			if (this.isDesktop) {
				menu.addItem((item) =>
					item
						.setTitle("Open to the right")
						.setIcon("lucide-separator-vertical")
						.setSection("open")
						.onClick(() => {
							void this.app.workspace.getLeaf("split").openFile(file);
						})
				);
				menu.addItem((item) =>
					item
						.setTitle("Open in new window")
						.setIcon("lucide-picture-in-picture-2")
						.setSection("open")
						.onClick(() => {
							void this.app.workspace.getLeaf("window").openFile(file);
						})
				);
			}
			menu.addSeparator();
			const pinned = this.plugin.isPinned(file.path);
			menu.addItem((item) =>
				item
					.setTitle(pinned ? "Unpin" : "Pin to top")
					.setIcon(pinned ? "lucide-pin-off" : "lucide-pin")
					.setSection("action")
					.onClick(() => void this.plugin.setPinned(file.path, !pinned))
			);
			menu.addItem((item) =>
				item
					.setTitle("Duplicate")
					.setIcon("lucide-files")
					.setSection("action")
					.onClick(() => void this.duplicateFile(file))
			);
		}

		if (file instanceof TFolder) {
			menu.addItem((item) =>
				item
					.setTitle("New note")
					.setIcon("lucide-edit")
					.setSection("action")
					.onClick(async () => {
						const path = this.getUniquePath(file.path, "Untitled", false);
						const content = newNoteContent(
							new Date(),
							this.plugin.settings.newNoteTitles
						);
						const newFile = await this.app.vault.create(path, content);
						this.plugin.trackNewNote(newFile.path);
						await this.openNewNote(newFile, content);
					})
			);
			menu.addItem((item) =>
				item
					.setTitle("New folder")
					.setIcon("lucide-folder-plus")
					.setSection("action")
					.onClick(() => void this.createNewFolder(file))
			);
			menu.addSeparator();
		}

		menu.addItem((item) =>
			item
				.setTitle("Rename...")
				.setIcon("lucide-pencil")
				.setSection("danger")
				.onClick(() => {
					this.startInlineRename(file);
				})
		);
		// Now let other plugins contribute their items (Copy path,
		// Open in default app, Reveal in Finder, Move file to...,
		// Bookmark, etc.)
		this.app.workspace.trigger("file-menu", menu, file, "file-explorer-context-menu");

		// Delete goes in after the event, and only when nothing else added
		// one: on mobile Obsidian's own "Delete file" arrives through the
		// event, and adding ours too showed Delete twice.
		const taken = this.menuTitles(menu);
		const has = (...names: string[]) =>
			names.some((n) => taken.has(n.toLowerCase()));
		if (!has("Delete", "Delete file", "Delete folder")) {
			menu.addItem((item) => {
				item
					.setTitle("Delete")
					.setIcon("lucide-trash-2")
					.setSection("danger")
					.setWarning(true)
					.onClick(() => {
						void this.app.fileManager.promptForDeletion(file);
					});
			});
		}

		// Folder items the core File explorer has, added only when Obsidian
		// or another plugin didn't already put them in the menu.
		if (file instanceof TFolder) this.addFolderMenuItems(menu, file, has);

		// Touch has no Ctrl/Cmd, so offer selection from the menu.
		if (!this.isDesktop && !this.selectionMode) {
			menu.addItem((item) =>
				item
					.setTitle("Select")
					.setIcon("lucide-check-circle")
					.setSection("selection")
					.onClick(() => {
						this.enterSelectionMode(file);
					})
			);
		}

		menu.showAtPosition({ x, y });
		return menu;
	}

	private startInlineRename(file: TAbstractFile) {
		// One rename at a time: a second input would be destroyed when the
		// first one finishes and flushes its deferred refresh.
		if (this.isRenaming()) return;
		const el = this.itemEls.get(file.path);
		if (!el) return;
		const nameEl = el.querySelector<HTMLElement>(".mobile-explorer-item-name");
		if (!nameEl) return;

		const isFile = file instanceof TFile;
		const originalName = isFile ? file.basename : file.name;

		const input = activeDocument.createElement("input");
		input.type = "text";
		input.value = originalName;
		input.addClass("mobile-explorer-inline-rename");
		// Clicks inside the input must not activate the row (which would
		// navigate into a folder or open a note), text selection by mouse
		// must not start a row drag, and a long-press or right-click in the
		// input is for text editing, not the row's context menu.
		input.addEventListener("click", (e) => e.stopPropagation());
		input.addEventListener("dblclick", (e) => e.stopPropagation());
		input.addEventListener("contextmenu", (e) => e.stopPropagation());
		input.addEventListener("touchstart", (e) => e.stopPropagation(), {
			passive: true,
		});
		const wasDraggable = el.draggable;
		el.draggable = false;
		nameEl.replaceWith(input);
		input.focus();
		input.select();

		// A refresh that is already scheduled would rebuild the list and
		// destroy the input; hold it until the rename finishes instead.
		if (this.refreshTimer !== null) {
			this.cancelPendingRefresh();
			this.refreshDeferred = true;
		}
		this.renameInput = input;
		const finish = () => {
			el.draggable = wasDraggable;
			if (this.renameInput === input) this.renameInput = null;
			if (this.refreshDeferred) {
				this.refreshDeferred = false;
				this.debouncedRefresh();
			}
		};
		const revert = () => {
			input.replaceWith(nameEl);
			nameEl.textContent = originalName;
			finish();
		};

		let committed = false;
		const commit = async () => {
			if (committed) return;
			committed = true;

			const newName = input.value.trim();

			if (!newName || newName === originalName) {
				revert();
				return;
			}

			const parentPath = file.parent?.path ?? "/";
			const prefix =
				parentPath && parentPath !== "/" ? parentPath + "/" : "";
			const ext = isFile ? "." + file.extension : "";
			const newPath = `${prefix}${newName}${ext}`;

			try {
				await this.app.fileManager.renameFile(file, newPath);
				// Show the new name right away rather than waiting on the
				// rename event's refresh: in Recents the renamed file may not
				// be under the current folder, so that refresh never comes.
				input.replaceWith(nameEl);
				nameEl.textContent = newName;
				finish();
			} catch {
				new Notice(`Could not rename "${originalName}"`);
				revert();
			}
		};

		input.addEventListener("keydown", (e) => {
			if (e.key === "Enter") {
				e.preventDefault();
				void commit();
			} else if (e.key === "Escape") {
				committed = true;
				revert();
			}
		});
		input.addEventListener("blur", () => void commit());
	}

	private async duplicateFile(file: TFile) {
		const parent = file.parent ?? this.app.vault.getRoot();
		// The root's path is "/", which must not be used as a prefix.
		const prefix = parent.isRoot() ? "" : `${parent.path}/`;
		const basePath = `${prefix}${file.basename}`;
		// Find a unique name for the copy.
		let newPath = `${basePath} copy.${file.extension}`;
		let counter = 1;
		while (this.app.vault.getAbstractFileByPath(newPath)) {
			counter++;
			newPath = `${basePath} copy ${counter}.${file.extension}`;
		}
		try {
			await this.app.vault.copy(file, newPath);
		} catch {
			new Notice(`Could not duplicate "${file.name}"`);
		}
	}

	// --- Multi-selection (desktop) ---

	private toggleSelection(file: TAbstractFile) {
		const wasSelected = this.selectedPaths.has(file.path);
		if (this.selectedPaths.has(file.path)) {
			this.selectedPaths.delete(file.path);
			this.itemEls.get(file.path)?.removeClass("is-selected");
		} else {
			this.selectedPaths.add(file.path);
			this.itemEls.get(file.path)?.addClass("is-selected");
		}
		// Manual deselect-to-empty in touch selection mode exits the mode
		// automatically (same cleanup as Done). Only the deselect path
		// triggers this: clearSelection() callers (drag start, navigation,
		// Move/Delete completion, long-press menu) keep their own flows
		// and never route through here, so in-progress drag/drop and
		// Move/Delete are unaffected. Desktop Ctrl/Cmd toggles never enter
		// selectionMode, so they are unaffected too.
		if (wasSelected && this.selectionMode && this.selectedPaths.size === 0) {
			this.exitSelectionMode();
			return;
		}
		if (this.selectionMode) this.renderHeader();
	}

	private clearSelection() {
		for (const path of this.selectedPaths) {
			this.itemEls.get(path)?.removeClass("is-selected");
		}
		this.selectedPaths.clear();
	}

	private getSelectedItems(): TAbstractFile[] {
		const items: TAbstractFile[] = [];
		for (const path of this.selectedPaths) {
			const f = this.app.vault.getAbstractFileByPath(path);
			if (f) items.push(f);
		}
		return items;
	}

	// --- Drag & drop (native on desktop, touch-driven on mobile) ---

	private setupDragSource(item: HTMLElement, file: TAbstractFile) {
		// Touch platforms drag via the long-press gesture in addContextMenu; a
		// natively draggable row would hijack the long-press there.
		if (!this.isDesktop) return;
		item.draggable = true;
		item.addEventListener("dragstart", (e) => {
			const paths = this.beginDrag(file);
			e.dataTransfer?.setData("text/plain", paths.join("\n"));
			if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
		});
		item.addEventListener("dragend", () => this.endDrag());
	}

	private beginDrag(file: TAbstractFile): string[] {
		let paths: string[];
		if (this.selectedPaths.has(file.path)) {
			paths = [...this.selectedPaths];
		} else {
			if (this.selectedPaths.size > 0) this.clearSelection();
			paths = [file.path];
		}
		this.draggedPaths = paths;
		for (const p of paths) this.itemEls.get(p)?.addClass("is-dragging");
		this.addEdgeStrip();
		// The header shows its back block and drop buttons for the drag (#16).
		this.renderHeader();
		return paths;
	}

	private endDrag() {
		const wasDragging = this.draggedPaths.length > 0;
		for (const p of this.draggedPaths) {
			this.itemEls.get(p)?.removeClass("is-dragging");
		}
		this.draggedPaths = [];
		this.clearSpringTimer();
		this.clearDropHighlights();
		this.activeDropEl = null;
		this.springSpent = false;
		this.lastDragPoint = null;
		this.removeEdgeStrip();
		this.releaseParkedLists();
		// A spring navigation may have left the selection behind off screen.
		this.syncSelection();
		// Drop or cancel: the header goes back to its normal form.
		if (this.selectionMode || wasDragging) this.renderHeader();
	}

	/**
	 * Drag ghost for a grid cell (#16): the cell's picture as a square tile.
	 * A selection gives a stack of its first three tiles with a count badge.
	 * Only pictures already in the cache are used, so the drag starts without
	 * decoding anything; the rest show the file-type icon. Drop rules and
	 * movement are shared with the row ghost in beginTouchDrag.
	 */
	private beginGridGhost(paths: string[]) {
		const plan = ghostPlan(paths);
		const ghost = this.viewDoc().body.createDiv({
			cls: "mobile-explorer-drag-ghost is-picture",
		});
		ghost.setCssProps({
			"--mx-ghost-box": `${plan.boxPx}px`,
			"--mx-ghost-tile": `${GHOST_TILE_PX}px`,
			"--mx-ghost-inset": `${plan.insetPx}px`,
		});
		for (const tile of plan.tiles) {
			const el = ghost.createDiv({ cls: "mobile-explorer-drag-tile" });
			el.setCssProps({
				"--mx-ghost-dx": `${tile.pose.dxPx}px`,
				"--mx-ghost-dy": `${tile.pose.dyPx}px`,
				"--mx-ghost-rot": `${tile.pose.deg}deg`,
				"--mx-ghost-depth": String(tile.depth),
			});
			const entry = this.app.vault.getAbstractFileByPath(tile.path);
			const cached = entry instanceof TFile
				? peekMediaThumb(entry, this.gridEdge || undefined)
				: null;
			if (cached !== null && ghostTileShowsPicture(cached)) {
				const img = el.createEl("img", { cls: "mobile-explorer-drag-image" });
				img.src = cached;
				img.draggable = false;
				img.alt = "";
			} else {
				const icon = el.createDiv("mobile-explorer-drag-icon");
				setIcon(
					icon,
					entry instanceof TFolder
						? "folder"
						: entry instanceof TFile
							? fileTypeIcon(entry.extension)
							: "file-text"
				);
			}
		}
		if (plan.badge) {
			ghost.createDiv({ cls: "mobile-explorer-drag-badge", text: plan.badge });
		}
		this.fixTouchGhost(ghost);
		this.touchGhostEl = ghost;
		// The box size is known from the plan, so nothing is measured here.
		this.touchGhostWidth = plan.boxPx;
		this.touchGhostHeight = plan.boxPx;
	}

	/**
	 * Fix a touch ghost at the origin, body-level, above everything. It is
	 * pinned first and measured after, so the browser cannot squeeze it
	 * against whatever space is left at its static position.
	 */
	private fixTouchGhost(el: HTMLElement) {
		el.setCssStyles({
			// Inline too, in case styles.css is missing in this document.
			position: "fixed",
			pointerEvents: "none",
			left: "0px",
			top: "0px",
			transform: "none",
			zIndex: "2147483647",
		});
	}

	private beginTouchDrag(file: TAbstractFile, fromGrid = false) {
		const paths = this.beginDrag(file);
		this.touchGhostGrid = fromGrid;
		// A grid cell (#16) shows its picture, or a stack of pictures for a
		// selection. Rows keep the text ghost below.
		if (fromGrid) {
			this.beginGridGhost(paths);
			return;
		}
		const name = file instanceof TFile ? file.basename : file.name;
		// Touch-drag ghost, adapted from the two proven patterns below
		// (no code copied; the logic is the same shape):
		// 1) File Tree Alternative (ozntel/file-tree-alternative, MIT,
		//    src/components/FileView/handlers.ts onFileDragStart) delegates
		//    desktop dragging to Obsidian's own app.dragManager
		//    (dragFile/dragFiles + onDragStart) and disables native
		//    dragging on phones (FileComponent.tsx: draggable=
		//    {!Platform.isPhone}) — i.e. there is no proven touch ghost
		//    to copy, and the core dragManager cannot be driven from a
		//    touchmove stream (it needs a native DragEvent). So the
		//    touch path stays custom, as in 1.0.37 which worked.
		// 2) obsidian-kanban's DragOverlay (mgmeyers/obsidian-kanban,
		//    src/dnd/components/DragOverlay.tsx) portals the dragged
		//    element into document.body and positions it with an
		//    explicit translate3d from the drag origin + pointer
		//    delta — never measured live from the moving box.
		//    SortableJS (which kanban-style DnD is modelled on)
		//    appends its fallback ghost the same way: a clone in
		//    document.body, position:fixed, explicit width/height,
		//    zIndex 100000, pointerEvents none, moved by transform
		//    deltas from the tap point (Sortable.js _appendGhost /
		//    _onTouchMove). This ghost follows that shape: appended
		//    to <body>, explicit width measured once at drag start,
		//    positioned by explicit left/top (no transform, so
		//    nothing re-anchors it under RTL or a transformed
		//    ancestor), z-index maxed, pointer-events none.
		// Layering: plain body-level fixed box with max z-index —
		// the proven 1.0.37 stacking. No top-layer promotion of any
		// kind: 1.0.38 proved it breaks fixed positioning here.
		// The ghost lives in the view's OWN document. On Obsidian
		// 1.16+ Android the sidebar is a separate WebView, and
		// activeDocument is the main window's: a ghost appended there
		// is painted under the whole sidebar WebView (z-index cannot
		// cross WebViews), visible only past the sidebar's edge.
		const doc = this.viewDoc();
		const isCount = paths.length > 1;
		this.touchGhostEl = doc.body.createDiv({
			cls: "mobile-explorer-drag-ghost",
			text: isCount ? `${paths.length} items` : name,
		});
		// A count bubble ("7 items") must never be cut short, so it is
		// sized to its text (see .is-count in styles.css).
		if (isCount) this.touchGhostEl.addClass("is-count");
		// The card shows the same number of title lines as its row (#42).
		else
			this.touchGhostEl.addClass(
				titleLinesClass(titleLinesFor(file instanceof TFile ? "file" : "folder", this.plugin.settings.titleLines)),
			);
		// Fix the box at the origin first, then measure. Measuring while
		// it is still unpositioned lets the browser squeeze it against
		// whatever space is left at its static position, which is how
		// "7 items" came out as "7 ite…" on the phone.
		this.fixTouchGhost(this.touchGhostEl);
		// Explicit width up front (SortableJS-style): measure the
		// natural width once, then pin it. After this the box can
		// never shrink mid-drag, so the clamp in updateTouchDrag
		// always works with the true rendered width — the 1.0.40
		// screenshot shows the text clipped inside a too-narrow box
		// pinned to the right edge, i.e. the live offsetWidth read
		// during the move was far smaller than the final box.
		const { vw } = this.viewportSize(doc);
		let width: number;
		if (isCount) {
			width = Math.max(1, this.touchGhostEl.offsetWidth);
			this.touchGhostEl.setCssStyles({ width: `${width}px` });
		} else {
			// 1.0.89: measure the title on ONE line, with the box free to
			// take the text's full width. Measuring the wrapped lines of a
			// box that is already sized (1.0.88) fed a squeezed width back
			// into the fit, so the box could stay narrow and wrap every
			// word ("اتتع" in two lines in a 28 px box). The fit is then the
			// one-line width, capped at 70% of the view, and only a title
			// longer than the cap wraps.
			this.touchGhostEl.setCssStyles({ width: "max-content", whiteSpace: "nowrap" });
			const oneLine = this.widestLinePx(this.touchGhostEl);
			this.touchGhostEl.setCssStyles({ whiteSpace: "" });
			width = ghostFitWidthPx(oneLine, vw);
			this.touchGhostEl.setCssStyles({ width: `${width}px` });
		}
		this.touchGhostWidth = width;
		this.touchGhostHeight = this.touchGhostEl.offsetHeight || 36;
	}

	/**
	 * Width of the widest rendered line of a ghost's text, CSS px (1.0.88,
	 * #16). Zero when the text has no box yet.
	 */
	private widestLinePx(el: HTMLElement): number {
		const text = el.firstChild;
		if (!text) return 0;
		const range = el.ownerDocument.createRange();
		range.selectNodeContents(text);
		let widest = 0;
		for (const rect of Array.from(range.getClientRects())) {
			widest = Math.max(widest, rect.width);
		}
		range.detach();
		return widest;
	}

	/** Records the finger point; the frame applies it (see applyTouchDrag). */
	private updateTouchDrag(x: number, y: number) {
		this.pendingTouchPoint = { x, y };
		if (this.touchFrame !== null) return;
		this.touchFrame = window.requestAnimationFrame(() => {
			this.touchFrame = null;
			this.flushTouchDrag();
		});
	}

	/** Applies the pending finger point now, cancelling the queued frame. */
	private flushTouchDrag() {
		if (this.touchFrame !== null) {
			window.cancelAnimationFrame(this.touchFrame);
			this.touchFrame = null;
		}
		const point = this.pendingTouchPoint;
		if (!point) return;
		this.pendingTouchPoint = null;
		this.applyTouchDrag(point.x, point.y);
	}

	private applyTouchDrag(x: number, y: number) {
		const ghost = this.touchGhostEl;
		if (ghost) {
			// Position by explicit left/top from the finger, using the
			// width/height measured once in beginTouchDrag. No
			// transform: a transformed fixed box re-anchors against
			// transformed ancestors (the mobile drawer slides with a
			// transform) and RTL can flip translate anchoring — both
			// are ways the ghost ended up clipped at the far edge.
			// One viewport source for both axes: the visual viewport
			// (what touch clientX/clientY are measured against),
			// falling back to the layout viewport. Bottom edge sits
			// a fixed gap above the finger, as in the working
			// 1.0.37 form.
			const { vw, vh } = this.viewportSize(ghost.ownerDocument);
			const gw = this.touchGhostWidth || ghost.offsetWidth;
			const gh = this.touchGhostHeight || ghost.offsetHeight || 36;
			const margin = 8;
			// Center-x follows the finger, clamped inside the viewport.
			let left = x - gw / 2;
			left = Math.max(margin, Math.min(left, Math.max(margin, vw - gw - margin)));
			// Bottom edge a fixed gap above the finger (the finger
			// never hides the ghost, and the gap does not grow with
			// the ghost's height). 1.0.88 (#16): when that lands over the
			// header buttons, the ghost goes below the finger instead.
			// 1.0.89: only the buttons row counts. The header's subtitle
			// line under it is not a control, and counting it flipped the
			// ghost under the finger for any finger near the top of the list.
			const buttonRow = this.headerEl?.isConnected
				? this.headerEl.querySelector<HTMLElement>(".mobile-explorer-title-row")
				: null;
			const headerBottom = buttonRow ? buttonRow.getBoundingClientRect().bottom : 0;
			const top = ghostTopPx(y, gh, headerBottom, vh, 16, margin);
			// A grid ghost (#48) is centred on the finger, not above it, so it
			// moves exactly with the finger. Rows keep the placement above.
			if (this.touchGhostGrid) {
				const p = gridGhostPlacement(x, y, gw, gh, vw, vh);
				ghost.setCssStyles({ left: `${p.left}px`, top: `${p.top}px` });
			} else {
				ghost.setCssStyles({
					left: `${left}px`,
					top: `${top}px`,
				});
			}
		}

		this.lastDragPoint = { x, y };
		this.syncDropTarget(x, y);
		this.syncInsertLine(x, y);

		// Auto-scroll the list while the finger is near its top/bottom edge.
		const rect = this.listEl.getBoundingClientRect();
		const edge = 56;
		const speed =
			y < rect.top + edge ? -10 : y > rect.bottom - edge ? 10 : 0;
		if (speed === 0) {
			this.clearTouchScroll();
		} else if (this.touchScrollSpeed !== speed) {
			this.clearTouchScroll();
			this.touchScrollSpeed = speed;
			this.touchScrollTimer = window.setInterval(() => {
				this.listEl.scrollTop += speed;
			}, 16);
		}
	}

	private endTouchDrag(drop: boolean) {
		// Apply the last finger point first, so the drop target is current.
		this.flushTouchDrag();
		const zone = this.activeDropEl;
		// Read the zone before endDrag clears it. A second end event finds no
		// zone and no drag, so it does nothing.
		if (drop && zone?.isConnected) this.dropZones.get(zone)?.onDrop?.();
		this.clearTouchScroll();
		this.touchGhostEl?.remove();
		this.touchGhostEl = null;
		this.touchGhostWidth = 0;
		this.touchGhostHeight = 0;
		this.touchGhostGrid = false;
		this.endDrag();
	}

	private clearTouchScroll() {
		if (this.touchScrollTimer !== null) {
			window.clearInterval(this.touchScrollTimer);
			this.touchScrollTimer = null;
		}
		this.touchScrollSpeed = 0;
	}

	/**
	 * The drop zone under a drag (#16, rules 1.0.87). Order:
	 * 1. a zone under the finger (back block, header buttons, edge strip);
	 * 2. a folder or other drop target under the finger (not the list itself),
	 *    so a folder the finger is on keeps the drop (1.0.83);
	 * 3. the zone the dragged ghost claims most (largest overlap, with the
	 *    minimum overlap and the trash centre rule in dragZones.ts);
	 * 4. the list itself, when it is under the finger.
	 * The highlight and the drop both use the element returned here.
	 */
	private findDropZoneAt(x: number, y: number): HTMLElement | null {
		// Zones marked with data-drag-zone are hit by rectangle, with a little
		// finger slop, and the left edge strip is the whole edge band (#16, 1.0.80).
		const fingerZone = this.findMarkedZoneAt(x, y, null);
		if (fingerZone) return fingerZone;
		// Same document as the list (the sidebar WebView on Android).
		let listZone: HTMLElement | null = null;
		let node: Element | null = this.viewDoc().elementFromPoint(x, y);
		while (node) {
			if (node.instanceOf(HTMLElement)) {
				const opts = this.dropZones.get(node);
				if (opts && (!opts.canDrop || opts.canDrop())) {
					// The list itself is a drop zone too, so it must not hide the
					// zones the ghost claims. Checked below.
					if (node !== this.wrapperEl) return node;
					listZone = node;
					break;
				}
			}
			node = node.parentElement;
		}
		const ghostZone = this.findMarkedZoneAt(x, y, this.touchGhostRect());
		if (ghostZone) return ghostZone;
		return listZone;
	}

	/**
	 * The dragged ghost's rectangle in the view's document, or null when there
	 * is no ghost or it has no size yet (1.0.83, #16).
	 */
	private touchGhostRect(): ZoneRect | null {
		const el = this.touchGhostEl;
		if (!el?.isConnected) return null;
		const rect = el.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) return null;
		return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
	}

	/**
	 * The marked zone a drag is over (1.0.83, #16; 1.0.87 ghost rule): the
	 * finger inside a zone wins, else the zone the ghost claims most. `ghost`
	 * null means finger only.
	 */
	private findMarkedZoneAt(
		x: number,
		y: number,
		ghost: ZoneRect | null
	): HTMLElement | null {
		const hits: ZoneHit[] = [];
		const byZone = new Map<DragZone, HTMLElement>();
		// The edge band runs the whole height of the view, header included
		// (1.0.90): any part of the left edge goes up a folder.
		const viewRect = this.containerEl.getBoundingClientRect();
		const rtl = this.isRtl();
		this.containerEl
			.querySelectorAll<HTMLElement>("[data-drag-zone]")
			.forEach((el) => {
				const zone = el.getAttribute("data-drag-zone") as DragZone;
				const opts = this.dropZones.get(el);
				if (!opts || (opts.canDrop && !opts.canDrop())) return;
				const rect =
					zone === "edge"
						? edgeStripRect(viewRect, EDGE_STRIP_PX, rtl)
						: inflateRect(el.getBoundingClientRect(), HIT_SLOP_PX);
				hits.push({ zone, rect });
				byZone.set(zone, el);
			});
		const zone = zoneForDrag(x, y, ghost, hits, rtl);
		return zone === "none" ? null : byZone.get(zone) ?? null;
	}

	/** Moves the highlight and spring timer to whatever is under the point. */
	private syncDropTarget(x: number, y: number) {
		const zone = this.findDropZoneAt(x, y);
		if (zone !== this.activeDropEl) {
			if (this.activeDropEl) this.leaveDropZone(this.activeDropEl);
			if (zone) this.enterDropZone(zone);
		}
		// Leaving every spring-once zone re-arms it for the next hover.
		if (!zone || !this.dropZones.get(zone)?.springOnce) {
			this.springSpent = false;
		}
	}

	private enterDropZone(el: HTMLElement) {
		if (this.activeDropEl !== el) {
			// Switching zones drops the old zone's pending spring.
			this.clearSpringTimer();
			if (this.activeDropEl) this.activeDropEl.removeClass("is-drop-target");
		}
		this.activeDropEl = el;
		el.addClass("is-drop-target");
		const opts = this.dropZones.get(el);
		if (!opts?.springOnce) this.springSpent = false;
		if (opts?.springNavigate && !this.springSpent && this.springTimer === null) {
			const once = opts.springOnce === true;
			this.springTimer = window.setTimeout(() => {
				this.springTimer = null;
				if (once) this.springSpent = true;
				opts.springNavigate!();
				// The header was rebuilt under the finger: move the highlight
				// to its new block so the drag keeps going from there.
				if (once && this.lastDragPoint) {
					this.syncDropTarget(this.lastDragPoint.x, this.lastDragPoint.y);
				}
			}, opts.springDelay ?? 700);
		}
	}

	/** The folder a drag goes up to: Recents goes back to the folder it came from. */
	private dragBackTarget(): TFolder | null {
		return this.showingRecents ? this.currentFolder : this.parentForNav();
	}

	/**
	 * Drop rules for the back block and the left edge strip (#16, 1.0.80).
	 * The target is read live, so it stays right after a spring navigation.
	 */
	private backDropOptions(springDelay = 450): DropZoneOptions {
		return {
			canDrop: () => {
				const target = this.dragBackTarget();
				return (
					this.draggedPaths.length > 0 &&
					!!target &&
					canMoveInto(this.dragSources(), this.folderKey(target))
				);
			},
			onDrop: () => this.onZoneDrop("back"),
			springNavigate: () => this.navigateToParent(true),
			springDelay,
			springOnce: true,
		};
	}

	/** The rows being dragged, as files and folders. */
	private draggedItems(): TAbstractFile[] {
		return this.itemsFor(this.draggedPaths);
	}

	private itemsFor(paths: readonly string[]): TAbstractFile[] {
		const items: TAbstractFile[] = [];
		for (const path of paths) {
			const f = this.app.vault.getAbstractFileByPath(path);
			if (f) items.push(f);
		}
		return items;
	}

	private isRtl(): boolean {
		const win = this.wrapperEl.ownerDocument.defaultView ?? window;
		return win.getComputedStyle(this.wrapperEl).direction === "rtl";
	}

	/**
	 * Left-edge strip for a drag (#16, 1.0.80): a band on the view's own edge,
	 * from the header down to the bottom of the view, that goes up a folder.
	 * Mirrors to the right in RTL. Only made when there is a parent to go to.
	 */
	private addEdgeStrip() {
		this.removeEdgeStrip();
		if (!this.dragBackTarget()) return;
		const strip = this.wrapperEl.createDiv("mobile-explorer-edge-strip");
		strip.setAttr("data-drag-zone", "edge");
		if (this.isRtl()) strip.addClass("is-rtl");
		// The edge goes up at once when the finger touches it (1.0.90), not
		// after the back block's hover delay.
		this.setupDropZone(strip, this.backDropOptions(EDGE_SPRING_DELAY_MS));
		this.edgeStripEl = strip;
	}

	private removeEdgeStrip() {
		this.edgeStripEl?.remove();
		this.edgeStripEl = null;
	}

	private folderKey(folder: TFolder): string {
		return folder.isRoot() ? "/" : folder.path;
	}

	/** The dragged items in the shape the drop rules need. */
	private dragSources(): DragSource[] {
		const sources: DragSource[] = [];
		for (const path of this.draggedPaths) {
			const f = this.app.vault.getAbstractFileByPath(path);
			if (!f) continue;
			sources.push({
				path: f.path,
				parentPath: f.parent ? this.folderKey(f.parent) : "/",
				isFolder: f instanceof TFolder,
			});
		}
		return sources;
	}

	private leaveDropZone(el: HTMLElement) {
		el.removeClass("is-drop-target");
		if (this.activeDropEl === el) this.activeDropEl = null;
		this.clearSpringTimer();
	}

	private setupDropZone(el: HTMLElement, opts: DropZoneOptions) {
		this.dropZones.set(el, opts);
		el.addEventListener("dragover", (e) => {
			if (this.draggedPaths.length === 0) return;
			if (opts.canDrop && !opts.canDrop()) {
				this.clearInsertLine();
				return;
			}
			e.preventDefault();
			// Innermost drop zone wins (folder rows over the list background).
			e.stopPropagation();
			if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
			this.enterDropZone(el);
			// The insertion line shows only when the list is the target (1.0.92: desktop too).
			this.syncInsertLine(e.clientX, e.clientY);
		});
		el.addEventListener("dragleave", (e) => {
			if (e.relatedTarget instanceof Node && el.contains(e.relatedTarget))
				return;
			this.leaveDropZone(el);
		});
		if (opts.onDrop) {
			el.addEventListener("drop", (e) => {
				e.preventDefault();
				e.stopPropagation();
				this.leaveDropZone(el);
				opts.onDrop!();
			});
		}
	}

	private clearSpringTimer() {
		if (this.springTimer !== null) {
			window.clearTimeout(this.springTimer);
			this.springTimer = null;
		}
	}

	private canDropInto(target: TFolder): boolean {
		for (const path of this.draggedPaths) {
			const f = this.app.vault.getAbstractFileByPath(path);
			if (!(f instanceof TFolder)) continue;
			if (target.path === f.path || target.path.startsWith(f.path + "/"))
				return false;
		}
		return true;
	}

	private async moveItemsToFolder(paths: string[], target: TFolder) {
		let moved = 0;
		for (const path of paths) {
			const f = this.app.vault.getAbstractFileByPath(path);
			if (!f) continue;
			if (f.parent?.path === target.path) continue;
			if (
				f instanceof TFolder &&
				(target.path === f.path || target.path.startsWith(f.path + "/"))
			) {
				continue;
			}
			const newPath = target.isRoot() ? f.name : `${target.path}/${f.name}`;
			if (this.app.vault.getAbstractFileByPath(newPath)) {
				new Notice(
					`"${f.name}" already exists in ${target.name || "the vault root"}`
				);
				continue;
			}
			try {
				await this.app.fileManager.renameFile(f, newPath);
				moved++;
			} catch {
				new Notice(`Could not move "${f.name}"`);
			}
		}
		// A completed move ends the selection, including a selection kept
		// through a spring navigation (#16, 1.0.85).
		if (moved > 0) {
			this.clearSelection();
			if (this.selectionMode) this.exitSelectionMode();
		}
	}

	// --- File operations ---

	private async createNewNote() {
		const path = this.getUniquePath(
			this.currentFolder.path,
			"Untitled",
			false
		);
		const content = newNoteContent(
			new Date(),
			this.plugin.settings.newNoteTitles
		);
		const file = await this.app.vault.create(path, content);
		this.plugin.trackNewNote(file.path);
		await this.openNewNote(file, content);
	}

	/**
	 * Open a brand-new note with its editor focused (#33). Opening it without
	 * a focus request left the phone with no keyboard and no caret, so the
	 * first tap had nowhere to type. The focus is asked for in the open state
	 * and again on the next frame, once the editor is drawn. The caret starts
	 * right after the "# " of the title (new-note request, 2027-01-02).
	 */
	private async openNewNote(file: TFile, content: string) {
		const leaf = this.app.workspace.getLeaf(false);
		const at = newNoteTitleCursor(content);
		this.newTitle = at ? { path: file.path, line: at.line } : null;
		await leaf.openFile(file, {
			active: true,
			eState: at ? { focus: true, cursor: { from: at, to: at } } : { focus: true },
		});
		window.requestAnimationFrame(() => {
			if (!(leaf.view instanceof MarkdownView)) return;
			if (leaf.view.file?.path !== file.path) return;
			if (at) leaf.view.editor.setCursor(at);
			leaf.view.editor.focus();
		});
	}

	/**
	 * Capitalise the first letter typed in a new note's title (new-note
	 * request, 2027-01-02). Only while the title is still empty and only for
	 * a lowercase Latin letter. Waits until the keyboard has committed the
	 * letter (never changes text mid-composition), then stops for this note.
	 */
	private capitaliseNewTitle(editor: Editor, info: MarkdownView | MarkdownFileInfo) {
		const title = this.newTitle;
		if (!title || info.file?.path !== title.path) return;
		if ((editor as unknown as { cm?: { composing?: boolean } }).cm?.composing) return;
		const line = editor.getLine(title.line);
		const capital = capitalTitleLetter(line);
		if (capital !== null) {
			this.newTitle = null;
			editor.replaceRange(capital, { line: title.line, ch: 2 }, { line: title.line, ch: 3 });
			return;
		}
		// The title is still empty ("# " alone): keep watching. Anything else
		// typed (or the heading removed) ends the watch for this note.
		if (line !== "# ") this.newTitle = null;
	}

	/**
	 * Create a folder inside `parent` and immediately put its row into inline
	 * rename mode, so the user can type the name without a second step.
	 */
	private async createNewFolder(parent: TFolder) {
		if (this.isAnimating || this.isRenaming()) return;
		const path = this.getUniquePath(parent.path, "New folder", true);
		const folder = await this.app.vault.createFolder(path);
		// A swipe may have started during the await; rendering into a list
		// that is mid-transition would corrupt navigation state.
		if (this.isAnimating) return;

		// Make sure the new row is on screen now rather than after the
		// debounced vault-event refresh. setFolder only records history when
		// the location actually changes, so when the parent is already the
		// folder being shown this is just a re-render.
		this.setFolder(parent, folder.path);
		this.startInlineRename(folder);
	}

	private getUniquePath(
		parentPath: string,
		baseName: string,
		isFolder: boolean
	): string {
		const prefix = parentPath && parentPath !== "/" ? parentPath + "/" : "";
		const ext = isFolder ? "" : ".md";
		let name = `${baseName}${ext}`;
		let fullPath = `${prefix}${name}`;
		let counter = 0;

		while (this.app.vault.getAbstractFileByPath(fullPath)) {
			counter++;
			name = `${baseName} ${counter}${ext}`;
			fullPath = `${prefix}${name}`;
		}

		return fullPath;
	}

	/** Build a CountNode tree for counter modes, respecting hideAttachments. */
	private buildCountTree(folder: TFolder): CountNode {
		const hide = !!this.plugin.settings.hideAttachments;
		const folders: CountNode[] = [];
		const files: string[] = [];
		for (const c of folder.children) {
			if (c instanceof TFolder) folders.push(this.buildCountTree(c));
			else if (c instanceof TFile && isShownFile(c.name, hide)) files.push(c.name);
		}
		return { folders, files };
	}

	/** Badge text for a folder row, or empty when counters are hidden. */
	private folderCountLabel(folder: TFolder): string {
		const mode = this.plugin.settings.counterMode ?? "current";
		if (mode === "hidden") return "";
		const tree = this.buildCountTree(folder);
		const counts = mode === "recursive" ? countRecursive(tree) : countCurrent(tree);
		return folderBadgeText(mode, counts);
	}

	/** Size tree of a folder for folder size (#5). Built only when a size sort is active. */
	private buildSizeTree(folder: TFolder): SizeNode {
		const node: SizeNode = { files: [], folders: [] };
		for (const c of folder.children) {
			if (c instanceof TFolder) node.folders.push(this.buildSizeTree(c));
			else if (c instanceof TFile) node.files.push({ name: c.name, size: c.stat.size });
		}
		return node;
	}

	/** Total bytes of a folder's shown files (#5). Only walked for rows that display it. */
	private folderBytes(folder: TFolder): number {
		return folderSize(this.buildSizeTree(folder), !!this.plugin.settings.hideAttachments);
	}

	private getSortedChildren(folder: TFolder): TAbstractFile[] {
		const hide = !!this.plugin.settings.hideAttachments;
		const order = this.plugin.settings.sortOrder ?? "alphabetical";
		const manualRank =
			order === "manual"
				? manualRankFor(this.plugin.settings.manualOrder ?? {}, this.folderKey(folder))
				: undefined;
		const bySize = isSizeOrder(order);
		const sizeOf = (file: TAbstractFile): number | undefined => {
			if (!bySize) return undefined;
			if (file instanceof TFile) return file.stat.size;
			if (file instanceof TFolder) return this.folderBytes(file);
			return 0;
		};
		const entries = folder.children
			.filter(
				(file) =>
					file instanceof TFolder ||
					(file instanceof TFile && isShownFile(file.name, hide))
			)
			.map((file) => ({
				file,
				path: file.path,
				name: file.name,
				isFolder: file instanceof TFolder,
				mtime: file instanceof TFile ? file.stat.mtime : 0,
				ctime: file instanceof TFile ? file.stat.ctime : 0,
				size: sizeOf(file),
			}));
		const above = !!this.plugin.settings.pinnedAboveFolders;
		const sorted = sortEntries(entries, order, this.plugin.pinnedSet(), above, manualRank).map((e) => e.file);
		// Folder notes (#9): the folder's own note is listed first, above pins.
		if (!this.plugin.settings.folderNotes || folder.isRoot()) return sorted;
		return moveFolderNoteFirst(sorted, (file) =>
			file instanceof TFile && isFolderNoteName(file.basename, file.extension, folder.name)
		);
	}

	/** The folder's note (#9), or null when the feature is off, the folder is the root, or there is none. */
	private folderNoteFile(folder: TFolder): TFile | null {
		if (!this.plugin.settings.folderNotes || folder.isRoot()) return null;
		const file = this.app.vault.getAbstractFileByPath(folderNotePath(folder.path, folder.name));
		return file instanceof TFile ? file : null;
	}

	/**
	 * Folder notes (#9): a small marker on the folder row that opens the folder's
	 * note. While the list is in select mode the tap goes to the row instead.
	 */
	private renderFolderNoteMarker(item: HTMLElement, folder: TFolder) {
		if (!this.folderNoteFile(folder)) return;
		const marker = item.createDiv("mobile-explorer-item-folder-note");
		setIcon(marker, "file-text");
		marker.setAttr("aria-label", "Open folder note");
		marker.addEventListener("click", (e) => {
			if (this.selectionMode || this.selectedPaths.size > 0) return;
			e.stopPropagation();
			const note = this.folderNoteFile(folder);
			if (note) this.openFile(note);
			else this.debouncedRefresh();
		});
	}

	/** Folder menu entries for the folder note (#9): open it, or create it when missing. */
	private addFolderNoteMenuItem(menu: Menu, folder: TFolder) {
		if (!this.plugin.settings.folderNotes || folder.isRoot()) return;
		const note = this.folderNoteFile(folder);
		menu.addItem((item) =>
			item
				.setTitle(note ? "Open folder note" : "Create folder note")
				.setIcon("file-text")
				.setSection("action")
				.onClick(() => {
					if (note) this.openFile(note);
					else void this.createFolderNote(folder);
				})
		);
	}

	/** Creates an empty note named like the folder. Never overwrites: an existing item stops it. */
	private async createFolderNote(folder: TFolder) {
		const path = folderNotePath(folder.path, folder.name);
		if (this.app.vault.getAbstractFileByPath(path)) {
			new Notice("A folder note already exists");
			this.debouncedRefresh();
			return;
		}
		try {
			const created = await this.app.vault.create(path, "");
			this.debouncedRefresh();
			this.openFile(created);
		} catch {
			new Notice("Could not create the folder note");
		}
	}
}
