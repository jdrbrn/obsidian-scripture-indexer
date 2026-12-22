import { BookOrder } from "./books";
import type { ScriptureIndexMap } from "./index";

// Render the index map as the markdown contents of the index file.
// showFullPath controls the wikilink display text: the file name by default,
// the full path (minus the .md extension) when the user asked for it.
export function renderIndex(indexMap: ScriptureIndexMap, showFullPath = false): string {
	// Setup var to hold the eventual contents of the indexFile
	let indexFileContents = "File is automatically generated and any changes will be overwritten\n";

	// Iterate through books to write indexes
	for (let bookNum = 0; bookNum < indexMap.length; bookNum++) {
		// Check if book has any data; if not skip
		const bookArray = indexMap[bookNum];
		if (bookArray == undefined) { continue; }

		const bookName = BookOrder[bookNum] ?? "";
		// Setup output
		let output = "### " + bookName + "\n";
		output += "| Verse | Ref |\n";
		output += "| ---- | ---- |\n";
		// Var to count refs; only need to output an index if > 0
		let refCount = 0;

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
					// For first ref need to add the chap/verse to the table
					// Also only needed if chap > 0 since chap of 0 is a ref to whole book not a specific chapter/verse
					if (refNum === 0 && chapNum > 0) {
						output += "| " + chapNum;
						// Check if verse > 0 (0 means ref is for whole chapter or is for a verse in Jude which doesn't have chapters and chapters are handled as verses)
						if (verseNum > 0) {
							output += ":" + verseNum + " | ";
						} else {
							output += " | ";
						}
					} else {
						output += "| | ";
					}
					// Get link to ref
					const refPath = verseArray[refNum] ?? "";
					// Display text: the file name by default (last part of path
					// is the file name; subtract ".md" to get the title); the
					// full path minus ".md" when the user asked for it
					const refName = showFullPath
						? refPath.slice(0, -3)
						: (refPath.split("/").pop() ?? "").slice(0, -3);
					// Add link to output in form [[PATH|Name]]
					output += "[[" + refPath + "\\|" + refName + "]] |\n";
					// Inc refCount since we added a reference
					refCount++;
				}
			}
		}
		// If we had a reference then add table to what will be written to the indexFile
		if (refCount > 0) { indexFileContents += output; }
	}

	return indexFileContents;
}