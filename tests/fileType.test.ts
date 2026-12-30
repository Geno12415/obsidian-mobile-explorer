import { describe, expect, it } from "vitest";
import { CUSTOM_ICON_SVG, fileTypeIcon, fileTypeLabel } from "../src/fileType";

describe("file type icon on the title line (#25)", () => {
	it("Markdown notes get the note icon", () => {
		expect(fileTypeIcon("md")).toBe("file-text");
	});
	it("maps each family to its icon", () => {
		expect(fileTypeIcon("pdf")).toBe("mobile-explorer-pdf");
		expect(fileTypeIcon("canvas")).toBe("layout-dashboard");
		expect(fileTypeIcon("png")).toBe("image");
		expect(fileTypeIcon("jpg")).toBe("image");
		expect(fileTypeIcon("mp3")).toBe("music");
		expect(fileTypeIcon("mp4")).toBe("video");
		expect(fileTypeIcon("txt")).toBe("file-text");
		expect(fileTypeIcon("log")).toBe("file-text");
		expect(fileTypeIcon("json")).toBe("file-code");
		expect(fileTypeIcon("yaml")).toBe("file-code");
		expect(fileTypeIcon("csv")).toBe("file-code");
	});
	it("HTML files get the same code icon as JSON (owner, 2026-12-31)", () => {
		expect(fileTypeIcon("html")).toBe("file-code");
		expect(fileTypeIcon("htm")).toBe("file-code");
	});
	it("ignores case", () => {
		expect(fileTypeIcon("PDF")).toBe("mobile-explorer-pdf");
		expect(fileTypeIcon("Md")).toBe("file-text");
		expect(fileTypeIcon("HTML")).toBe("file-code");
	});
	it("Word files (doc, docx) get the Word icon, as in File Tree Alternative", () => {
		expect(fileTypeIcon("docx")).toBe("mobile-explorer-docx");
		expect(fileTypeIcon("doc")).toBe("mobile-explorer-docx");
		expect(fileTypeIcon("DOCX")).toBe("mobile-explorer-docx");
	});
	it("every custom icon id has its SVG registered for addIcon", () => {
		const ids = ["pdf", "doc", "docx"].map((ext) => fileTypeIcon(ext));
		for (const id of ids) {
			expect(id.startsWith("mobile-explorer-")).toBe(true);
			expect(CUSTOM_ICON_SVG[id]).toContain("<path d=\"M");
			expect(CUSTOM_ICON_SVG[id]).toContain('transform="scale(0.09765625)"');
		}
		expect(Object.keys(CUSTOM_ICON_SVG).sort()).toEqual(["mobile-explorer-docx", "mobile-explorer-pdf"]);
	});
	it("unknown types and files with no extension get a plain file icon", () => {
		expect(fileTypeIcon("xyz")).toBe("file");
		expect(fileTypeIcon("")).toBe("file");
	});
});

describe("file type label at the end of the title line (#25)", () => {
	it("non-Markdown files get the extension in capitals", () => {
		expect(fileTypeLabel("pdf")).toBe("PDF");
		expect(fileTypeLabel("canvas")).toBe("CANVAS");
		expect(fileTypeLabel("jpg")).toBe("JPG");
		expect(fileTypeLabel("json")).toBe("JSON");
	});
	it("Markdown notes get no label, in any case", () => {
		expect(fileTypeLabel("md")).toBeNull();
		expect(fileTypeLabel("MD")).toBeNull();
	});
	it("files with no extension get no label", () => {
		expect(fileTypeLabel("")).toBeNull();
	});
});
