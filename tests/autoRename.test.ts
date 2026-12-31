import { describe, expect, it } from "vitest";
import {
	autoRenameTarget,
	fileNameFromHeading,
	firstHeadingText,
	isDefaultNoteName,
	uniqueBaseName,
} from "../src/autoRename";

const noClash = () => false;

describe("default note name (#24)", () => {
	it("matches Untitled and Untitled N", () => {
		expect(isDefaultNoteName("Untitled")).toBe(true);
		expect(isDefaultNoteName("Untitled 1")).toBe(true);
		expect(isDefaultNoteName("Untitled 12")).toBe(true);
	});
	it("does not match named notes", () => {
		expect(isDefaultNoteName("Untitled notes")).toBe(false);
		expect(isDefaultNoteName("My Untitled")).toBe(false);
		expect(isDefaultNoteName("untitled")).toBe(false);
		expect(isDefaultNoteName("Untitled 1a")).toBe(false);
	});
});

describe("first heading (#24)", () => {
	it("reads the text of the first heading", () => {
		expect(firstHeadingText("# Meeting\nbody\n# Later")).toBe("Meeting");
	});
	it("returns empty text for a bare hash (the #7 empty H1)", () => {
		expect(firstHeadingText("---\ncreated: 2026-12-31 10:00:00\n---\n\n# \n")).toBe("");
		expect(firstHeadingText("#\n")).toBe("");
	});
	it("returns null when there is no heading", () => {
		expect(firstHeadingText("just text\n#tag here")).toBeNull();
		expect(firstHeadingText("")).toBeNull();
	});
	it("skips the YAML block", () => {
		expect(firstHeadingText("---\ntitle: x\n# not a heading\n---\nbody")).toBeNull();
	});
	it("skips headings inside code fences", () => {
		expect(firstHeadingText("```\n# code\n```\n## Real")).toBe("Real");
	});
	it("accepts levels 1 to 6 but not 7 hashes or hashtags", () => {
		expect(firstHeadingText("### Deep")).toBe("Deep");
		expect(firstHeadingText("####### Seven")).toBeNull();
		expect(firstHeadingText("#hashtag")).toBeNull();
	});
	it("handles CRLF line endings", () => {
		expect(firstHeadingText("# Title\r\nbody")).toBe("Title");
	});
});

describe("file name from heading (#24)", () => {
	it("keeps spaces, Arabic and normal punctuation", () => {
		expect(fileNameFromHeading("ملاحظة الاجتماع - 2026")).toBe("ملاحظة الاجتماع - 2026");
	});
	it("removes characters illegal in file names", () => {
		expect(fileNameFromHeading('a/b\\c:d*e?f"g<h>i|j#k^l[m]n')).toBe("abcdefghijklmn");
	});
	it("collapses spaces and trims", () => {
		expect(fileNameFromHeading("  Big   idea  ")).toBe("Big idea");
	});
	it("removes leading and trailing dots", () => {
		expect(fileNameFromHeading("...hidden.")).toBe("hidden");
	});
	it("returns empty when nothing usable is left", () => {
		expect(fileNameFromHeading("***")).toBe("");
		expect(fileNameFromHeading("   ")).toBe("");
		expect(fileNameFromHeading("...")).toBe("");
	});
	it("caps the length without splitting emoji", () => {
		const long = "😀".repeat(150);
		const out = fileNameFromHeading(long);
		expect(Array.from(out)).toHaveLength(100);
		expect(out).toBe("😀".repeat(100));
	});
});

describe("unique base name (#24)", () => {
	it("keeps the name when free", () => {
		expect(uniqueBaseName("Plan", noClash)).toBe("Plan");
	});
	it("adds ' 2', ' 3' when taken", () => {
		const taken = new Set(["Plan", "Plan 2"]);
		expect(uniqueBaseName("Plan", (n) => taken.has(n))).toBe("Plan 3");
	});
	it("returns null when every suffix is taken", () => {
		expect(uniqueBaseName("Plan", () => true)).toBeNull();
	});
});

describe("auto rename target (#24)", () => {
	const note = (heading: string) => `---\ncreated: 2026-12-31 10:00:00\n---\n\n# ${heading}\n`;

	it("renames an Untitled note from its first heading", () => {
		expect(autoRenameTarget("Untitled 1", note("Shopping list"), noClash)).toBe("Shopping list");
	});
	it("renames a plain Untitled note too", () => {
		expect(autoRenameTarget("Untitled", "# Ideas\n", noClash)).toBe("Ideas");
	});
	it("never renames a note that already has a name", () => {
		expect(autoRenameTarget("Project", note("Shopping list"), noClash)).toBeNull();
		expect(autoRenameTarget("Untitled notes", note("Shopping list"), noClash)).toBeNull();
	});
	it("does nothing while the heading is empty", () => {
		expect(autoRenameTarget("Untitled 1", note(""), noClash)).toBeNull();
	});
	it("does nothing when there is no heading", () => {
		expect(autoRenameTarget("Untitled 1", "just words", noClash)).toBeNull();
	});
	it("does not rename to another default name", () => {
		expect(autoRenameTarget("Untitled", "# Untitled 3\n", noClash)).toBeNull();
		expect(autoRenameTarget("Untitled", "# Untitled\n", noClash)).toBeNull();
	});
	it("adds a number when the name exists", () => {
		const taken = new Set(["Shopping list"]);
		expect(autoRenameTarget("Untitled 1", note("Shopping list"), (n) => taken.has(n))).toBe(
			"Shopping list 2"
		);
	});
	it("only uses the first heading", () => {
		expect(autoRenameTarget("Untitled 1", "# \n\n# Later title\n", noClash)).toBeNull();
	});
	it("strips illegal characters from the target", () => {
		expect(autoRenameTarget("Untitled 1", "# Q1: budget/plan?\n", noClash)).toBe("Q1 budgetplan");
	});
});
