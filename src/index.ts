import { BookOrder } from "./books";

// Book -> Chapters -> Verses -> Refs (paths to files)
// Index of the chapter/verse array is the number of the Chapter/Verse
// (0 index for chapter/verse is the ref of the whole book/chapter)
export type ScriptureIndexMap = Array<Array<Array<Array<string>>>>;

// Add a reference to a book/chapter/verse in the index
export function addRef(indexMap: ScriptureIndexMap, book: string, chapter: number, verse: number, refPath: string): void {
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