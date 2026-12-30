import { describe, expect, it } from "vitest";
import {
	canPreviewTextSize,
	clampPreviewLines,
	clampThumbnailMax,
	collectImagePaths,
	extractExcerpt,
	extractImageLinks,
	extractPlainTextExcerpt,
	formatPropertyValue,
	getPropertyValue,
	isImageExtension,
	isPlainTextExtension,
	PLAIN_TEXT_MAX_BYTES,
	PreviewCacheStore,
	pickSpreadImages,
	spreadIndexes,
	splitPreviewParts,
	stripMarkdown,
} from "../src/preview";

describe("row order: title line vs tag chips (#1, FTA order)", () => {
	const note = {
		property: "Done",
		aliases: ["A1", "A2", "A3"],
		tags: ["#msg", "#InMenu", "#x", "#y"],
	};
	it("puts property and aliases on the title line, tags apart", () => {
		expect(
			splitPreviewParts(note, { showAliases: true, showTags: true })
		).toEqual({
			titleLine: ["Done", "A1", "A2"],
			tagChips: ["#msg", "#InMenu", "#x"],
		});
	});
	it("hides aliases and tags when their sub-settings are off", () => {
		expect(
			splitPreviewParts(note, { showAliases: false, showTags: false })
		).toEqual({ titleLine: ["Done"], tagChips: [] });
	});
	it("returns an empty title line when there is nothing to show", () => {
		expect(
			splitPreviewParts(
				{ property: "", aliases: [], tags: [] },
				{ showAliases: true, showTags: true }
			)
		).toEqual({ titleLine: [], tagChips: [] });
	});
});

describe("excerpt (#1)", () => {
	it("skips the YAML block using the metadata offset", () => {
		const content = "---\ntags: [a]\n---\nFirst real line.";
		const end = content.indexOf("---\nFirst") + 4;
		expect(extractExcerpt(content, end, "Note")).toBe("First real line.");
	});
	it("finds the YAML block in the text when there is no metadata", () => {
		expect(extractExcerpt("---\nx: 1\n---\nBody text.", null, "Note")).toBe(
			"Body text."
		);
	});
	it("drops a leading H1 that only repeats the file name", () => {
		expect(extractExcerpt("# My note\n\nThe body.", null, "My note")).toBe(
			"The body."
		);
	});
	it("keeps a leading H1 with different text", () => {
		expect(extractExcerpt("# Other title\n\nThe body.", null, "My note")).toBe(
			"Other title The body."
		);
	});
	it("strips markdown markup from the excerpt", () => {
		const content =
			"# Title\n\nSome **bold** and a [[Other note|link]] plus ![[pic.png]].\n- [ ] a task";
		expect(extractExcerpt(content, null, "Note")).toBe(
			"Title Some bold and a link plus . a task"
		);
	});
	it("caps the excerpt at 300 characters", () => {
		const excerpt = extractExcerpt("word ".repeat(200), null, "Note");
		expect(excerpt.length).toBe(300);
	});
	it("only scans the beginning of long notes", () => {
		const content = "Start.\n" + "x".repeat(4000) + "\nTail marker.";
		expect(extractExcerpt(content, null, "Note")).not.toContain("Tail marker.");
	});
	it("is empty for a note with only frontmatter", () => {
		expect(extractExcerpt("---\nx: 1\n---\n", null, "Note")).toBe("");
	});
});

describe("stripMarkdown (#1)", () => {
	it("keeps wiki link text and drops embeds", () => {
		expect(stripMarkdown("See [[Note]] and [[Note|alias]], not ![[img.png]].")).toBe(
			"See Note and alias, not ."
		);
	});
	it("keeps markdown link text", () => {
		expect(stripMarkdown("Read [the docs](https://example.com).")).toBe(
			"Read the docs."
		);
	});
	it("drops code blocks and comments", () => {
		expect(stripMarkdown("Before ```js\ncode()\n``` %%hidden%% after")).toBe(
			"Before after"
		);
	});
	it("drops headings, quotes, lists and task markers", () => {
		expect(stripMarkdown("## Heading\n> quoted\n- item\n1. first\n- [x] done")).toBe(
			"Heading quoted item first done"
		);
	});
	it("drops callout markers, block ids and emphasis", () => {
		expect(stripMarkdown("> [!note] Title\n**bold** ==mark== `code` ^block-1")).toBe(
			"Title bold mark code"
		);
	});
});

describe("property value (#1)", () => {
	it("joins lists and skips objects", () => {
		expect(formatPropertyValue(["a", "b"])).toBe("a, b");
		expect(formatPropertyValue({ nested: 1 })).toBe("");
		expect(formatPropertyValue(null)).toBe("");
	});
	it("shows wiki links as their alias or name", () => {
		expect(formatPropertyValue("[[Note|alias]]")).toBe("alias");
		expect(formatPropertyValue("[[Note]]")).toBe("Note");
	});
	it("looks up keys case-insensitively", () => {
		expect(getPropertyValue({ Status: "done" }, "status")).toBe("done");
	});
	it("is empty for a missing key or empty key", () => {
		expect(getPropertyValue({ a: 1 }, "b")).toBe("");
		expect(getPropertyValue({ a: 1 }, "")).toBe("");
		expect(getPropertyValue(null, "a")).toBe("");
	});
});

describe("image extensions (#1)", () => {
	it("recognizes images case-insensitively", () => {
		expect(isImageExtension("PNG")).toBe(true);
		expect(isImageExtension("webp")).toBe(true);
	});
	it("rejects non-images", () => {
		expect(isImageExtension("pdf")).toBe(false);
		expect(isImageExtension("md")).toBe(false);
	});
});

describe("preview lines (#1)", () => {
	it("defaults to 2 when missing or not a number", () => {
		expect(clampPreviewLines(undefined)).toBe(2);
		expect(clampPreviewLines("3")).toBe(2);
		expect(clampPreviewLines(NaN)).toBe(2);
	});
	it("keeps 1 to 3 as they are", () => {
		expect(clampPreviewLines(1)).toBe(1);
		expect(clampPreviewLines(3)).toBe(3);
	});
	it("clamps out-of-range values and rounds fractions", () => {
		expect(clampPreviewLines(0)).toBe(1);
		expect(clampPreviewLines(-4)).toBe(1);
		expect(clampPreviewLines(7)).toBe(3);
		expect(clampPreviewLines(2.4)).toBe(2);
	});
});

describe("preview thumbnails (#1)", () => {
	it("spreads the picks over the whole note: first, last, even between", () => {
		expect(spreadIndexes(16, 4)).toEqual([0, 5, 10, 15]);
		expect(spreadIndexes(10, 3)).toEqual([0, 5, 9]);
		expect(spreadIndexes(5, 2)).toEqual([0, 4]);
	});
	it("gives all images when there are fewer than the max", () => {
		expect(spreadIndexes(3, 4)).toEqual([0, 1, 2]);
		expect(spreadIndexes(2, 4)).toEqual([0, 1]);
	});
	it("handles one pick, one image and no images", () => {
		expect(spreadIndexes(16, 1)).toEqual([0]);
		expect(spreadIndexes(1, 4)).toEqual([0]);
		expect(spreadIndexes(0, 4)).toEqual([]);
	});
	it("picks the images at those indexes", () => {
		const images = Array.from({ length: 16 }, (_, i) => `a/${i}.png`);
		expect(pickSpreadImages(images, 4)).toEqual([
			"a/0.png",
			"a/5.png",
			"a/10.png",
			"a/15.png",
		]);
		expect(pickSpreadImages(images, 1)).toEqual(["a/0.png"]);
		expect(pickSpreadImages([], 4)).toEqual([]);
	});
	it("finds wiki and Markdown image links in document order", () => {
		const note = [
			"# Trip",
			"![[one.png|200]] and text",
			"![alt text](pics/two%20b.jpg \"title\")",
			"![[three.webp#frag]]",
			"[[not-an-embed.png]] and ![[notes.md]] and ![[doc.pdf]]",
			"![remote](https://example.com/x.png)",
		].join("\n");
		expect(extractImageLinks(note)).toEqual([
			"one.png",
			"pics/two b.jpg",
			"three.webp",
		]);
	});
	it("skips images inside code blocks", () => {
		const note = "```\n![[hidden.png]]\n```\n![[shown.png]]";
		expect(extractImageLinks(note)).toEqual(["shown.png"]);
	});
	it("keeps unresolved links out and does not count repeats twice", () => {
		expect(
			collectImagePaths(["a/1.png", null, "a/1.png", "n/other.md", undefined, "a/x.PNG"])
		).toEqual(["a/1.png", "a/x.PNG"]);
		expect(collectImagePaths([])).toEqual([]);
	});
	it("clamps the max thumbnails setting to 1 to 4, default 4", () => {
		expect(clampThumbnailMax(undefined)).toBe(4);
		expect(clampThumbnailMax(0)).toBe(1);
		expect(clampThumbnailMax(9)).toBe(4);
		expect(clampThumbnailMax(2.6)).toBe(3);
	});
});

describe("preview cache store (#1)", () => {
	it("returns the entry only while the mtime matches", () => {
		const store = new PreviewCacheStore<string>();
		store.set("a.md", 100, "first");
		expect(store.get("a.md", 100)).toBe("first");
		expect(store.get("a.md", 101)).toBeNull();
		expect(store.get("b.md", 100)).toBeNull();
	});
	it("replaces an entry when the same path is set again", () => {
		const store = new PreviewCacheStore<string>();
		store.set("a.md", 1, "old");
		store.set("a.md", 2, "new");
		expect(store.size).toBe(1);
		expect(store.get("a.md", 2)).toBe("new");
	});
	it("drops the oldest entries beyond the limit", () => {
		const store = new PreviewCacheStore<number>(2);
		store.set("a.md", 1, 1);
		store.set("b.md", 1, 2);
		store.set("c.md", 1, 3);
		expect(store.size).toBe(2);
		expect(store.get("a.md", 1)).toBeNull();
		expect(store.get("c.md", 1)).toBe(3);
	});
	it("deletes one path or clears everything", () => {
		const store = new PreviewCacheStore<number>();
		store.set("a.md", 1, 1);
		store.set("b.md", 1, 2);
		store.delete("a.md");
		expect(store.get("a.md", 1)).toBeNull();
		store.clear();
		expect(store.size).toBe(0);
	});
});

describe("plain text extensions (#1)", () => {
	it("accepts TXT and JSON, ignoring case", () => {
		expect(isPlainTextExtension("txt")).toBe(true);
		expect(isPlainTextExtension("JSON")).toBe(true);
		expect(isPlainTextExtension("csv")).toBe(true);
	});
	it("rejects notes, images and other binaries", () => {
		expect(isPlainTextExtension("md")).toBe(false);
		expect(isPlainTextExtension("png")).toBe(false);
		expect(isPlainTextExtension("pdf")).toBe(false);
		expect(isPlainTextExtension("")).toBe(false);
	});
});

describe("plain text size cap (#1)", () => {
	it("reads files up to 1 MB", () => {
		expect(PLAIN_TEXT_MAX_BYTES).toBe(1024 * 1024);
		expect(canPreviewTextSize(0)).toBe(true);
		expect(canPreviewTextSize(PLAIN_TEXT_MAX_BYTES)).toBe(true);
	});
	it("skips bigger, negative or unknown sizes without reading", () => {
		expect(canPreviewTextSize(PLAIN_TEXT_MAX_BYTES + 1)).toBe(false);
		expect(canPreviewTextSize(-1)).toBe(false);
		expect(canPreviewTextSize(Number.NaN)).toBe(false);
	});
});

describe("plain text excerpt (#1)", () => {
	it("collapses JSON whitespace into one compact line, without parsing", () => {
		const json = '{\n  "name": "Ali",\n\t"count": 2\n}';
		expect(extractPlainTextExcerpt(json)).toBe('{ "name": "Ali", "count": 2 }');
	});
	it("keeps plain text words and drops blank lines at the start", () => {
		expect(extractPlainTextExcerpt("\n\n  Hello\n\nworld  ")).toBe("Hello world");
	});
	it("caps the excerpt at 300 characters", () => {
		expect(extractPlainTextExcerpt("a".repeat(500))).toHaveLength(300);
	});
	it("only looks at the first 4000 characters", () => {
		expect(extractPlainTextExcerpt(" ".repeat(4000) + "hidden")).toBe("");
	});
	it("gives an empty excerpt for binary-looking content", () => {
		expect(extractPlainTextExcerpt("PK\u0000\u0003 data")).toBe("");
	});
	it("gives an empty excerpt for an empty file", () => {
		expect(extractPlainTextExcerpt("")).toBe("");
	});
});
