/**
 * In-list search filter (#8). Filters the rows of the folder on screen.
 * No Obsidian imports, so the parser and matcher are unit-tested alone
 * (tests/searchFilter.test.ts).
 *
 * Syntax, separated by spaces:
 *   word          must appear in the name. Words of 3+ letters also match
 *                 fuzzily: the letters only need to appear in order.
 *   "two words"   exact phrase, no fuzzy matching.
 *   -word, NOT w  must not appear in the name (exact, no fuzzy).
 *   a | b, a OR b either side may match. OR is looser than space, so
 *                 "x y | z" means (x AND y) OR z.
 *   tag:#work     the file has the tag #work or a nested one (#work/...).
 *   -tag:#work    the file does not have that tag.
 */

export type SearchTerm =
	| { kind: "text"; value: string; negated: boolean; exact: boolean }
	| { kind: "tag"; value: string; negated: boolean };

/** OR of AND-groups. An empty list means there is no filter. */
export type ParsedSearch = SearchTerm[][];

/**
 * Makes text comparable: lowercase Latin, no accents or Arabic harakat,
 * tatweel removed, alef/ya/ta-marbuta variants folded, Arabic-Indic and
 * Persian digits turned into ASCII digits.
 */
export function normalizeText(text: string): string {
	return text
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.replace(/ـ/g, "")
		.replace(/[آأإٱ]/g, "ا")
		.replace(/ى/g, "ي")
		.replace(/ة/g, "ه")
		.replace(/ؤ/g, "و")
		.replace(/ئ/g, "ي")
		.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
		.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
		.toLowerCase();
}

type Token = { word: string; quoted: boolean } | { or: true };

function tokenize(query: string): Token[] {
	const tokens: Token[] = [];
	// "quoted text (an unclosed quote runs to the end), pipes, or plain words
	const re = /"([^"]*)"?|(\|+)|([^\s|"]+)/gu;
	let m: RegExpExecArray | null;
	while ((m = re.exec(query)) !== null) {
		if (m[1] !== undefined) tokens.push({ word: m[1], quoted: true });
		else if (m[2] !== undefined) tokens.push({ or: true });
		else if (m[3] !== undefined) tokens.push({ word: m[3], quoted: false });
	}
	return tokens;
}

export function parseSearch(query: string): ParsedSearch {
	const groups: SearchTerm[][] = [[]];
	let negateNext = false;
	for (const token of tokenize(query)) {
		if ("or" in token) {
			groups.push([]);
			negateNext = false;
			continue;
		}
		const { quoted } = token;
		let word = token.word;
		if (!quoted && word === "OR") {
			groups.push([]);
			negateNext = false;
			continue;
		}
		if (!quoted && (word === "NOT" || word === "-")) {
			negateNext = true;
			continue;
		}
		let negated = negateNext;
		negateNext = false;
		if (!quoted && word.length > 1 && word.startsWith("-")) {
			negated = true;
			word = word.slice(1);
		}
		const tag = quoted ? null : /^tag:#?(.+)$/iu.exec(word);
		if (tag) {
			const value = normalizeText(tag[1].replace(/^#/, ""));
			if (value) groups[groups.length - 1].push({ kind: "tag", value, negated });
			continue;
		}
		const value = normalizeText(word).trim();
		if (!value) continue;
		groups[groups.length - 1].push({
			kind: "text",
			value,
			negated,
			exact: quoted || negated,
		});
	}
	return groups.filter((g) => g.length > 0);
}

/** True when the parsed query has a tag term, so the caller must read tags. */
export function searchUsesTags(search: ParsedSearch): boolean {
	return search.some((group) => group.some((term) => term.kind === "tag"));
}

function isSubsequence(needle: string, haystack: string): boolean {
	let i = 0;
	for (const ch of haystack) {
		if (ch === needle[i]) i++;
		if (i === needle.length) return true;
	}
	return i === needle.length;
}

function textHit(term: Extract<SearchTerm, { kind: "text" }>, name: string): boolean {
	if (name.includes(term.value)) return true;
	if (term.exact) return false;
	return [...term.value].length >= 3 && isSubsequence(term.value, name);
}

function tagHit(value: string, tags: readonly string[]): boolean {
	return tags.some((tag) => tag === value || tag.startsWith(`${value}/`));
}

/**
 * True when the name (and tags, for files) pass the filter. An empty filter
 * passes everything. Tags are given without normalizing; this function does it.
 */
export function matchesSearch(
	search: ParsedSearch,
	name: string,
	tags: readonly string[] = []
): boolean {
	if (search.length === 0) return true;
	const normName = normalizeText(name);
	const normTags = tags.map((t) => normalizeText(t.replace(/^#/, "")));
	return search.some((group) =>
		group.every((term) => {
			const hit =
				term.kind === "tag"
					? tagHit(term.value, normTags)
					: textHit(term, normName);
			return term.negated ? !hit : hit;
		})
	);
}
