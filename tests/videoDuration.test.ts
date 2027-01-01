import { describe, expect, it } from "vitest";
import { formatVideoDuration, videoDurationKey } from "../src/videoDuration";

describe("formatVideoDuration (#41)", () => {
	it("shows minutes and seconds under an hour", () => {
		expect(formatVideoDuration(155)).toBe("2:35");
		expect(formatVideoDuration(62)).toBe("1:02");
		expect(formatVideoDuration(9)).toBe("0:09");
		expect(formatVideoDuration(59.9)).toBe("0:59");
	});

	it("shows hours from one hour up", () => {
		expect(formatVideoDuration(3723)).toBe("1:02:03");
		expect(formatVideoDuration(3600)).toBe("1:00:00");
		expect(formatVideoDuration(36000 + 59 * 60 + 59)).toBe("10:59:59");
	});

	it("gives null when the length is unknown or too short", () => {
		expect(formatVideoDuration(Number.NaN)).toBeNull();
		expect(formatVideoDuration(Number.POSITIVE_INFINITY)).toBeNull();
		expect(formatVideoDuration(-3)).toBeNull();
		expect(formatVideoDuration(0)).toBeNull();
		expect(formatVideoDuration(0.4)).toBeNull();
	});
});

describe("videoDurationKey (#41)", () => {
	it("changes when the file is edited or resized", () => {
		const base = videoDurationKey("Clips/a.mp4", 1000, 500);
		expect(videoDurationKey("Clips/a.mp4", 1001, 500)).not.toBe(base);
		expect(videoDurationKey("Clips/a.mp4", 1000, 501)).not.toBe(base);
		expect(videoDurationKey("Clips/b.mp4", 1000, 500)).not.toBe(base);
		expect(videoDurationKey("Clips/a.mp4", 1000, 500)).toBe(base);
	});
});
