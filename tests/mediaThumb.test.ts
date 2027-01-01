import { describe, expect, it } from "vitest";
import {
	canMakeMediaThumb,
	fitThumbSize,
	gridThumbKind,
	IMAGE_THUMB_MAX_BYTES,
	isVideoBadgeExtension,
	mediaThumbKind,
	MEDIA_THUMB_EDGE,
	PDF_THUMB_MAX_BYTES,
	TaskLimiter,
	VIDEO_THUMB_MAX_BYTES,
	videoSeekTime,
} from "../src/mediaThumb";

describe("mediaThumbKind", () => {
	it("maps video extensions", () => {
		for (const ext of ["mp4", "mov", "webm", "mkv", "m4v", "3gp", "ogv"]) {
			expect(mediaThumbKind(ext)).toBe("video");
		}
	});

	it("maps pdf and ignores case", () => {
		expect(mediaThumbKind("pdf")).toBe("pdf");
		expect(mediaThumbKind("PDF")).toBe("pdf");
		expect(mediaThumbKind("MP4")).toBe("video");
	});

	it("returns null for other files", () => {
		expect(mediaThumbKind("png")).toBeNull();
		expect(mediaThumbKind("md")).toBeNull();
		expect(mediaThumbKind("avi")).toBeNull();
		expect(mediaThumbKind("")).toBeNull();
	});
});

describe("canMakeMediaThumb", () => {
	it("allows files up to the cap", () => {
		expect(canMakeMediaThumb("video", VIDEO_THUMB_MAX_BYTES)).toBe(true);
		expect(canMakeMediaThumb("pdf", PDF_THUMB_MAX_BYTES)).toBe(true);
		expect(canMakeMediaThumb("pdf", 1)).toBe(true);
	});

	it("refuses files over the cap", () => {
		expect(canMakeMediaThumb("video", VIDEO_THUMB_MAX_BYTES + 1)).toBe(false);
		expect(canMakeMediaThumb("pdf", PDF_THUMB_MAX_BYTES + 1)).toBe(false);
	});

	it("uses a smaller cap for pdf than for video", () => {
		const big = PDF_THUMB_MAX_BYTES + 1;
		expect(canMakeMediaThumb("video", big)).toBe(true);
		expect(canMakeMediaThumb("pdf", big)).toBe(false);
	});

	it("refuses empty or unknown sizes", () => {
		expect(canMakeMediaThumb("video", 0)).toBe(false);
		expect(canMakeMediaThumb("pdf", -5)).toBe(false);
		expect(canMakeMediaThumb("pdf", Number.NaN)).toBe(false);
		expect(canMakeMediaThumb("video", Number.POSITIVE_INFINITY)).toBe(false);
	});
});

describe("fitThumbSize", () => {
	it("scales a wide picture down to the edge", () => {
		expect(fitThumbSize(1920, 1080)).toEqual({
			width: MEDIA_THUMB_EDGE,
			height: 54,
		});
	});

	it("scales a tall page down to the edge", () => {
		expect(fitThumbSize(612, 792)).toEqual({ width: 74, height: 96 });
	});

	it("does not enlarge a small source", () => {
		expect(fitThumbSize(50, 40)).toEqual({ width: 50, height: 40 });
	});

	it("keeps at least one pixel on each side", () => {
		expect(fitThumbSize(10000, 1)).toEqual({ width: 96, height: 1 });
	});

	it("returns zero for unusable sizes", () => {
		expect(fitThumbSize(0, 100)).toEqual({ width: 0, height: 0 });
		expect(fitThumbSize(100, -1)).toEqual({ width: 0, height: 0 });
		expect(fitThumbSize(Number.NaN, 100)).toEqual({ width: 0, height: 0 });
		expect(fitThumbSize(100, Number.POSITIVE_INFINITY)).toEqual({
			width: 0,
			height: 0,
		});
	});

	it("uses the given edge", () => {
		expect(fitThumbSize(400, 200, 100)).toEqual({ width: 100, height: 50 });
	});
});

describe("videoSeekTime", () => {
	it("seeks half a second in for normal clips", () => {
		expect(videoSeekTime(120)).toBe(0.5);
	});

	it("seeks to the middle of a very short clip", () => {
		expect(videoSeekTime(0.4)).toBeCloseTo(0.2);
	});

	it("returns zero when the duration is unknown", () => {
		expect(videoSeekTime(0)).toBe(0);
		expect(videoSeekTime(-3)).toBe(0);
		expect(videoSeekTime(Number.NaN)).toBe(0);
		expect(videoSeekTime(Number.POSITIVE_INFINITY)).toBe(0);
	});
});

describe("TaskLimiter", () => {
	async function flushMicrotasks() {
		for (let i = 0; i < 20; i++) await Promise.resolve();
	}

	function deferred<T = void>() {
		let resolve!: (value: T) => void;
		let reject!: (reason?: unknown) => void;
		const promise = new Promise<T>((res, rej) => {
			resolve = res;
			reject = rej;
		});
		return { promise, resolve, reject };
	}

	it("never runs more tasks than the limit", async () => {
		const limiter = new TaskLimiter(2);
		let running = 0;
		let peak = 0;
		const gates = Array.from({ length: 5 }, () => deferred());
		const jobs = gates.map((gate) =>
			limiter.run(async () => {
				running++;
				peak = Math.max(peak, running);
				await gate.promise;
				running--;
				return true;
			}),
		);
		await flushMicrotasks();
		expect(running).toBe(2);
		expect(limiter.waitingCount).toBe(3);
		for (const gate of gates) gate.resolve();
		await Promise.all(jobs);
		expect(peak).toBe(2);
		expect(limiter.activeCount).toBe(0);
		expect(limiter.waitingCount).toBe(0);
	});

	it("starts waiting tasks in the order they were added", async () => {
		const limiter = new TaskLimiter(1);
		const order: number[] = [];
		const jobs = [1, 2, 3].map((n) =>
			limiter.run(async () => {
				order.push(n);
				await flushMicrotasks();
				return n;
			}),
		);
		expect(await Promise.all(jobs)).toEqual([1, 2, 3]);
		expect(order).toEqual([1, 2, 3]);
	});

	it("frees the slot when a task fails", async () => {
		const limiter = new TaskLimiter(1);
		const failing = limiter.run(async () => {
			throw new Error("boom");
		});
		const next = limiter.run(async () => "ok");
		await expect(failing).rejects.toThrow("boom");
		await expect(next).resolves.toBe("ok");
		expect(limiter.activeCount).toBe(0);
	});

	it("frees the slot when a task throws synchronously", async () => {
		const limiter = new TaskLimiter(1);
		const failing = limiter.run(() => {
			throw new Error("sync");
		});
		const next = limiter.run(async () => 7);
		await expect(failing).rejects.toThrow("sync");
		await expect(next).resolves.toBe(7);
	});
});

describe("isVideoBadgeExtension (1.0.90, #G)", () => {
	it("marks every video type, avi included, ignoring case", () => {
		for (const ext of ["mp4", "MOV", "mkv", "webm", "m4v", "avi", "ogv", "3gp"]) {
			expect(isVideoBadgeExtension(ext)).toBe(true);
		}
	});

	it("does not mark pictures, pdf or notes", () => {
		for (const ext of ["png", "jpg", "pdf", "md", ""]) {
			expect(isVideoBadgeExtension(ext)).toBe(false);
		}
	});

	it("leaves the thumbnail kinds unchanged (avi still gets no frame)", () => {
		expect(mediaThumbKind("avi")).toBeNull();
	});
});

describe("grid picture kinds (#56)", () => {
	it("gives images and videos a grid picture, and nothing else", () => {
		expect(gridThumbKind("png")).toBe("image");
		expect(gridThumbKind("JPG")).toBe("image");
		expect(gridThumbKind("mp4")).toBe("video");
		expect(gridThumbKind("pdf")).toBeNull();
		expect(gridThumbKind("md")).toBeNull();
	});

	it("allows an image up to its own cap, larger than a PDF", () => {
		expect(canMakeMediaThumb("image", IMAGE_THUMB_MAX_BYTES)).toBe(true);
		expect(canMakeMediaThumb("image", IMAGE_THUMB_MAX_BYTES + 1)).toBe(false);
		expect(IMAGE_THUMB_MAX_BYTES).toBeGreaterThan(PDF_THUMB_MAX_BYTES);
	});
});
