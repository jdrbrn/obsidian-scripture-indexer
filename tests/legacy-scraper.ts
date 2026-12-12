// Verbatim copy of the original (pre-fix) scraping implementation, kept only
// as a reference for the equivalence tests in scraper.equivalence.test.ts.
//
// The original guarded match starts with a lookbehind assertion
// (?<!(\d )|(\w)), which is not supported on iOS/Safari versions before 16.4.
// src/scraper.ts reproduces the exact same behavior without lookbehinds;
// these tests pin that equivalence.
//
// Note: the original used Obsidian's String.contains() helper, which is
// equivalent to String.prototype.includes(); that substitution is the only
// deviation from the original source text.
import { BibleBooksNameTable } from "../src/books";
import type { ScrapedReference } from "../src/scraper";

export function legacyScrapeReferences(contents: string, delimiter: string): ScrapedReference[] {
	const references: ScrapedReference[] = [];
	for (const key of BibleBooksNameTable.keys()) {
		// (?<!(\d )|(\w))(((<BOOK>) )\d+([<DELIMTER>,]\d+[-\d, ;ab]*)*) - RegEx to find references in the form <BOOK> Chapter(<DELIMTER>Verses, Verses-Verse; Chapters<DELIMITER>Verses) etc
		// Build with escaping the '\' characters and passing the global flag to the constructor
		const search = new RegExp("(?<!(\\d )|(\\w))(((" + key + ") )\\d+([" + delimiter + ",]\\d+[-\\d, ;ab]*)*)", "gi");
		const results = contents.match(search);
		if (results != null) {
			const book = BibleBooksNameTable.get(key)!;
			results.forEach((result) => {
				// Get rid of book (abbreviation) + then split with "; " to get seperate Chapter/Verse references
				// Also gets rid of any trailing "; " if in a list w/ different book references in source text
				const chapterVerseLookups = result.slice(key.length + 1).split("; ");
				chapterVerseLookups.forEach((lookup) => {
					// If no actual lookup then skip
					if (lookup === "") { return; }

					// Get chapter number
					const chapter = lookup.split(delimiter)[0]!;

					// Check for only chapter ref or for Jude which has no chapters (and verses will be handled as a chapter)
					if (lookup.split(delimiter).length === 1) {
						// Check for the chapter being for an interval of verses and handle if needed
						if (chapter.includes("-")) {
							const boundaries = chapter.split("-");
							// Check if actually an interval or just a rogue "-" included in regex
							// By checking if second verse bound is valid or NaN when parsed
							if (Number.isNaN(parseInt(boundaries[1]!))) {
								references.push({ book, chapter: parseInt(chapter), verse: 0 });
							} else {
								const lowerBound = parseInt(boundaries[0]!);
								const upperBound = parseInt(boundaries[1]!);
								for (let i = lowerBound; i <= upperBound; i++) {
									references.push({ book, chapter: i, verse: 0 });
								}
							}
						} else {
							// parseInt will auto strip references to an a/b verse (ex: 25a -> 25)
							references.push({ book, chapter: parseInt(chapter), verse: 0 });
						}
						return;
					}

					// Split for multiple verse lookups
					const verseLookups = lookup.split(delimiter)[1]!.split(",");
					verseLookups.forEach((verseLookup) => {
						// Check for the lookup being for an interval of verses and handle if needed
						if (verseLookup.includes("-")) {
							const verseBoundaries = verseLookup.split("-");
							// Check if actually an interval or just a rogue "-" included in regex
							// By checking if second verse bound is valid or NaN when parsed
							if (Number.isNaN(parseInt(verseBoundaries[1]!))) {
								references.push({ book, chapter: parseInt(chapter), verse: parseInt(verseBoundaries[0]!) });
							} else {
								const lowerBound = parseInt(verseBoundaries[0]!);
								const upperBound = parseInt(verseBoundaries[1]!);
								for (let i = lowerBound; i <= upperBound; i++) {
									references.push({ book, chapter: parseInt(chapter), verse: i });
								}
							}
						} else {
							// parseInt will auto strip references to an a/b verse (ex: 25a -> 25)
							references.push({ book, chapter: parseInt(chapter), verse: parseInt(verseLookup) });
						}
					});
				});
			});
		}
	}
	return references;
}