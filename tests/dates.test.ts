import { describe, expect, it } from "vitest";
import { calendarDaysAgo, startOfDay } from "../src/dates";

describe("calendar days", () => {
	const now = new Date(2027, 0, 1, 9, 0);

	it("11pm last night is yesterday, not today", () => {
		expect(calendarDaysAgo(new Date(2026, 11, 31, 23, 0), now)).toBe(1);
	});
	it("just after midnight is today", () => {
		expect(calendarDaysAgo(new Date(2027, 0, 1, 0, 1), now)).toBe(0);
	});
	it("startOfDay crosses months and years", () => {
		expect(startOfDay(now, 1)).toEqual(new Date(2026, 11, 31));
	});
});
