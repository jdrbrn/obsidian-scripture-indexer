// Proves that the iOS-safe scraper (src/scraper.ts) produces exactly the same
// references as the original lookbehind-based implementation for every input.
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
	"Jude 16 Jude 17",
	"Before 3:16",
	"Before 3:16 Jude 16",
	"2 Gen 3:4",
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
	"Gen 3:16 John 3:16 Rev 3:16",
	"Gen 3:16\nJohn 3:16",
	"Rev 3:16 ",
	"Gen 3:16, 3:16",
	"Gen 1:1,2:2",
	"2 Samuel 3:16 2 Samuel 4:2",
	"x 2 Samuel 3:16",
	"aGen 1:1 John 3:16",
	"Gen 3:16 2 John 3:16",
	"Gen 1:1 2:2",
	"Gen 1:2; :3",
	"Gen 1:2;  3",
	"Song of Sol. 3:16",
	"Ca 3:16",
	"1Th 3:16",
	"Gen 1:1; 2:2; 3:3; 4:4",
	"Rev 3:16, 4:2-8; 5:1",
	"GenX 3:16",
	"Ex. 1:1 Lev. 2:3",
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
const SEPARATORS = [" ", "  ", ", ", "; ", ", ", "\n", ". "];
const NOISE = ["Before", "xGen", "1 ", "2 ", "abc", "Jude", "note", "..."];

// Build a synthetic note-ish string from book keys, separators, reference
// fragments (ranges, a/b verses, chapter-only refs), and noise words
function buildFuzzString(random: () => number, delimiter: string): string {
	const tokens: string[] = [];
	const tokenCount = 1 + Math.floor(random() * 8);
	for (let i = 0; i < tokenCount; i++) {
		switch (Math.floor(random() * 6)) {
			case 0:
				tokens.push(BOOK_KEYS[Math.floor(random() * BOOK_KEYS.length)] ?? "Gen");
				break;
			case 1:
				tokens.push(SEPARATORS[Math.floor(random() * SEPARATORS.length)] ?? " ");
				break;
			case 2: {
				const chapter = 1 + Math.floor(random() * 150);
				const verse = 1 + Math.floor(random() * 30);
				switch (Math.floor(random() * 5)) {
					case 0: tokens.push(`${chapter}${delimiter}${verse}`); break;
					case 1: tokens.push(`${chapter}${delimiter}${verse}-${verse + 3}`); break;
					case 2: tokens.push(`${verse}a`); break;
					case 3: tokens.push(`${verse}-${verse + 2}`); break;
					default: tokens.push(`${chapter}`); break;
				}
				break;
			}
			case 3:
				tokens.push(NOISE[Math.floor(random() * NOISE.length)] ?? "x");
				break;
			case 4:
				tokens.push(String(Math.floor(random() * 10)));
				break;
			default:
				tokens.push(random() < 0.5 ? "a" : "b");
				break;
		}
	}
	return tokens.join("");
}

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