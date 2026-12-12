import { BibleBooksNameTable } from "./books";

// A single scripture reference parsed out of a note's contents
export interface ScrapedReference {
	book: string;
	chapter: number;
	verse: number;
}

// Escape a string so it can be embedded literally into a regular expression
export function escapeRegExp(literal: string): string {
	// The metacharacters are listed bare because they carry no special meaning
	// inside a character class; only ], \, and - (range former) need escaping
	return literal.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
}

// Build the reference-matching regex for a single book key.
//
// Matches <KEY> followed by a chapter, optionally followed by
// delimiter/comma-separated verse groups, e.g. "Gen 3", "Gen 3:16", "Gen 3:16-20, 5".
//
// The original implementation guarded match starts with a lookbehind assertion
// (?<!(\d )|(\w)) to reject references preceded by a word character or a
// digit+space (e.g. "John" inside "1 John 3:16"). Lookbehinds are not supported
// on iOS/Safari versions before 16.4, so that check now happens in JavaScript
// (see passesStartGuard).
export function buildReferenceRegex(key: string, delimiter: string): RegExp {
	// Both the book key and the delimiter are escaped before being embedded in
	// the regex. Several keys end in "." (e.g. "Gen."), and embedding them raw
	// made that dot a regex wildcard, so "GenX 3:16" used to match via the
	// "Gen." key. Escaping makes every key match literally.
	return new RegExp(escapeRegExp(key) + " \\d+([" + escapeRegExp(delimiter) + ",]\\d+[-\\d, ;ab]*)*", "gi");
}

// Reject a match preceded by a word character (e.g. the "Re" inside
// "Before 3:16") or by a digit+space that forms a numbered book name
// (e.g. the "John" inside "1 John 3:16", which should only match via the
// "1 John" key). This is the JavaScript replacement for the original
// lookbehind assertion (?<!(\d )|(\w)).
//
// The original digit+space rule rejected ANY match preceded by a digit+space,
// which also rejected legitimate references such as the "John" in
// "Gen 3:16 John 3:16" (the "6 " there is the tail of the previous verse
// number, not a book number). The rule now only rejects when the preceding
// digit+space+key forms a real numbered book name from BibleBooksNameTable
// (e.g. "1 John"), which is what the rule was originally meant to prevent.
function passesStartGuard(contents: string, matchStart: number, key: string): boolean {
	if (matchStart === 0) {
		return true;
	}
	const previous = contents[matchStart - 1] ?? "";
	if (/\w/.test(previous)) {
		return false;
	}
	if (matchStart >= 2 && previous === " " && /\d/.test(contents[matchStart - 2] ?? "")) {
		// Only reject when the digit+space+key forms a numbered book name
		// (e.g. "1 John"); a verse tail like "…16 John …" is not one
		const numberedForm = contents.slice(matchStart - 2, matchStart) + key;
		if (BibleBooksNameTable.has(numberedForm)) {
			return false;
		}
	}
	return true;
}

// Scrapes all scripture references out of a note's contents
export function scrapeReferences(contents: string, delimiter: string): ScrapedReference[] {
	const references: ScrapedReference[] = [];
	for (const [key, book] of BibleBooksNameTable) {
		const search = buildReferenceRegex(key, delimiter);
		// Walk the string the way the regex engine walked it with the old
		// lookbehind assertion: when a match is rejected by the start guard,
		// retry from the next character (a failed lookbehind does not consume
		// the match); when it is accepted, continue after the match.
		let position = 0;
		while (position < contents.length) {
			search.lastIndex = position;
			const match = search.exec(contents);
			if (match === null) {
				break;
			}
			if (!passesStartGuard(contents, match.index, key)) {
				position = match.index + 1;
				continue;
			}
			collectReferencesFromMatch(references, match[0], key, book, delimiter);
			position = match.index + match[0].length;
		}
	}
	return references;
}

// Parse one match ("<KEY> <chapter>(<delimiter><verses>)...") into individual
// references and append them to references
function collectReferencesFromMatch(
	references: ScrapedReference[],
	match: string,
	key: string,
	book: string,
	delimiter: string,
): void {
	// Get rid of book (abbreviation) + then split with "; " to get separate Chapter/Verse references
	// Also gets rid of any trailing "; " if in a list w/ different book references in source text
	const chapterVerseLookups = match.slice(key.length + 1).split("; ");
	for (const lookup of chapterVerseLookups) {
		// If no actual lookup then skip
		if (lookup === "") { continue; }

		// Split the lookup into chapter and verse parts
		const lookupParts = lookup.split(delimiter);
		const chapter = lookupParts[0] ?? "";

		// Check for only chapter ref or for Jude which has no chapters (and verses will be handled as a chapter)
		if (lookupParts.length === 1) {
			addChapterReference(references, book, chapter);
			continue;
		}

		// Split for multiple verse lookups
		const verseLookups = (lookupParts[1] ?? "").split(",");
		for (const verseLookup of verseLookups) {
			addVerseReference(references, book, chapter, verseLookup);
		}
	}
}

// Add a chapter-only reference (or a chapter interval) to references
function addChapterReference(references: ScrapedReference[], book: string, chapter: string): void {
	// Check for the chapter being for an interval of verses and handle if needed
	if (chapter.includes("-")) {
		const boundaries = chapter.split("-");
		// Check if actually an interval or just a rogue "-" included in regex
		// By checking if second bound is valid or NaN when parsed
		if (Number.isNaN(parseInt(boundaries[1] ?? ""))) {
			references.push({ book, chapter: parseInt(chapter), verse: 0 });
		} else {
			const lowerBound = parseInt(boundaries[0] ?? "");
			const upperBound = parseInt(boundaries[1] ?? "");
			for (let i = lowerBound; i <= upperBound; i++) {
				references.push({ book, chapter: i, verse: 0 });
			}
		}
	} else {
		// parseInt will auto strip references to an a/b verse (ex: 25a -> 25)
		references.push({ book, chapter: parseInt(chapter), verse: 0 });
	}
}

// Add a verse reference (or a verse interval) within a chapter to references
function addVerseReference(references: ScrapedReference[], book: string, chapter: string, verseLookup: string): void {
	// Check for the lookup being for an interval of verses and handle if needed
	if (verseLookup.includes("-")) {
		const verseBoundaries = verseLookup.split("-");
		// Check if actually an interval or just a rogue "-" included in regex
		// By checking if second bound is valid or NaN when parsed
		if (Number.isNaN(parseInt(verseBoundaries[1] ?? ""))) {
			references.push({ book, chapter: parseInt(chapter), verse: parseInt(verseBoundaries[0] ?? "") });
		} else {
			const lowerBound = parseInt(verseBoundaries[0] ?? "");
			const upperBound = parseInt(verseBoundaries[1] ?? "");
			for (let i = lowerBound; i <= upperBound; i++) {
				references.push({ book, chapter: parseInt(chapter), verse: i });
			}
		}
	} else {
		// parseInt will auto strip references to an a/b verse (ex: 25a -> 25)
		references.push({ book, chapter: parseInt(chapter), verse: parseInt(verseLookup) });
	}
}