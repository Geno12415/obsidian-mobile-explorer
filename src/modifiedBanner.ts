// The "Modified ..." banner at the top of open notes (#7, display only —
// never writes to any file). Injection pattern adapted from
// Obsidian-Running-Head (MIT, Flavio Azurita), ui/metadata-header:
// idempotent remove-then-insert before the first safe anchor, skipping
// embeds, so re-renders and mode switches don't duplicate or misplace it.
import { MarkdownView, type App } from "obsidian";
import { modifiedLabel } from "./newFile";

export const MODIFIED_BANNER_CLASS = "mobile-explorer-modified-banner";

/** First match that is not inside an embedded note. */
function findSafeAnchor(
	contentEl: HTMLElement,
	selector: string
): Element | null {
	for (const el of Array.from(contentEl.querySelectorAll(selector))) {
		if (!el.closest(".markdown-embed")) return el;
	}
	return null;
}

/**
 * Bring every open markdown view's banner in line with the setting:
 * remove old banners, then inject a fresh one when enabled. Called on
 * leaf/layout/file changes and after vault saves; cheap and idempotent.
 */
export function updateModifiedBanners(app: App, enabled: boolean) {
	app.workspace.iterateAllLeaves((leaf) => {
		const view = leaf.view;
		if (!(view instanceof MarkdownView)) return;
		const contentEl = view.contentEl;
		for (const el of Array.from(
			contentEl.querySelectorAll(`.${MODIFIED_BANNER_CLASS}`)
		)) {
			if (!el.closest(".markdown-embed")) el.remove();
		}
		const file = view.file;
		if (!enabled || !file) return;
		const anchor =
			findSafeAnchor(contentEl, ".inline-title") ??
			findSafeAnchor(contentEl, ".metadata-container") ??
			findSafeAnchor(contentEl, ".cm-content") ??
			findSafeAnchor(contentEl, ".markdown-preview-sizer")
				?.firstElementChild ??
			null;
		const banner = createDiv({
			cls: MODIFIED_BANNER_CLASS,
			text: modifiedLabel(file.stat.mtime),
		});
		// Insertion adopts the node into the view's own document, so
		// popout windows and the phone's split WebViews are safe.
		if (anchor) anchor.before(banner);
		else contentEl.prepend(banner);
	});
}
