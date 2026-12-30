/**
 * Obsidian-facing note preview cache (#1). Cache shape, mtime validation
 * and pending-load dedupe adapted from File Tree Alternative 2.6.7
 * utils/previewCache.ts (MIT, ozntel/file-tree-alternative).
 * Notes are read only when their row is on screen (see view.ts).
 */
import { App, TFile, getAllTags, parseFrontMatterAliases } from "obsidian";
import {
	PreviewCacheStore,
	canPreviewTextSize,
	collectImagePaths,
	extractExcerpt,
	extractImageLinks,
	extractPlainTextExcerpt,
	isPlainTextExtension,
} from "./preview";

export interface NotePreview {
	mtime: number;
	excerpt: string;
	tags: string[];
	aliases: string[];
	imagePaths: string[];
	frontmatter: Record<string, unknown> | null;
}

const cache = new PreviewCacheStore<NotePreview>();
const pending = new Map<string, Promise<NotePreview>>();
// Bumped on clear so loads that finish after an unload never refill it.
let generation = 0;

/** Cached preview, only when it still matches the file's modification time. */
export function peekNotePreview(file: TFile): NotePreview | null {
	return cache.get(file.path, file.stat.mtime);
}

export function loadNotePreview(
	file: TFile,
	app: App
): Promise<NotePreview> {
	const cached = peekNotePreview(file);
	if (cached) return Promise.resolve(cached);
	const inFlight = pending.get(file.path);
	if (inFlight) return inFlight;

	const startGeneration = generation;
	const mtime = file.stat.mtime;
	const promise: Promise<NotePreview> = buildNotePreview(file, app, mtime)
		.then((preview) => {
			if (startGeneration === generation) {
				cache.set(file.path, mtime, preview);
			}
			return preview;
		})
		.finally(() => {
			if (pending.get(file.path) === promise) pending.delete(file.path);
		});
	pending.set(file.path, promise);
	return promise;
}

/** Drop the entry after a note edit, rename or delete; the next load rebuilds. */
export function invalidateNotePreview(path: string) {
	cache.delete(path);
}

export function clearNotePreviewCache() {
	cache.clear();
	pending.clear();
	generation++;
}

async function buildNotePreview(
	file: TFile,
	app: App,
	mtime: number
): Promise<NotePreview> {
	if (isPlainTextExtension(file.extension)) {
		return buildTextPreview(file, app, mtime);
	}
	const metadata = app.metadataCache.getFileCache(file);
	const content = await app.vault.cachedRead(file);
	const preview: NotePreview = {
		mtime,
		excerpt: extractExcerpt(
			content,
			metadata?.frontmatterPosition?.end.offset ?? null,
			file.basename
		),
		tags: [],
		aliases: [],
		imagePaths: [],
		frontmatter: metadata?.frontmatter ?? null,
	};
	if (metadata) {
		preview.tags = Array.from(new Set(getAllTags(metadata) ?? []));
		preview.aliases = (parseFrontMatterAliases(metadata.frontmatter) ?? [])
			.map((alias) => String(alias).trim())
			.filter((alias) => alias !== "");
	}
	// Every embedded image of the note, in order; the row picks a spread of them (#1).
	const resolved = extractImageLinks(content).map(
		(link) => app.metadataCache.getFirstLinkpathDest(link, file.path)?.path
	);
	preview.imagePaths = collectImagePaths(resolved);
	return preview;
}

/**
 * Text files (TXT, JSON and similar) get only an excerpt: no metadata,
 * tags, aliases or images. Files over the size cap are not read at all.
 */
async function buildTextPreview(
	file: TFile,
	app: App,
	mtime: number
): Promise<NotePreview> {
	const preview: NotePreview = {
		mtime,
		excerpt: "",
		tags: [],
		aliases: [],
		imagePaths: [],
		frontmatter: null,
	};
	if (!canPreviewTextSize(file.stat.size)) return preview;
	const content = await app.vault.read(file);
	preview.excerpt = extractPlainTextExcerpt(content);
	return preview;
}
