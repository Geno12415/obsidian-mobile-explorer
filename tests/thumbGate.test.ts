import { describe, expect, it } from "vitest";
import {
	allowImageFileThumb,
	allowMediaRowThumb,
	allowNoteImageThumbs,
	type ThumbnailGateSettings,
} from "../src/thumbGate";

const ON: ThumbnailGateSettings = {
	thumbnailLevel: 2,
	showNotePreview: true,
	showNotePreviewThumbnails: true,
};

const OFF: ThumbnailGateSettings = { ...ON, thumbnailLevel: 3 };
const LEVEL_1: ThumbnailGateSettings = { ...ON, thumbnailLevel: 1 };

describe("allowNoteImageThumbs", () => {
	it("needs level 1 or 2 and both note switches on", () => {
		expect(allowNoteImageThumbs(ON)).toBe(true);
		expect(allowNoteImageThumbs(LEVEL_1)).toBe(true);
		expect(allowNoteImageThumbs(OFF)).toBe(false);
		expect(allowNoteImageThumbs({ ...ON, showNotePreview: false })).toBe(false);
		expect(allowNoteImageThumbs({ ...ON, showNotePreviewThumbnails: false })).toBe(false);
	});
});

describe("allowImageFileThumb", () => {
	it("follows the level and needs note preview, as before", () => {
		expect(allowImageFileThumb(ON, "png")).toBe(true);
		expect(allowImageFileThumb(ON, "JPG")).toBe(true);
		expect(allowImageFileThumb(LEVEL_1, "png")).toBe(true);
		expect(allowImageFileThumb(OFF, "png")).toBe(false);
		expect(allowImageFileThumb({ ...ON, showNotePreview: false }, "png")).toBe(false);
	});

	it("ignores the note image sub-setting and non-image files", () => {
		expect(allowImageFileThumb({ ...ON, showNotePreviewThumbnails: false }, "png")).toBe(true);
		expect(allowImageFileThumb(ON, "pdf")).toBe(false);
		expect(allowImageFileThumb(ON, "md")).toBe(false);
	});
});

describe("allowMediaRowThumb", () => {
	it("gives video and PDF rows a thumbnail from the level alone", () => {
		const noPreview = { ...ON, showNotePreview: false };
		expect(allowMediaRowThumb(noPreview, "mp4")).toBe(true);
		expect(allowMediaRowThumb(noPreview, "pdf")).toBe(true);
		expect(allowMediaRowThumb(ON, "MOV")).toBe(true);
	});

	it("gives PDF no thumbnail at level 1", () => {
		expect(allowMediaRowThumb(LEVEL_1, "pdf")).toBe(false);
		expect(allowMediaRowThumb(LEVEL_1, "mp4")).toBe(true);
	});

	it("is off at level 3", () => {
		expect(allowMediaRowThumb(OFF, "mp4")).toBe(false);
		expect(allowMediaRowThumb(OFF, "pdf")).toBe(false);
	});

	it("never applies to other files", () => {
		expect(allowMediaRowThumb(ON, "png")).toBe(false);
		expect(allowMediaRowThumb(ON, "md")).toBe(false);
		expect(allowMediaRowThumb(ON, "txt")).toBe(false);
	});
});
