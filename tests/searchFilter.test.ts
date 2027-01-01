import { describe, expect, it } from "vitest";
import {
	matchesSearch,
	normalizeText,
	parseSearch,
	searchUsesTags,
} from "../src/searchFilter";

const hit = (query: string, name: string, tags: string[] = []) =>
	matchesSearch(parseSearch(query), name, tags);

describe("parseSearch", () => {
	it("returns no groups for an empty or operator-only query", () => {
		expect(parseSearch("")).toEqual([]);
		expect(parseSearch("   ")).toEqual([]);
		expect(parseSearch("|")).toEqual([]);
		expect(parseSearch('""')).toEqual([]);
	});

	it("puts space-separated words in one AND group", () => {
		const s = parseSearch("plan notes");
		expect(s).toHaveLength(1);
		expect(s[0].map((t) => t.kind === "text" && t.value)).toEqual(["plan", "notes"]);
	});

	it("splits OR groups on | and on the word OR", () => {
		expect(parseSearch("a|b")).toHaveLength(2);
		expect(parseSearch("a | b")).toHaveLength(2);
		expect(parseSearch("a OR b")).toHaveLength(2);
		expect(parseSearch("x y | z")).toHaveLength(2);
	});

	it("reads a lowercase or as a plain word, not OR", () => {
		const s = parseSearch("cats or dogs");
		expect(s).toHaveLength(1);
		expect(s[0]).toHaveLength(3);
	});

	it("marks -word and NOT word as negated exact terms", () => {
		for (const q of ["-draft", "NOT draft"]) {
			const [[term]] = parseSearch(q);
			expect(term).toMatchObject({ kind: "text", value: "draft", negated: true, exact: true });
		}
		expect(parseSearch("-")).toEqual([]);
	});

	it("reads quoted phrases as exact terms, and -\"phrase\" as negated", () => {
		const [[a]] = parseSearch('"project plan"');
		expect(a).toMatchObject({ value: "project plan", negated: false, exact: true });
		const [[b]] = parseSearch('- "old draft"');
		expect(b).toMatchObject({ value: "old draft", negated: true });
	});

	it("keeps an unclosed quote running to the end", () => {
		const [[t]] = parseSearch('"plan draft');
		expect(t).toMatchObject({ value: "plan draft", exact: true });
	});

	it("reads tag: terms, with or without the hash, and negated tags", () => {
		const [[a, b, c]] = parseSearch("tag:#Work tag:home -tag:#old");
		expect(a).toMatchObject({ kind: "tag", value: "work", negated: false });
		expect(b).toMatchObject({ kind: "tag", value: "home", negated: false });
		expect(c).toMatchObject({ kind: "tag", value: "old", negated: true });
	});

	it("does not treat a quoted tag: as a tag", () => {
		const [[t]] = parseSearch('"tag:#work"');
		expect(t.kind).toBe("text");
	});

	it("reports whether a query needs tags", () => {
		expect(searchUsesTags(parseSearch("plan"))).toBe(false);
		expect(searchUsesTags(parseSearch("plan tag:#x"))).toBe(true);
	});
});

describe("normalizeText", () => {
	it("folds Arabic spelling variants and removes harakat and tatweel", () => {
		expect(normalizeText("أحمد")).toBe(normalizeText("احمد"));
		expect(normalizeText("إسلام آمال ٱلله")).toBe("اسلام امال الله");
		expect(normalizeText("مستشفى")).toBe(normalizeText("مستشفي"));
		expect(normalizeText("مدرسة")).toBe(normalizeText("مدرسه"));
		expect(normalizeText("مُحَمَّد")).toBe("محمد");
		expect(normalizeText("كــتاب")).toBe("كتاب");
	});

	it("turns Arabic-Indic and Persian digits into ASCII and lowercases Latin", () => {
		expect(normalizeText("٢٠٢٧")).toBe("2027");
		expect(normalizeText("۱۲")).toBe("12");
		expect(normalizeText("Café PLAN")).toBe("cafe plan");
	});
});

describe("matchesSearch", () => {
	it("passes everything when there is no filter", () => {
		expect(hit("", "anything")).toBe(true);
		expect(hit("-", "anything")).toBe(true);
	});

	it("needs every word in an AND group", () => {
		expect(hit("plan notes", "plan for notes")).toBe(true);
		expect(hit("plan notes", "plan only")).toBe(false);
	});

	it("matches case-insensitively", () => {
		expect(hit("PLAN", "my plan.md")).toBe(true);
	});

	it("matches Arabic names across spelling variants", () => {
		expect(hit("احمد", "أحمد المشروع")).toBe(true);
		expect(hit("مدرسه", "المدرسة")).toBe(true);
		expect(hit("٢٠٢٧", "notes 2027")).toBe(true);
	});

	it("matches fuzzily for words of 3+ letters, in order only", () => {
		expect(hit("pln", "plan")).toBe(true);
		expect(hit("ntp", "plan")).toBe(false);
		expect(hit("pl", "plan")).toBe(true);
		expect(hit("zq", "plan")).toBe(false);
	});

	it("does not fuzzy-match phrases or negated words", () => {
		expect(hit('"pln nts"', "plan notes")).toBe(false);
		expect(hit("-dft", "draft")).toBe(true);
		expect(hit("-dr", "draft")).toBe(false);
		expect(hit("-draft", "my draft")).toBe(false);
	});

	it("applies negation to the words that follow it", () => {
		expect(hit("plan -draft", "plan final")).toBe(true);
		expect(hit("plan -draft", "plan draft")).toBe(false);
		expect(hit("plan NOT draft", "plan draft")).toBe(false);
	});

	it("uses OR between groups and AND inside them", () => {
		expect(hit("cat|dog", "dog photo")).toBe(true);
		expect(hit("cat|dog", "bird")).toBe(false);
		expect(hit("cat dog | bird", "bird")).toBe(true);
		expect(hit("cat dog | bird", "cat")).toBe(false);
		expect(hit("cat OR dog", "cat")).toBe(true);
	});

	it("matches tags exactly or under a parent tag", () => {
		expect(hit("tag:#work", "a", ["#work"])).toBe(true);
		expect(hit("tag:#work", "a", ["#work/2027"])).toBe(true);
		expect(hit("tag:#work", "a", ["#workshop"])).toBe(false);
		expect(hit("tag:#work", "a", [])).toBe(false);
		expect(hit("tag:#work", "a", ["#Work"])).toBe(true);
	});

	it("combines tags with words and negated tags", () => {
		expect(hit("plan tag:#work", "plan", ["#work"])).toBe(true);
		expect(hit("plan tag:#work", "plan", ["#home"])).toBe(false);
		expect(hit("-tag:#old", "a", ["#old"])).toBe(false);
		expect(hit("-tag:#old", "a", ["#new"])).toBe(true);
	});
});
