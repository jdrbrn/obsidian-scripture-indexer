import { BookOrder, MAX_CHAPTER, MAX_VERSE } from "./books";

// Book -> Chapters -> Verses -> Refs (paths to files)
// Index of the chapter/verse array is the number of the Chapter/Verse
// (0 index for chapter/verse is the ref of the whole book/chapter)
export type ScriptureIndexMap = Array<Array<Array<Array<string>>>>;

// Add a reference to a book/chapter/verse in the index
export function addRef(indexMap: ScriptureIndexMap, book: string, chapter: number, verse: number, refPath: string): void {
	// The parser can emit NaN chapter/verse refs when a match absorbs garbage
	// (e.g. the trailing ", " of "Gen 1:1, Gen 2:2" becomes a NaN verse). A
	// NaN index becomes a named property on the array: invisible to the
	// renderer's length-based iteration (so it is never written to the index
	// file) and to removeReferences (so it lingers in memory, never cleaned).
	// addRef is the only way refs enter the index, so drop such refs here
	if (!Number.isFinite(chapter) || !Number.isFinite(verse)) {
		return;
	}

	const bookArrayIndex = BookOrder.findIndex((name) => name === book);

	// Check if index for the book exists, if not make it
	let bookArray = indexMap[bookArrayIndex];
	if (bookArray == null) {
		bookArray = [];
		indexMap[bookArrayIndex] = bookArray;
	}

	// Check if index for the chapter exists, if not make it
	let chapterArray = bookArray[chapter];
	if (chapterArray == null) {
		chapterArray = [];
		bookArray[chapter] = chapterArray;
	}

	// Check if index for the verse exists, if not make it
	let verseArray = chapterArray[verse];
	if (verseArray == null) {
		verseArray = [];
		chapterArray[verse] = verseArray;
	}

	// Check if index for verse already contains the reference, if not add it
	// (addRef is the only way refs enter the index, so each ref path appears
	// at most once per verse, which is what removeReferences relies on)
	if (!verseArray.includes(refPath)) {
		verseArray.push(refPath);
	}
}

// Clean one level of the index: collect the entries with valid indices and
// values into a fresh array, leaving garbage behind - never copied. A garbage
// key beyond 2^32-2 is a named property rather than an array element, which a
// length reset cannot clear, so copying the valid entries into a fresh array
// is the only way to be rid of it. Returns the input array itself when the
// level is already clean, so untouched levels keep their identity.
function cleanLevel(arr: unknown[], isValidIndex: (index: number) => boolean, isValidValue: (value: unknown) => boolean): unknown[] {
	let dirty = false;
	const cleaned: unknown[] = [];
	for (const key of Object.keys(arr)) {
		const index = Number(key);
		const value = arr[index];
		if (isValidIndex(index) && isValidValue(value)) {
			cleaned[index] = value;
		} else {
			dirty = true;
		}
	}
	return dirty ? cleaned : arr;
}

// Index predicates for sanitizeIndexMap: book/chapter/verse positions are
// bounded by the canon; positions within a verse's ref list have no natural
// bound (a note may cite one verse many times) and are only checked for being
// a usable array index
function isBookIndex(index: number): boolean {
	return Number.isInteger(index) && index >= 0 && index < BookOrder.length;
}

function isChapterIndex(index: number): boolean {
	return Number.isInteger(index) && index >= 0 && index <= MAX_CHAPTER;
}

function isVerseIndex(index: number): boolean {
	return Number.isInteger(index) && index >= 0 && index <= MAX_VERSE;
}

function isArrayValue(value: unknown): boolean {
	return Array.isArray(value);
}

// Drop non-string entries from a verse's ref list. Ref positions carry no
// meaning (unlike book/chapter/verse indices), so the kept refs close up
// instead of leaving holes - the renderer walks by length and would render a
// hole as an empty wikilink row.
function sanitizeRefList(refs: unknown[]): void {
	const cleaned = refs.filter((ref) => typeof ref === "string");
	if (cleaned.length === refs.length) {
		return;
	}
	refs.length = 0;
	for (const ref of cleaned) {
		refs.push(ref);
	}
}

// Drop index entries the scraper could never produce, so corrupt or outdated
// persisted data (data.json is user-editable and syncs across devices) cannot
// trip the renderer, removeReferences, or settings serialization. Runs at
// settings load, before anything walks the index. Dirty levels are rebuilt
// into fresh arrays rather than trimmed in place (cleanLevel), because every
// consumer walks arrays by length and a garbage key beyond 2^32-2 is a named
// property a length reset cannot clear. The walk visits only set keys
// (Object.keys skips holes), so a huge sparse level is cleaned without
// iterating its length.
// Returns the sanitized root: dirty levels are replaced, so callers must use
// the returned map even when the input root itself stayed clean.
export function sanitizeIndexMap(indexMap: ScriptureIndexMap): ScriptureIndexMap {
	if (!Array.isArray(indexMap)) {
		return [];
	}
	const books: unknown[] = cleanLevel(indexMap, isBookIndex, isArrayValue);
	for (let bookIndex = 0; bookIndex < books.length; bookIndex++) {
		const book = books[bookIndex];
		if (!Array.isArray(book)) {
			continue;
		}
		const chapters: unknown[] = cleanLevel(book, isChapterIndex, isArrayValue);
		if (chapters !== book) {
			books[bookIndex] = chapters;
		}
		for (let chapterIndex = 0; chapterIndex < chapters.length; chapterIndex++) {
			const chapter = chapters[chapterIndex];
			if (!Array.isArray(chapter)) {
				continue;
			}
			const verses: unknown[] = cleanLevel(chapter, isVerseIndex, isArrayValue);
			if (verses !== chapter) {
				chapters[chapterIndex] = verses;
			}
			for (const verse of verses) {
				if (!Array.isArray(verse)) {
					continue;
				}
				sanitizeRefList(verse);
			}
		}
	}
	return books as ScriptureIndexMap;
}

// Remove references to a file from the index
// Useful to run when a file is deleted or renamed so the index
// doesn't keep dead references
export function removeReferences(indexMap: ScriptureIndexMap, filePath: string): void {
	// Iterate through books
	for (let bookNum = 0; bookNum < indexMap.length; bookNum++) {
		// Check if book has any data; if not skip
		const bookArray = indexMap[bookNum];
		if (bookArray == undefined) { continue; }

		// Iterate through chapters
		for (let chapNum = 0; chapNum < bookArray.length; chapNum++) {
			// Check if chap has any data; if not skip
			const chapterArray = bookArray[chapNum];
			if (chapterArray == undefined) { continue; }

			// Iterate through verses
			for (let verseNum = 0; verseNum < chapterArray.length; verseNum++) {
				// Check if verse has any data; if not skip
				const verseArray = chapterArray[verseNum];
				if (verseArray == undefined) { continue; }

				// Iterate through references
				for (let refNum = 0; refNum < verseArray.length; refNum++) {
					if (verseArray[refNum] === filePath) {
						// Standard equivalent of Obsidian's Array.remove(): since addRef
						// guarantees each ref path occurs at most once per verse, splicing
						// at the match index removes exactly the dead reference
						verseArray.splice(refNum, 1);
					}
				}
			}
		}
	}
}