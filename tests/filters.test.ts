import { describe, expect, it } from "vitest";
import { fileExtension, isShownFile } from "../src/filters";

describe("fileExtension", () => {
	it("returns lowercase extension without the dot", () => {
		expect(fileExtension("Photo.PNG")).toBe("png");
		expect(fileExtension("note.md")).toBe("md");
	});
	it("returns empty when there is no extension", () => {
		expect(fileExtension("README")).toBe("");
		expect(fileExtension(".gitignore")).toBe("");
	});
});

describe("isShownFile (hide attachments off)", () => {
	it("shows every file", () => {
		expect(isShownFile("a.md", false)).toBe(true);
		expect(isShownFile("pic.png", false)).toBe(true);
		expect(isShownFile("doc.pdf", false)).toBe(true);
		expect(isShownFile("song.mp3", false)).toBe(true);
	});
});

describe("isShownFile (hide attachments on)", () => {
	it("keeps Markdown, Canvas, and Base", () => {
		expect(isShownFile("note.md", true)).toBe(true);
		expect(isShownFile("board.canvas", true)).toBe(true);
		expect(isShownFile("data.base", true)).toBe(true);
		expect(isShownFile("Note.MD", true)).toBe(true);
	});
	it("hides images, video, audio, PDF, archives", () => {
		for (const name of [
			"a.png",
			"b.jpg",
			"c.jpeg",
			"d.gif",
			"e.webp",
			"f.svg",
			"g.mp4",
			"h.mov",
			"i.mp3",
			"j.wav",
			"k.pdf",
			"l.zip",
			"m.rar",
			"n.7z",
			"o.tar",
			"p.gz",
		]) {
			expect(isShownFile(name, true), name).toBe(false);
		}
	});
	it("hides other non-note files", () => {
		expect(isShownFile("style.css", true)).toBe(false);
		expect(isShownFile("data.json", true)).toBe(false);
		expect(isShownFile("script.js", true)).toBe(false);
		expect(isShownFile("noext", true)).toBe(false);
	});
});
