import { BibleBooksNameTable, MAX_CHAPTER, MAX_VERSE } from "./books";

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
	//
	// The shared tail absorbs only what the supported grammar allows: a dash
	// glued to a digit (a range bound like "16-20"), digits, commas,
	// semicolons, and a space that is not followed by a dash (the optional
	// space of ", 20" and "; 2:5"). A dash surrounded by spaces is prose, not
	// a range bound: "Gen 3:16 - 20 kings" indexes only Gen 3:16, and a dash
	// glued but followed by a space ("16- 20") is prose too. The original tail
	// class [-\d, ;ab]* absorbed such prose runs and fabricated range endpoints
	// from them.
	//
	// The tail follows BOTH the chapter number and each verse number, so a
	// chapter-only ref can carry a glued range ("Gen 4-6"), a comma list
	// ("Gen 3,4"), or a semicolon continuation ("Gen 3; 4-6") just as a verse
	// ref can; the glue-only rules still keep prose out.
	const tail = "(?:-\\d|[\\d,;]| (?!-))";
	// After a verse number the regex allows one suffix character glued straight
	// to the digit: any letter, upper- or lowercase (the "i" flag makes [a-z]
	// match A-Z as well), stripped by parseInt (ex: "25c" -> 25). The suffix
	// is glue-only on purpose: a letter absorbed anywhere in the tail would
	// run into a following book name ("; 2 Samuel") and defeat the
	// swallowed-book-number truncation.
	return new RegExp(
		escapeRegExp(key) + " \\d+" + tail + "*" +
		"([" + escapeRegExp(delimiter) + ",]\\d+[a-z]?" + tail + "*)*",
		"gi",
	);
}

// Reject a match preceded by a word character (e.g. the "Re" inside
// "Before 3:16") or by a digit+space (e.g. the "John" inside "1 John 3:16",
// which should only match via the "1 John" key). This is the JavaScript
// replacement for the original lookbehind assertion (?<!(\d )|(\w)).
//
// The digit+space rule rejects ANY digit+space prefix, exactly like the
// original: a reference preceded by a verse-number tail ("Gen 3:16 John 3:16")
// is not matched, because references are only separated by a semicolon (the
// space after it is optional) or a line break in the supported grammar, never
// by a bare space.
//
// Known limitation (deliberately not fixed - documented in README and
// AGENTS.md): a numbered-book key can grab the digit of the previous
// reference's number when references are separated by a bare space -
// "Gen 1:2 John 3:16" emits a bogus "2 John 3:16". The original lookbehind
// implementation behaved identically (verified three-way against it). Do not
// attempt to fix it without explicit direction.
function passesStartGuard(contents: string, matchStart: number): boolean {
	if (matchStart === 0) {
		return true;
	}
	const previous = contents[matchStart - 1] ?? "";
	if (/\w/.test(previous)) {
		return false;
	}
	// A digit+space prefix (e.g. the "1 " of "1 John") means the match is the
	// tail of a numbered book name, not a reference of its own
	return !(matchStart >= 2 && previous === " " && /\d/.test(contents[matchStart - 2] ?? ""));
}

// Lowercased copy of the book keys for case-insensitive membership checks
// (the reference regexes match keys case-insensitively via the "i" flag)
const lowercaseBookKeys = new Set<string>(
	[...BibleBooksNameTable.keys()].map((key) => key.toLowerCase()),
);

// The greedy match tail can swallow the book number of the NEXT reference when
// the references are separated only by a semicolon (e.g. the "; 2 " tail of
// "Gen 3:16; 2 Samuel 4:2"): the tail absorbs ";", spaces, and digits, but
// stops at the first letter of the book name. The swallowed digit is not a
// chapter continuation of this book - it starts the next numbered book name
// ("2 Samuel"). Detect that case and return the match truncated to just
// before the swallowed "<;> <digit>" segment, so the parser does not fabricate
// a chapter reference from it. The next reference is found by its own key's
// independent scan. Returns the match unchanged when nothing was swallowed.
function truncateSwallowedBookNumber(contents: string, match: string, matchEnd: number): string {
	// The swallowed continuation is the last semicolon-separated segment of the
	// match: a semicolon (optionally followed by whitespace), a bare digit, and
	// optional trailing whitespace, then the end of the match. The space after
	// the semicolon is optional - "Gen 3:16;2 Samuel 4:2" truncates too
	const swallowed = /;\s*(\d+)(\s*)$/.exec(match);
	if (swallowed == null) {
		return match;
	}
	// The text right after the match is the rest of the next book name
	const restWord = /^\w+/.exec(contents.slice(matchEnd))?.[0];
	if (restWord == null) {
		return match;
	}
	const digit = swallowed[1] ?? "";
	// The source layout decides which book-key form can follow the digit:
	// trailing whitespace after the digit means "<digit> <Name>" ("2 Samuel"),
	// no trailing whitespace means the name is glued to it ("<digit><Name>",
	// e.g. "1Th"). Checking only the real layout avoids truncating on a form
	// that is not actually in the source
	const candidate = (swallowed[2] !== "" ? digit + " " + restWord : digit + restWord).toLowerCase();
	if (lowercaseBookKeys.has(candidate)) {
		return match.slice(0, swallowed.index);
	}
	return match;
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
			if (!passesStartGuard(contents, match.index)) {
				position = match.index + 1;
				continue;
			}
			const matchEnd = match.index + match[0].length;
			const matchText = truncateSwallowedBookNumber(contents, match[0], matchEnd);
			collectReferencesFromMatch(references, matchText, key, book, delimiter);
			// Resume after the (possibly truncated) match: text the tail
			// swallowed may still hold the next reference of this same key
			// (e.g. consecutive "2 Samuel ..." references), which must stay
			// scannable
			position = match.index + matchText.length;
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
	// Get rid of book (abbreviation) + then split with ";" to get separate
	// Chapter/Verse references. The space after the semicolon is optional:
	// "Gen 3:16;2:5" works like "Gen 3:16; 2:5". Also gets rid of any trailing
	// ";" if in a list w/ different book references in source text
	const chapterVerseLookups = match.slice(key.length + 1).split(/;\s*/);
	for (const lookup of chapterVerseLookups) {
		// If no actual lookup then skip
		if (lookup === "") { continue; }

		// Split the lookup into chapter and verse parts
		const lookupParts = lookup.split(delimiter);
		const chapter = lookupParts[0] ?? "";

		// Check for only chapter ref or for Jude which has no chapters (and verses will be handled as a chapter)
		if (lookupParts.length === 1) {
			// A chapter-only lookup can be a single chapter ("4"), a glued range
			// ("4-6"), a comma list ("3,4"), or a mix ("3,4-6") - the chapter tail
			// absorbed them into the match. Split the list and resolve each part;
			// ranges expand inside addChapterReference, single numbers index one
			// chapter each
			for (const chapterLookup of chapter.split(",")) {
				addChapterReference(references, book, chapterLookup);
			}
			continue;
		}

		// Split for multiple verse lookups
		const verseLookups = (lookupParts[1] ?? "").split(",");
		for (const verseLookup of verseLookups) {
			addVerseReference(references, book, chapter, verseLookup);
		}
	}
}

// True when a parsed chapter/verse number is a usable index value: finite
// (parseInt yields NaN when a match absorbs garbage) and within the canon
// maximum. A huge digit run parses to an enormous finite number - garbage
// that would blow up the expansion loops below and the index structures the
// renderer, removeReferences, and serialization walk by length.
function withinCap(value: number, cap: number): boolean {
	return Number.isFinite(value) && value >= 0 && value <= cap;
}

// Add a chapter-only reference (or a chapter interval) to references.
// Numbers beyond the canon maximum are garbage and dropped; an interval whose
// upper bound is over the cap (or garbage) keeps its lower bound when that
// bound is valid - the first reference of the range is the part most likely
// intended.
function addChapterReference(references: ScrapedReference[], book: string, chapter: string): void {
	// Check for the chapter being for an interval of verses and handle if needed
	if (chapter.includes("-")) {
		const boundaries = chapter.split("-");
		const lowerBound = parseInt(boundaries[0] ?? "");
		const upperBound = parseInt(boundaries[1] ?? "");
		if (!withinCap(lowerBound, MAX_CHAPTER)) {
			// The first bound is garbage or over the cap - nothing valid to keep
			return;
		}
		if (!withinCap(upperBound, MAX_CHAPTER)) {
			// Upper bound is garbage or over the cap: keep the first chapter ref only
			references.push({ book, chapter: lowerBound, verse: 0 });
			return;
		}
		for (let i = lowerBound; i <= upperBound; i++) {
			references.push({ book, chapter: i, verse: 0 });
		}
	} else {
		// parseInt will auto strip a trailing suffix (ex: 25a -> 25)
		const chapterNum = parseInt(chapter);
		if (withinCap(chapterNum, MAX_CHAPTER)) {
			references.push({ book, chapter: chapterNum, verse: 0 });
		}
	}
}

// Add a verse reference (or a verse interval) within a chapter to references.
// The chapter is checked against the canon maximum first, then the verse the
// same way an interval is: an upper bound over the cap (or garbage) keeps its
// lower-bound verse when that verse is valid.
function addVerseReference(references: ScrapedReference[], book: string, chapter: string, verseLookup: string): void {
	const chapterNum = parseInt(chapter);
	if (!withinCap(chapterNum, MAX_CHAPTER)) {
		// The chapter alone is over the cap - the whole ref is garbage
		return;
	}
	// Check for the lookup being for an interval of verses and handle if needed
	if (verseLookup.includes("-")) {
		const verseBoundaries = verseLookup.split("-");
		const lowerBound = parseInt(verseBoundaries[0] ?? "");
		const upperBound = parseInt(verseBoundaries[1] ?? "");
		if (!withinCap(lowerBound, MAX_VERSE)) {
			// The first bound is garbage or over the cap - nothing valid to keep
			return;
		}
		if (!withinCap(upperBound, MAX_VERSE)) {
			// Upper bound is garbage or over the cap: keep the first verse ref only
			references.push({ book, chapter: chapterNum, verse: lowerBound });
			return;
		}
		for (let i = lowerBound; i <= upperBound; i++) {
			references.push({ book, chapter: chapterNum, verse: i });
		}
	} else {
		// parseInt will auto strip a trailing suffix (ex: 25a -> 25)
		const verseNum = parseInt(verseLookup);
		if (withinCap(verseNum, MAX_VERSE)) {
			references.push({ book, chapter: chapterNum, verse: verseNum });
		}
	}
}