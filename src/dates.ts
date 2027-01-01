// Calendar-day arithmetic for row times and the Recents groups. No Obsidian
// imports, so it is unit-testable (tests/dates.test.ts).

/** Local midnight `daysBack` days before `d`. Safe across DST changes. */
export function startOfDay(d: Date, daysBack = 0): Date {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate() - daysBack);
}

/** How many calendar days `d` is before `now`: 0 today, 1 yesterday. */
export function calendarDaysAgo(d: Date, now: Date): number {
	// Rounded, because a DST day is 23 or 25 hours long.
	const ms = startOfDay(now).getTime() - startOfDay(d).getTime();
	return Math.round(ms / 86400000);
}
