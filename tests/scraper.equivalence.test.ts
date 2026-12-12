// Proves that the iOS-safe scraper (src/scraper.ts) produces exactly the same
// references as the original lookbehind-based implementation on the curated
// corpus and the seeded fuzz strings. The two intentional behavior changes
// (escaped book keys, refined digit+space rule) are pinned separately below.
// All fixtures are synthetic; nothing from any real vault is used here.
import { describe, expect, it } from "vitest";
import { BibleBooksNameTable } from "../src/books";
import { scrapeReferences } from "../src/scraper";
import { legacyScrapeReferences } from "./legacy-scraper";

const DELIMITERS = [":", "#", "."];

// Curated corpus of tricky/edge-case strings, including every case the
// lookbehind rules and the match-tail absorption behavior interact with
const CURATED_CORPUS: string[] = [
	"",
	"Gen 3:16",
	"Genesis 3:16",
	"gen 3:16",
	"GEN 3:16",
	"Gen 3",
	"Gen 1:1,2,3-5; 2:1; Ex 1:1",
	"Gen 3:16-20",
	"Gen 3:25a",
	"Gen 3:25a-30b",
	"Gen 25a",
	"Gen 1:2a",
	"Jude 16",
	"Jude 1:16",
	"Before 3:16",
	"1 John 3:16",
	"1 John 3:16 and John 3:16",
	"xGen 3:16",
	"xGen 1:1, 2 Samuel 3:16",
	"Gen 1:1, Gen 2:2",
	"Gen 1:1,Gen 2:2",
	"Gen 1:1Gen 2:2",
	"Gen 1:1; Gen 2:2; Gen 3:3",
	"Gen 1:2; 3-4",
	"Gen 3:16; 4-6",
	"Gen 3:16; 4-",
	"Gen 3:16\nJohn 3:16",
	"Gen 3:16; John 3:16",
	"Gen 3:16, John 3:16",
	"Gen 1:1\nGen 2:2\nGen 3:3",
	"Ex 1:1; Lev 2:3",
	"Rev 3:16\nRev 4:8",
	"Jude 4\nJude 5",
	"1 John 3:16\n2 John 1:2",
	"Gen 1:2 John 3:16",
	"Rev 3:16 ",
	"Gen 3:16, 3:16",
	"Gen 1:1,2:2",
	"x 2 Samuel 3:16",
	"aGen 1:1 John 3:16",
	"Gen 1:1 2:2",
	"Gen 1:2; :3",
	"Gen 1:2;  3",
	"Song of Sol. 3:16",
	"Ca 3:16",
	"1Th 3:16",
	"Gen 1:1; 2:2; 3:3; 4:4",
	"Rev 3:16, 4:2-8; 5:1",
];

// Deterministic PRNG (mulberry32) so the fuzz cases are reproducible
function mulberry32(seed: number): () => number {
	let a = seed;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = a ^ (a >>> 15);
		t = Math.imul(t, t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const BOOK_KEYS = [...BibleBooksNameTable.keys()];
// Separators that cannot start the adjacency patterns the two intentional
// behavior changes react to: a bare space (or a digit+space prefix) is exactly
// where the escaped-dot-key fix and the refined digit+space rule diverge from
// the original implementation, and those cases are pinned by dedicated tests.
const SEPARATORS = ["\n", "; ", ", ", ",", ". "];
// Noise words containing no spaces and no digit+space prefixes
const NOISE = ["Before", "xGen", "abc", "Jude", "note", "..."];

// Build a synthetic note-ish string from well-formed reference units
// ("<KEY> <chapter/verse fragment>") joined by safe separators, noise words,
// stray digits, and a/b letters. Units are always well-formed and separators
// never start with a space, so the string cannot contain the adjacency
// patterns where the intentional behavior changes alter results.
function buildFuzzString(random: () => number, delimiter: string): string {
	const tokens: string[] = [];
	const tokenCount = 1 + Math.floor(random() * 8);
	for (let i = 0; i < tokenCount; i++) {
		switch (Math.floor(random() * 6)) {
			case 0: {
				// Well-formed reference unit: key + space + fragment
				const key = BOOK_KEYS[Math.floor(random() * BOOK_KEYS.length)] ?? "Gen";
				const chapter = 1 + Math.floor(random() * 150);
				const verse = 1 + Math.floor(random() * 30);
				switch (Math.floor(random() * 5)) {
					case 0: tokens.push(`${key} ${chapter}${delimiter}${verse}`); break;
					case 1: tokens.push(`${key} ${chapter}${delimiter}${verse}-${verse + 3}`); break;
					case 2: tokens.push(`${key} ${chapter}${delimiter}${verse}a`); break;
					case 3: tokens.push(`${key} ${chapter}${delimiter}${verse}; ${chapter + 1}-${chapter + 3}`); break;
					default: tokens.push(`${key} ${chapter}`); break;
				}
				break;
			}
			case 1:
				tokens.push(SEPARATORS[Math.floor(random() * SEPARATORS.length)] ?? "\n");
				break;
			case 2:
				tokens.push(NOISE[Math.floor(random() * NOISE.length)] ?? "x");
				break;
			case 3:
				tokens.push(String(Math.floor(random() * 10)));
				break;
			default:
				tokens.push(random() < 0.5 ? "a" : "b");
				break;
		}
	}
	return tokens.join("");
}

const ref = (book: string, chapter: number, verse: number) => ({ book, chapter, verse });

describe("intentional behavior changes vs. the original implementation", () => {
	it("matches dotted book keys literally instead of as wildcards", () => {
		// The original implementation embedded keys raw, so the dot in keys like
		// "Gen." acted as a regex wildcard and "GenX 3:16" matched via "Gen.".
		// Keys are escaped now, so only the literal "Gen." matches.
		expect(scrapeReferences("GenX 3:16", ":")).toEqual([]);
		expect(legacyScrapeReferences("GenX 3:16", ":")).toEqual([ref("Genesis", 3, 16)]);
		expect(scrapeReferences("Gen, 3:16", ":")).toEqual([]);
		expect(legacyScrapeReferences("Gen, 3:16", ":")).toEqual([ref("Genesis", 3, 16)]);
		// Dotted keys still match their literal text
		expect(scrapeReferences("Gen. 3:16", ":")).toEqual([ref("Genesis", 3, 16)]);
		expect(scrapeReferences("Rev. 3:16", ":")).toEqual([ref("Revelation", 3, 16)]);
		expect(scrapeReferences("1 Sam. 3:16", ":")).toEqual([ref("1 Samuel", 3, 16)]);
	});

	it("finds a reference preceded by a verse-number tail (refined digit+space rule)", () => {
		// The original rule rejected ANY match preceded by digit+space, which also
		// rejected the "John" in "Gen 3:16 John 3:16" - the "6 " there is the tail
		// of the previous verse number, not a book number. The rule now only
		// rejects digit+space prefixes that form a numbered book name ("1 John").
		expect(scrapeReferences("Gen 3:16 John 3:16", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("John", 3, 16),
		]);
		expect(legacyScrapeReferences("Gen 3:16 John 3:16", ":")).toEqual([ref("Genesis", 3, 16)]);
		expect(scrapeReferences("Gen 3:16 John 3:16 Rev 3:16", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("John", 3, 16),
			ref("Revelation", 3, 16),
		]);
		// Each key is scanned independently, so the numbered book "2 John" is found
		// even though the previous match's tail absorbed the space before it
		expect(scrapeReferences("Gen 3:16 2 John 3:16", ":")).toEqual([
			ref("Genesis", 3, 16),
			ref("2 John", 3, 16),
		]);
		expect(legacyScrapeReferences("Gen 3:16 2 John 3:16", ":")).toEqual([ref("Genesis", 3, 16)]);
		expect(scrapeReferences("Jude 16 Jude 17", ":")).toEqual([ref("Jude", 16, 0), ref("Jude", 17, 0)]);
		expect(legacyScrapeReferences("Jude 16 Jude 17", ":")).toEqual([ref("Jude", 16, 0)]);
		expect(scrapeReferences("Before 3:16 Jude 16", ":")).toEqual([ref("Jude", 16, 0)]);
		expect(legacyScrapeReferences("Before 3:16 Jude 16", ":")).toEqual([]);
	});

	it("matches a key preceded by a digit+space that is not a numbered book name", () => {
		// "2 Gen" is not a book name, so the "Gen 3:4" reference is valid there;
		// the original rule rejected it regardless
		expect(scrapeReferences("2 Gen 3:4", ":")).toEqual([ref("Genesis", 3, 4)]);
		expect(legacyScrapeReferences("2 Gen 3:4", ":")).toEqual([]);
		// Same for a dotted key whose numbered form ("1 Lev.") doesn't exist
		expect(scrapeReferences("Ex. 1:1 Lev. 2:3", ":")).toEqual([
			ref("Exodus", 1, 1),
			ref("Leviticus", 2, 3),
		]);
		expect(legacyScrapeReferences("Ex. 1:1 Lev. 2:3", ":")).toEqual([ref("Exodus", 1, 1)]);
	});

	it("finds a numbered book name after a verse number, except when absorbed", () => {
		// With the ":" delimiter the first match's verse tail absorbs the " 2" of
		// the second "2 Samuel", so only one ref is found - identical in both
		// implementations. With "#" or "." nothing is absorbed, so the refined
		// guard lets the second "2 Samuel" match (the original rule rejected it).
		expect(scrapeReferences("2 Samuel 3:16 2 Samuel 4:2", ":")).toEqual([ref("2 Samuel", 3, 16)]);
		expect(legacyScrapeReferences("2 Samuel 3:16 2 Samuel 4:2", ":")).toEqual([ref("2 Samuel", 3, 16)]);
		expect(scrapeReferences("2 Samuel 3:16 2 Samuel 4:2", "#")).toEqual([
			ref("2 Samuel", 3, 0),
			ref("2 Samuel", 4, 0),
		]);
		expect(legacyScrapeReferences("2 Samuel 3:16 2 Samuel 4:2", "#")).toEqual([ref("2 Samuel", 3, 0)]);
	});

	it("still rejects a bare key that looks like a numbered book name", () => {
		// "1 John"/"2 John"/"3 John" are real book names, so the bare "John" inside
		// them is still rejected
		expect(scrapeReferences("1 John 3:16", ":")).toEqual([ref("1 John", 3, 16)]);
		expect(scrapeReferences("2 John 3:16", ":")).toEqual([ref("2 John", 3, 16)]);
		expect(scrapeReferences("3 John 1:2", ":")).toEqual([ref("3 John", 1, 2)]);
	});
});

describe("scraper equivalence with the original lookbehind implementation", () => {
	it("produces identical results on the curated corpus", () => {
		for (const text of CURATED_CORPUS) {
			for (const delimiter of DELIMITERS) {
				expect(scrapeReferences(text, delimiter), JSON.stringify(text))
					.toEqual(legacyScrapeReferences(text, delimiter));
			}
		}
	});

	it("produces identical results on seeded fuzz strings", () => {
		const random = mulberry32(20261212);
		for (let i = 0; i < 500; i++) {
			const generationDelimiter = DELIMITERS[i % DELIMITERS.length] ?? ":";
			const text = buildFuzzString(random, generationDelimiter);
			for (const delimiter of DELIMITERS) {
				expect(scrapeReferences(text, delimiter), JSON.stringify(text))
					.toEqual(legacyScrapeReferences(text, delimiter));
			}
		}
	});
});