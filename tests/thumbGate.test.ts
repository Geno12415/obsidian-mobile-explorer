import { describe, expect, it } from "vitest";
import {
	allowImageFileThumb,
	allowMediaRowThumb,
	allowNoteImageThumbs,
	type ThumbnailGateSettings,
} from "../src/thumbGate";

const ON: ThumbnailGateSettings = {
	showThumbnails: true,
	showNotePreview: true,
	showNotePreviewThumbnails: true,
};

describe("allowNoteImageThumbs", () => {
	it("needs all three switches on", () => {
		expect(allowNoteImageThumbs(ON)).toBe(true);
		expect(allowNoteImageThumbs({ ...ON, showThumbnails: false })).toBe(false);
		expect(allowNoteImageThumbs({ ...ON, showNotePreview: false })).toBe(false);
		expect(allowNoteImageThumbs({ ...ON, showNotePreviewThumbnails: false })).toBe(false);
	});
});

describe("allowImageFileThumb", () => {
	it("follows the master and needs note preview, as before", () => {
		expect(allowImageFileThumb(ON, "png")).toBe(true);
		expect(allowImageFileThumb(ON, "JPG")).toBe(true);
		expect(allowImageFileThumb({ ...ON, showThumbnails: false }, "png")).toBe(false);
		expect(allowImageFileThumb({ ...ON, showNotePreview: false }, "png")).toBe(false);
	});

	it("ignores the note image sub-setting and non-image files", () => {
		expect(allowImageFileThumb({ ...ON, showNotePreviewThumbnails: false }, "png")).toBe(true);
		expect(allowImageFileThumb(ON, "pdf")).toBe(false);
		expect(allowImageFileThumb(ON, "md")).toBe(false);
	});
});

describe("allowMediaRowThumb", () => {
	it("gives video and PDF rows a thumbnail from the master alone", () => {
		const noPreview = { ...ON, showNotePreview: false };
		expect(allowMediaRowThumb(noPreview, "mp4")).toBe(true);
		expect(allowMediaRowThumb(noPreview, "pdf")).toBe(true);
		expect(allowMediaRowThumb(ON, "MOV")).toBe(true);
	});

	it("is off when the master is off", () => {
		const off = { ...ON, showThumbnails: false };
		expect(allowMediaRowThumb(off, "mp4")).toBe(false);
		expect(allowMediaRowThumb(off, "pdf")).toBe(false);
	});

	it("never applies to other files", () => {
		expect(allowMediaRowThumb(ON, "png")).toBe(false);
		expect(allowMediaRowThumb(ON, "md")).toBe(false);
		expect(allowMediaRowThumb(ON, "txt")).toBe(false);
	});
});
