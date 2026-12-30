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
	});
});

describe("isShownFile (hide attachments on)", () => {
	it("keeps Markdown, Canvas, and Base", () => {
		expect(isShownFile("note.md", true)).toBe(true);
		expect(isShownFile("board.canvas", true)).toBe(true);
		expect(isShownFile("data.base", true)).toBe(true);
	});
	it("hides images, video, audio, PDF, archives and other non-notes", () => {
		for (const name of ["a.png", "g.mp4", "i.mp3", "k.pdf", "l.zip", "style.css"]) {
			expect(isShownFile(name, true), name).toBe(false);
		}
	});
});
