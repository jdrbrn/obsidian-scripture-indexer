import { describe, expect, it } from "vitest";
import { escapeRegExp, scrapeReferences, type ScrapedReference } from "../src/scraper";

const ref = (book: string, chapter: number, verse: number): ScrapedReference => ({ book, chapter, verse });

describe("escapeRegExp", () => {
	it("escapes regex metacharacters and leaves safe characters alone", () => {
		expect(escapeRegExp(".")).toBe("\\.");
		expect(escapeRegExp("]")).toBe("\\]");
		expect(escapeRegExp("^")).toBe("\\^");
		expect(escapeRegExp("-")).toBe("\\-");
		expect(escapeRegExp("\\")).toBe("\\\\");
		expect(escapeRegExp("[")).toBe("\\[");
		expect(escapeRegExp("*")).toBe("\\*");
		expect(escapeRegExp(":")).toBe(":");
		expect(escapeRegExp("#")).toBe("#");
	});
});

describe("delimiter handling", () => {
	it("escapes delimiters that would otherwise break the character class", () => {
		// An unescaped "]" or "^" would produce an invalid or negated character class
		expect(scrapeReferences("Gen 3]16", "]")).toEqual([ref("Genesis", 3, 16)]);
		expect(scrapeReferences("Gen 3^16", "^")).toEqual([ref("Genesis", 3, 16)]);
	});
});

describe("scrapeReferences", () => {
	it("finds a basic book chapter:verse reference", () => {
		expect(scrapeReferences("Gen 3:16", ":")).toEqual([ref("Genesis", 3, 16)]);
	});

	it("finds references by full book name", () => {
		expect(scrapeReferences("Genesis 3:16", ":")).toEqual([ref("Genesis", 3, 16)]);
	});

	it("is case insensitive", () => {
		expect(scrapeReferences("gen 3:16\nGEN 4:2", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("Genesis", 4, 2),
		]);
	});

	it("handles the README example with ranges, lists, and chapter continuations", () => {
		expect(scrapeReferences("Gen 1:1,2,3-5; 2:1; Ex 1:1", ":")).toEqual([
			ref("Genesis", 1, 1),
			ref("Genesis", 1, 2),
			ref("Genesis", 1, 3),
			ref("Genesis", 1, 4),
			ref("Genesis", 1, 5),
			ref("Genesis", 2, 1),
			ref("Exodus", 1, 1),
		]);
	});

	it("finds chapter-only references", () => {
		expect(scrapeReferences("Gen 3", ":")).toEqual([ref("Genesis", 3, 0)]);
	});

	it("expands verse intervals", () => {
		expect(scrapeReferences("Gen 3:16-20", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("Genesis", 3, 17),
			ref("Genesis", 3, 18),
			ref("Genesis", 3, 19),
			ref("Genesis", 3, 20),
		]);
	});

	it("strips a/b verse suffixes with parseInt", () => {
		expect(scrapeReferences("Gen 3:25a", ":")).toEqual([ref("Genesis", 3, 25)]);
		expect(scrapeReferences("Gen 3:25a-30b", ":")).toEqual([
			ref("Genesis", 3, 25),
			ref("Genesis", 3, 26),
			ref("Genesis", 3, 27),
			ref("Genesis", 3, 28),
			ref("Genesis", 3, 29),
			ref("Genesis", 3, 30),
		]);
	});

	it("expands a glued range whose bounds carry a/b suffixes", () => {
		// Suffix on the lower bound: "2b-4" strips to 2 and expands 2-4
		expect(scrapeReferences("Ps 1:2b-4", ":")).toEqual([
			ref("Psalms", 1, 2),
			ref("Psalms", 1, 3),
			ref("Psalms", 1, 4),
		]);
		// Suffix on the upper bound: "3-6a" strips to 6 and expands 3-6
		expect(scrapeReferences("1Ki 2:3-6a", ":")).toEqual([
			ref("1 Kings", 2, 3),
			ref("1 Kings", 2, 4),
			ref("1 Kings", 2, 5),
			ref("1 Kings", 2, 6),
		]);
	});

	it("treats Jude verses as chapters", () => {
		expect(scrapeReferences("Jude 16", ":")).toEqual([ref("Jude", 16, 0)]);
		// Jude written as chapter:verse still parses as chapter 1 verse 16 (historic behavior)
		expect(scrapeReferences("Jude 1:16", ":")).toEqual([ref("Jude", 1, 16)]);
	});

	it("expands chapter intervals after a semicolon continuation", () => {
		expect(scrapeReferences("Gen 3:16; 4-6", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("Genesis", 4, 0),
			ref("Genesis", 5, 0),
			ref("Genesis", 6, 0),
		]);
	});

	it("handles a rogue trailing hyphen in a continuation", () => {
		expect(scrapeReferences("Gen 3:16; 4-", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("Genesis", 4, 0),
		]);
	});

	it("does not match a key inside a word (lookbehind word rule)", () => {
		// "Re" (Revelation) must not match inside "Before 3:16"
		expect(scrapeReferences("Before 3:16", ":")).toEqual([]);
		// "Gen" must not match inside "xGen 3:16"
		expect(scrapeReferences("xGen 3:16", ":")).toEqual([]);
	});

	it("does not match a bare key inside a numbered book name", () => {
		// "John" must not match inside "1 John 3:16" - only the "1 John" key may match
		expect(scrapeReferences("1 John 3:16", ":")).toEqual([ref("1 John", 3, 16)]);
	});

	it("does not match a key preceded by any digit+space (original rule)", () => {
		// The start guard rejects ANY digit+space prefix, exactly like the
		// original implementation: "2 Gen" reads as a verse tail, but the rule
		// cannot tell that apart from a book number
		expect(scrapeReferences("2 Gen 3:4", ":")).toEqual([]);
	});

	it("matches both the numbered and unnumbered form when they are separate references", () => {
		// "John" is inserted into the name table before "1 John", so it is scraped first
		expect(scrapeReferences("1 John 3:16 and John 3:16", ":")).toEqual([
			ref("John", 3, 16),
			ref("1 John", 3, 16),
		]);
	});

	it("supports the # delimiter", () => {
		expect(scrapeReferences("Gen 3#16", "#")).toEqual([ref("Genesis", 3, 16)]);
		expect(scrapeReferences("Gen 3#16-20", "#")).toEqual([
			ref("Genesis", 3, 16),
			ref("Genesis", 3, 17),
			ref("Genesis", 3, 18),
			ref("Genesis", 3, 19),
			ref("Genesis", 3, 20),
		]);
	});

	it("supports the . delimiter", () => {
		expect(scrapeReferences("Gen 3.16", ".")).toEqual([ref("Genesis", 3, 16)]);
	});

	it("matches dotted book keys literally", () => {
		expect(scrapeReferences("Gen. 3:16", ":")).toEqual([ref("Genesis", 3, 16)]);
		expect(scrapeReferences("Rev. 3:16", ":")).toEqual([ref("Revelation", 3, 16)]);
		expect(scrapeReferences("1 Sam. 3:16", ":")).toEqual([ref("1 Samuel", 3, 16)]);
	});

	it("finds glued (spaceless) numbered-book forms", () => {
		// The book number may be glued to the name ("1Samuel", "2Sam", "1John");
		// every numbered book resolves its glued forms, and the exact-array
		// expectation also proves no bare key leaks a second ref out of them
		const gluedForms: Array<[string, string]> = [
			["1Sam", "1 Samuel"], ["1Samuel", "1 Samuel"],
			["2Sam", "2 Samuel"], ["2Samuel", "2 Samuel"],
			["1Kings", "1 Kings"], ["2Kings", "2 Kings"],
			["1Chron", "1 Chronicles"], ["1Chronicles", "1 Chronicles"],
			["2Chron", "2 Chronicles"], ["2Chronicles", "2 Chronicles"],
			["1Cor", "1 Corinthians"], ["1Corinthians", "1 Corinthians"],
			["2Cor", "2 Corinthians"], ["2Corinthians", "2 Corinthians"],
			["1Thess", "1 Thessalonians"], ["1Thessalonians", "1 Thessalonians"],
			["2Thess", "2 Thessalonians"], ["2Thessalonians", "2 Thessalonians"],
			["1Tim", "1 Timothy"], ["1Timothy", "1 Timothy"],
			["2Tim", "2 Timothy"], ["2Timothy", "2 Timothy"],
			["1Pet", "1 Peter"], ["1Peter", "1 Peter"],
			["2Pet", "2 Peter"], ["2Peter", "2 Peter"],
			["1John", "1 John"], ["2John", "2 John"], ["3John", "3 John"],
		];
		for (const [key, book] of gluedForms) {
			expect(scrapeReferences(`${key} 3:16`, ":"), key).toEqual([ref(book, 3, 16)]);
		}
	});

	it("does not match dotted book keys as wildcards", () => {
		// Historically the dot in keys like "Gen." was a regex wildcard, so
		// "GenX 3:16" matched via the "Gen." key. Keys are escaped now.
		expect(scrapeReferences("GenX 3:16", ":")).toEqual([]);
		expect(scrapeReferences("Gen, 3:16", ":")).toEqual([]);
	});

	it("finds consecutive references separated by semicolon and space", () => {
		expect(scrapeReferences("Gen 1:1; Gen 2:2", ":")).toEqual([
			ref("Genesis", 1, 1),
			ref("Genesis", 2, 2),
		]);
	});

	it("supports a semicolon without the trailing space", () => {
		// The space after the separating semicolon is optional: "Gen 3:16;2:5"
		// is the same grammar as "Gen 3:16; 2:5"
		expect(scrapeReferences("Gen 3:16;2:5", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("Genesis", 2, 5),
		]);
		// A chapter-only continuation works without the space too
		expect(scrapeReferences("Gen 3:16;2", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("Genesis", 2, 0),
		]);
		// Multiple continuations, none with a space
		expect(scrapeReferences("Gen 1:1;2:2;3:3", ":")).toEqual([
			ref("Genesis", 1, 1),
			ref("Genesis", 2, 2),
			ref("Genesis", 3, 3),
		]);
		// A following book reference needs no space after the semicolon either
		expect(scrapeReferences("Gen 3:16;Ex 1:1", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("Exodus", 1, 1),
		]);
	});

	it("supports a space after a comma in a verse list", () => {
		// "Gen 3:16, 20" is the same grammar as "Gen 3:16,20" (README: the
		// space after a comma is optional)
		expect(scrapeReferences("Gen 3:16, 20", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("Genesis", 3, 20),
		]);
	});

	it("drops a NaN verse absorbed from a trailing comma-space", () => {
		// The first match absorbs the trailing ", " and the leftover becomes a
		// garbage verse lookup; parseInt turns it into NaN, which the cap check
		// rejects at parse time (the addRef NaN guard remains a backstop), so the
		// garbage never reaches the index
		expect(scrapeReferences("Gen 1:1, Gen 2:2", ":")).toEqual([
			ref("Genesis", 1, 1),
			ref("Genesis", 2, 2),
		]);
	});

	it("drops an empty chapter absorbed into a NaN chapter lookup", () => {
		// The "; :3" continuation has no chapter before the delimiter, so
		// parseInt("") yields NaN, which the cap check rejects at parse time
		// (the addRef NaN guard remains a backstop) - it never reaches the
		// index map
		expect(scrapeReferences("Gen 1:2; :3", ":")).toEqual([
			ref("Genesis", 1, 2),
		]);
	});

	it("finds references on separate lines", () => {
		expect(scrapeReferences("Gen 3:16\nJohn 3:16", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("John", 3, 16),
		]);
	});

	it("finds references to multiple books in one note", () => {
		expect(scrapeReferences("Gen 3:16\nJohn 3:16\nRev 3:16", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("John", 3, 16),
			ref("Revelation", 3, 16),
		]);
	});

	it("does not find a reference preceded by a verse-number tail (original rule)", () => {
		// The "6 " before "John" is a digit+space prefix, so the start guard
		// rejects it - identical to the original implementation. Space-
		// separated references are not part of the supported grammar; refs are
		// separated by "; " or a line break
		expect(scrapeReferences("Gen 3:16 John 3:16", ":")).toEqual([ref("Genesis", 3, 16)]);
	});

	it("ignores text with a trailing space absorbed into the match", () => {
		expect(scrapeReferences("Rev 3:16 ", ":")).toEqual([ref("Revelation", 3, 16)]);
	});

	it("returns nothing for empty or reference-free text", () => {
		expect(scrapeReferences("", ":")).toEqual([]);
		expect(scrapeReferences("Just some notes about Genesis but no refs here", ":")).toEqual([]);
	});

	// Pinned historic behaviors of the reference pattern:
	it("does not match a second reference glued directly to the first", () => {
		// "Gen 2:2" is preceded by the word character "1" of the first match
		expect(scrapeReferences("Gen 1:1Gen 2:2", ":")).toEqual([ref("Genesis", 1, 1)]);
	});

	it("drops an a/b suffix that directly follows a chapter-only number", () => {
		// The pattern only absorbs a/b letters inside verse groups, so "Gen 25a" matches "Gen 25"
		expect(scrapeReferences("Gen 25a", ":")).toEqual([ref("Genesis", 25, 0)]);
	});
});

describe("chapter and verse caps", () => {
	// The canon maxima: Psalms has 150 chapters and the longest chapter,
	// Psalm 119, has 176 verses. Numbers beyond the caps are garbage and
	// dropped; an interval whose upper bound is over the cap keeps its lower
	// bound when that bound is valid

	it("indexes refs at the cap boundary", () => {
		expect(scrapeReferences("Ps 150", ":")).toEqual([ref("Psalms", 150, 0)]);
		expect(scrapeReferences("Ps 119:176", ":")).toEqual([ref("Psalms", 119, 176)]);
	});

	it("drops single refs beyond the cap", () => {
		expect(scrapeReferences("Ps 151", ":")).toEqual([]);
		expect(scrapeReferences("Ps 119:177", ":")).toEqual([]);
		expect(scrapeReferences("Gen 151:1", ":")).toEqual([]);
		expect(scrapeReferences("Gen 1:177", ":")).toEqual([]);
	});

	it("drops a huge digit run instead of expanding it", () => {
		// The expansion loops must never run for garbage numbers: a huge upper
		// bound keeps its valid lower bound, and huge single numbers are dropped
		expect(scrapeReferences("Gen 1:1-999999999", ":")).toEqual([ref("Genesis", 1, 1)]);
		expect(scrapeReferences("Gen 1:99999999999999", ":")).toEqual([]);
		expect(scrapeReferences("Gen 999999999999:1", ":")).toEqual([]);
		expect(scrapeReferences("Gen 999999999999:1-5", ":")).toEqual([]);
	});

	it("keeps the first verse of a range whose upper bound is over the cap", () => {
		expect(scrapeReferences("Gen 1:1-300", ":")).toEqual([ref("Genesis", 1, 1)]);
		expect(scrapeReferences("Gen 1:170-177", ":")).toEqual([ref("Genesis", 1, 170)]);
	});

	it("drops a verse range whose lower bound is over the cap", () => {
		expect(scrapeReferences("Gen 1:300-400", ":")).toEqual([]);
		expect(scrapeReferences("Gen 1:177-300", ":")).toEqual([]);
	});

	it("drops verse refs in a chapter over the cap", () => {
		expect(scrapeReferences("Gen 151:1-5", ":")).toEqual([]);
		expect(scrapeReferences("Gen 151:1", ":")).toEqual([]);
	});

	it("expands a chapter interval within the cap", () => {
		// Chapter intervals expand after a semicolon continuation; standalone
		// chapter ranges ("Gen 148-150") expand too (pinned in "chapter-only
		// ranges, lists, and continuations" below)
		expect(scrapeReferences("Gen 3:16; 148-150", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("Genesis", 148, 0),
			ref("Genesis", 149, 0),
			ref("Genesis", 150, 0),
		]);
	});

	it("keeps the first chapter of an interval whose upper bound is over the cap", () => {
		expect(scrapeReferences("Gen 3:16; 148-151", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("Genesis", 148, 0),
		]);
		expect(scrapeReferences("Gen 3:16; 1-200", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("Genesis", 1, 0),
		]);
	});

	it("drops a chapter interval whose lower bound is over the cap", () => {
		expect(scrapeReferences("Gen 3:16; 151-200", ":")).toEqual([
			ref("Genesis", 3, 16),
		]);
	});

	it("applies the chapter cap to Jude verse-as-chapter refs", () => {
		expect(scrapeReferences("Jude 150", ":")).toEqual([ref("Jude", 150, 0)]);
		expect(scrapeReferences("Jude 151", ":")).toEqual([]);
	});
});

describe("numbered-book tail truncation", () => {
	it("does not fabricate a chapter ref when the next reference is a numbered book", () => {
		// The tail of the first match swallows the "; 2 " that starts
		// "2 Samuel 4:2"; that digit belongs to the next book name, not to
		// Genesis as a chapter continuation
		expect(scrapeReferences("Gen 3:16; 2 Samuel 4:2", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("2 Samuel", 4, 2),
		]);
	});

	it("truncates for numbered books written dotted or glued", () => {
		expect(scrapeReferences("Gen 3:16; 1 John 3:16", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("1 John", 3, 16),
		]);
		expect(scrapeReferences("Gen 3:16; 1 Sam. 2:3", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("1 Samuel", 2, 3),
		]);
		expect(scrapeReferences("Gen 3:16; 1Th 3:16", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("1 Thessalonians", 3, 16),
		]);
		// Glued full-name forms truncate too (1John is a real key now)
		expect(scrapeReferences("Gen 3:16; 1John 3:16", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("1 John", 3, 16),
		]);
	});

	it("truncates when the swallowed book number follows a bare semicolon", () => {
		// Same as the "; " cases above, but without the space after the
		// semicolon: a spaced book name ("2 Samuel") and a glued one
		// ("2Samuel") both truncate their swallowed digit
		expect(scrapeReferences("Gen 3:16;2 Samuel 4:2", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("2 Samuel", 4, 2),
		]);
		expect(scrapeReferences("Gen 3:16;2Samuel 4:2", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("2 Samuel", 4, 2),
		]);
		expect(scrapeReferences("Gen 3:16;1John 3:16", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("1 John", 3, 16),
		]);
	});

	it("finds consecutive numbered-book references", () => {
		expect(scrapeReferences("2 Samuel 3:16; 2 Samuel 4:2", ":")).toEqual([
			ref("2 Samuel", 3, 16),
			ref("2 Samuel", 4, 2),
		]);
		expect(scrapeReferences("1 John 3:16; 2 John 1:2", ":")).toEqual([
			ref("1 John", 3, 16),
			ref("2 John", 1, 2),
		]);
	});

	it("keeps a real chapter continuation after a semicolon", () => {
		// "; 2" at the end of the text is a genuine chapter continuation, not a
		// swallowed book number - there is no book name after it to truncate on
		expect(scrapeReferences("Gen 3:16; 2", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("Genesis", 2, 0),
		]);
		expect(scrapeReferences("Gen 3:16; 2:5", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("Genesis", 2, 5),
		]);
	});

	it("is case-insensitive like the reference regexes", () => {
		expect(scrapeReferences("gen 3:16; 2 samuel 4:2", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("2 Samuel", 4, 2),
		]);
	});
});

describe("prose after a reference is not absorbed as a range", () => {
	it("does not treat a spaced prose dash as a verse range", () => {
		// " - 20" after the reference is prose: the dash is preceded by a
		// space, so the tail stops before it and only Gen 3:16 is indexed
		expect(scrapeReferences("Gen 3:16 - 20 kings reigned", ":")).toEqual([
			ref("Genesis", 3, 16),
		]);
	});

	it("does not treat a spaced prose dash as a chapter interval", () => {
		// The " 4" continuation is kept; " - 6" is prose and drops out
		expect(scrapeReferences("Gen 3:16; 4 - 6 kings reigned", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("Genesis", 4, 0),
		]);
	});

	it("does not absorb a dash that is glued but followed by a space", () => {
		// A range dash must be glued to a digit on both sides; "16- 20" is prose
		expect(scrapeReferences("Gen 3:16- 20 kings reigned", ":")).toEqual([
			ref("Genesis", 3, 16),
		]);
	});

	it("keeps a comma verse list intact when prose follows with a dash", () => {
		// " - 30" is prose, not a range starting from the list's last verse
		expect(scrapeReferences("Ps 88:1,2,3 - 30 verses of lament", ":")).toEqual([
			ref("Psalms", 88, 1),
			ref("Psalms", 88, 2),
			ref("Psalms", 88, 3),
		]);
	});

	it("never absorbs a non-ASCII dash (em or en dash)", () => {
		// Em/en dashes were never part of the tail class and stay prose
		expect(scrapeReferences("Gen 3:16 — 20 kings reigned", ":")).toEqual([
			ref("Genesis", 3, 16),
		]);
		expect(scrapeReferences("Gen 3:16 – 20 kings reigned", ":")).toEqual([
			ref("Genesis", 3, 16),
		]);
	});
});

describe("accepts any single alphabetic-character verse suffix", () => {
	it("indexes a standalone ref with any lowercase suffix letter", () => {
		expect(scrapeReferences("Gen 3:25c", ":")).toEqual([ref("Genesis", 3, 25)]);
	});

	it("indexes a standalone ref with any uppercase suffix letter", () => {
		expect(scrapeReferences("Gen 3:25C", ":")).toEqual([ref("Genesis", 3, 25)]);
	});

	it("expands a range whose lower bound carries a suffix letter", () => {
		// "25c" strips to 25 and the glued range 25-30 expands
		expect(scrapeReferences("Gen 3:25c-30", ":")).toEqual([
			ref("Genesis", 3, 25),
			ref("Genesis", 3, 26),
			ref("Genesis", 3, 27),
			ref("Genesis", 3, 28),
			ref("Genesis", 3, 29),
			ref("Genesis", 3, 30),
		]);
	});

	it("expands a range whose upper bound carries a suffix letter", () => {
		expect(scrapeReferences("Gen 3:25-30c", ":")).toEqual([
			ref("Genesis", 3, 25),
			ref("Genesis", 3, 26),
			ref("Genesis", 3, 27),
			ref("Genesis", 3, 28),
			ref("Genesis", 3, 29),
			ref("Genesis", 3, 30),
		]);
	});

	it("expands a range with an uppercase suffix at the lower bound", () => {
		expect(scrapeReferences("Ps 1:2B-4", ":")).toEqual([
			ref("Psalms", 1, 2),
			ref("Psalms", 1, 3),
			ref("Psalms", 1, 4),
		]);
	});

	it("keeps a verse list whose first item carries a suffix letter", () => {
		expect(scrapeReferences("Gen 3:25c,27", ":")).toEqual([
			ref("Genesis", 3, 25),
			ref("Genesis", 3, 27),
		]);
	});

	it("absorbs only one suffix letter", () => {
		// The second letter ends the match; the indexed result is unchanged
		expect(scrapeReferences("Gen 3:25ab", ":")).toEqual([ref("Genesis", 3, 25)]);
	});

	it("does not absorb a non-alphabetic character as a suffix", () => {
		// Only letters are suffix characters; "#" ends the match, so the
		// glued range that follows is not absorbed
		expect(scrapeReferences("Gen 3:25#-30", ":")).toEqual([ref("Genesis", 3, 25)]);
	});
});

describe("chapter-only ranges, lists, and continuations", () => {
	// A chapter-only ref (no verse delimiter) can carry a glued range, a comma
	// list, or a semicolon continuation, because the chapter number now has the
	// same absorption tail as a verse number. For chapter-less books (Jude,
	// 2 John, 3 John, Philemon) these numbers are verses, indexed as chapters -
	// "Jude 3-6" is essentially Jude 1:3-6, though never written that way.

	it("expands a glued chapter range", () => {
		expect(scrapeReferences("Gen 4-6", ":")).toEqual([
			ref("Genesis", 4, 0),
			ref("Genesis", 5, 0),
			ref("Genesis", 6, 0),
		]);
	});

	it("indexes a comma chapter list", () => {
		expect(scrapeReferences("Gen 3,4", ":")).toEqual([
			ref("Genesis", 3, 0),
			ref("Genesis", 4, 0),
		]);
		// A space after the comma is optional, as in verse lists
		expect(scrapeReferences("Gen 3, 4", ":")).toEqual([
			ref("Genesis", 3, 0),
			ref("Genesis", 4, 0),
		]);
	});

	it("indexes a mixed list of single chapters and a range", () => {
		expect(scrapeReferences("Gen 3,4-6", ":")).toEqual([
			ref("Genesis", 3, 0),
			ref("Genesis", 4, 0),
			ref("Genesis", 5, 0),
			ref("Genesis", 6, 0),
		]);
	});

	it("expands a chapter-only semicolon continuation", () => {
		expect(scrapeReferences("Gen 3; 4", ":")).toEqual([
			ref("Genesis", 3, 0),
			ref("Genesis", 4, 0),
		]);
	});

	it("expands a continuation that is itself a range", () => {
		expect(scrapeReferences("Gen 3; 4-6", ":")).toEqual([
			ref("Genesis", 3, 0),
			ref("Genesis", 4, 0),
			ref("Genesis", 5, 0),
			ref("Genesis", 6, 0),
		]);
	});

	it("expands multiple continuations", () => {
		expect(scrapeReferences("Gen 3; 4; 5", ":")).toEqual([
			ref("Genesis", 3, 0),
			ref("Genesis", 4, 0),
			ref("Genesis", 5, 0),
		]);
	});

	it("indexes a verse range in a chapter-less book", () => {
		expect(scrapeReferences("Jude 3-6", ":")).toEqual([
			ref("Jude", 3, 0),
			ref("Jude", 4, 0),
			ref("Jude", 5, 0),
			ref("Jude", 6, 0),
		]);
	});

	it("indexes a verse list in a chapter-less book", () => {
		expect(scrapeReferences("Jude 2,3", ":")).toEqual([
			ref("Jude", 2, 0),
			ref("Jude", 3, 0),
		]);
	});

	it("expands a verse range after a chapter-less book continuation", () => {
		expect(scrapeReferences("Jude 2; 3-6", ":")).toEqual([
			ref("Jude", 2, 0),
			ref("Jude", 3, 0),
			ref("Jude", 4, 0),
			ref("Jude", 5, 0),
			ref("Jude", 6, 0),
		]);
	});

	it("indexes a range in other chapter-less books", () => {
		expect(scrapeReferences("2 John 1-5", ":")).toEqual([
			ref("2 John", 1, 0),
			ref("2 John", 2, 0),
			ref("2 John", 3, 0),
			ref("2 John", 4, 0),
			ref("2 John", 5, 0),
		]);
		expect(scrapeReferences("Philemon 1-3", ":")).toEqual([
			ref("Philemon", 1, 0),
			ref("Philemon", 2, 0),
			ref("Philemon", 3, 0),
		]);
	});

	it("does not absorb a spaced prose dash after a chapter-only ref", () => {
		// " - 20" is prose: the dash is preceded by a space
		expect(scrapeReferences("Gen 3 - 20 kings reigned", ":")).toEqual([
			ref("Genesis", 3, 0),
		]);
	});

	it("does not absorb a dash glued but followed by a space after a chapter-only ref", () => {
		// "4- 6" is prose: a range dash must be glued to a digit on both sides
		expect(scrapeReferences("Gen 4- 6 kings reigned", ":")).toEqual([
			ref("Genesis", 4, 0),
		]);
	});

	it("truncates a swallowed book number after a chapter-only continuation", () => {
		// The "; 2 " starts "2 Samuel"; it is the next book's number, not a
		// Genesis chapter continuation
		expect(scrapeReferences("Gen 3; 2 Samuel 4:2", ":")).toEqual([
			ref("Genesis", 3, 0),
			ref("2 Samuel", 4, 2),
		]);
	});

	it("applies the chapter cap to standalone chapter ranges", () => {
		expect(scrapeReferences("Gen 148-150", ":")).toEqual([
			ref("Genesis", 148, 0),
			ref("Genesis", 149, 0),
			ref("Genesis", 150, 0),
		]);
		expect(scrapeReferences("Gen 151-200", ":")).toEqual([]);
		expect(scrapeReferences("Gen 999999999999", ":")).toEqual([]);
		// A huge upper bound keeps its valid lower bound
		expect(scrapeReferences("Gen 1-999999999", ":")).toEqual([ref("Genesis", 1, 0)]);
	});
});