export const BibleBooksNameTable = new Map([
	["Genesis", "Genesis"], ["Gen", "Genesis"],	["Gen.", "Genesis"], ["Ge", "Genesis"], ["Exodus", "Exodus"], ["Ex", "Exodus"], ["Ex.", "Exodus"],["Leviticus", "Leviticus"],
	["Lev", "Leviticus"], ["Lev.", "Leviticus"], ["Le", "Leviticus"], ["Numbers", "Numbers"], ["Num", "Numbers"], ["Num.", "Numbers"], ["Nu", "Numbers"],
	["Deuteronomy", "Deuteronomy"], ["Deut", "Deuteronomy"], ["Deut.", "Deuteronomy"], ["De", "Deuteronomy"], ["Joshua", "Joshua"], ["Josh","Joshua"], ["Josh.","Joshua"],
	["Jos", "Joshua"], ["Judges", "Judges"], ["Judg", "Judges"], ["Judg.", "Judges"], ["Jg", "Judges"], ["Ruth", "Ruth"], ["Ru", "Ruth"], ["1 Samuel", "1 Samuel"],
	["1 Sam", "1 Samuel"], ["1 Sam.", "1 Samuel"], ["1Sa", "1 Samuel"], ["2 Samuel","2 Samuel"], ["2 Sam", "2 Samuel"], ["2 Sam.", "2 Samuel"], ["2Sa", "2 Samuel"],
	["1 Kings", "1 Kings"], ["1 Ki", "1 Kings"], ["1 Ki.", "1 Kings"], ["1Ki", "1 Kings"], ["2 Kings", "2 Kings"], ["2 Ki", "2 Kings"], ["2 Ki.", "2 Kings"], ["2Ki", "2 Kings"],
	["1 Chronicles", "1 Chronicles"], ["1 Chron", "1 Chronicles"], ["1 Chron.", "1 Chronicles"], ["1Ch", "1 Chronicles"], ["2 Chronicles", "2 Chronicles"], ["2 Chron", "2 Chronicles"],
	["2 Chron.", "2 Chronicles"], ["2Ch", "2 Chronicles"], ["Ezra", "Ezra"], ["Ezr", "Ezra"], ["Nehemiah", "Nehemiah"], ["Neh", "Nehemiah"], ["Neh.", "Nehemiah"], ["Ne", "Nehemiah"],
	["Esther", "Esther"], ["Es", "Esther"], ["Job", "Job"], ["Psalms", "Psalms"], ["Psalm", "Psalms"], ["Ps", "Psalms"], ["Ps.", "Psalms"], ["Proverbs", "Proverbs"],
	["Prov", "Proverbs"], ["Prov.", "Proverbs"], ["Pr", "Proverbs"], ["Ecclesiastes", "Ecclesiastes"], ["Eccl", "Ecclesiastes"], ["Eccl.", "Ecclesiastes"], ["Ec", "Ecclesiastes"],
	["Song of Solomon", "Song of Solomon"], ["Song of Sol", "Song of Solomon"], ["Song of Sol.", "Song of Solomon"], ["Ca", "Song of Solomon"], ["Isaiah", "Isaiah"],
	["Isa", "Isaiah"], ["Isa.", "Isaiah"], ["Jeremiah", "Jeremiah"], ["Jer", "Jeremiah"], ["Jer.", "Jeremiah"], ["Lamentations", "Lamentations"], ["Lam", "Lamentations"],
	["Lam.", "Lamentations"], ["La", "Lamentations"], ["Ezekiel", "Ezekiel"], ["Ezek", "Ezekiel"], ["Ezek.", "Ezekiel"], ["Eze", "Ezekiel"], ["Daniel", "Daniel"], ["Dan", "Daniel"],
	["Dan.", "Daniel"], ["Da", "Daniel"], ["Hosea", "Hosea"], ["Hos", "Hosea"], ["Hos.", "Hosea"], ["Ho", "Hosea"], ["Joel", "Joel"], ["Joe", "Joel"], ["Amos", "Amos"], ["Am", "Amos"],
	["Obadiah", "Obadiah"], ["Obad", "Obadiah"], ["Obad.", "Obadiah"], ["Ob", "Obadiah"], ["Jonah", "Jonah"], ["Jon", "Jonah"], ["Micah", "Micah"], ["Mic", "Micah"], ["Mic.", "Micah"],
	["Nahum", "Nahum"], ["Nah", "Nahum"], ["Nah.", "Nahum"], ["Na", "Nahum"], ["Habakkuk", "Habakkuk"], ["Hab", "Habakkuk"], ["Hab.", "Habakkuk"], ["Zephaniah", "Zephaniah"],
	["Zeph", "Zephaniah"], ["Zeph.", "Zephaniah"], ["Zep", "Zephaniah"], ["Haggai", "Haggai"], ["Hag", "Haggai"], ["Hag.", "Haggai"], ["Zechariah", "Zechariah"], ["Zech", "Zechariah"],
	["Zech.", "Zechariah"], ["Zec", "Zechariah"], ["Malachi", "Malachi"], ["Mal", "Malachi"], ["Mal.", "Malachi"], ["Matthew", "Matthew"], ["Matt", "Matthew"], ["Matt.", "Matthew"],
	["Mt", "Matthew"], ["Mark", "Mark"], ["Mr", "Mark"], ["Luke", "Luke"], ["Lu", "Luke"], ["John", "John"], ["Joh", "John"], ["Acts", "Acts"], ["Ac", "Acts"], ["Romans", "Romans"],
	["Rom", "Romans"], ["Rom.", "Romans"], ["Ro", "Romans"], ["1 Corinthians", "1 Corinthians"], ["1 Cor", "1 Corinthians"], ["1 Cor.", "1 Corinthians"], ["1Co", "1 Corinthians"],
	["2 Corinthians", "2 Corinthians"], ["2 Cor", "2 Corinthians"], ["2 Cor.", "2 Corinthians"], ["2Co", "2 Corinthians"], ["Galatians", "Galatians"], ["Gal", "Galatians"],
	["Gal.", "Galatians"], ["Ga", "Galatians"], ["Ephesians", "Ephesians"], ["Eph", "Ephesians"], ["Eph.", "Ephesians"], ["Philippians", "Philippians"], ["Phil", "Philippians"],
	["Phil.", "Philippians"], ["Php", "Philippians"], ["Colossians", "Colossians"], ["Col", "Colossians"], ["Col.", "Colossians"], ["1 Thessalonians", "1 Thessalonians"],
	["1 Thess", "1 Thessalonians"], ["1 Thess.", "1 Thessalonians"], ["1Th", "1 Thessalonians"], ["2 Thessalonians", "2 Thessalonians"], ["2 Thess", "2 Thessalonians"],
	["2 Thess.", "2 Thessalonians"], ["2Th", "2 Thessalonians"], ["1 Timothy", "1 Timothy"], ["1 Tim", "1 Timothy"], ["1 Tim.", "1 Timothy"], ["1Ti", "1 Timothy"],
	["2 Timothy", "2 Timothy"], ["2 Tim", "2 Timothy"], ["2 Tim.", "2 Timothy"], ["2Ti", "2 Timothy"], ["Titus", "Titus"], ["Tit", "Titus"], ["Philemon", "Philemon"],
	["Philem", "Philemon"], ["Philem.", "Philemon"], ["Phm", "Philemon"], ["Hebrews", "Hebrews"], ["Heb", "Hebrews"], ["Heb.", "Hebrews"], ["James", "James"], ["Jas", "James"],
	["Jas.", "James"], ["1 Peter", "1 Peter"], ["1 Pet", "1 Peter"], ["1 Pet.", "1 Peter"], ["1Pe", "1 Peter"], ["2 Peter", "2 Peter"], ["2 Pet", "2 Peter"], ["2 Pet.", "2 Peter"],
	["2Pe", "2 Peter"], ["1 John", "1 John"], ["1Jo", "1 John"], ["2 John", "2 John"], ["2Jo", "2 John"], ["3 John", "3 John"], ["3Jo", "3 John"], ["Jude", "Jude"],
	["Revelation", "Revelation"], ["Rev", "Revelation"], ["Rev.", "Revelation"], ["Re", "Revelation"],
	// Glued (spaceless) forms of the numbered books, so "1Samuel"/"2Sam"/"1John"-style
	// spellings resolve to the same books as their spaced counterparts. The short
	// glued abbreviations (1Sa, 1Ki, 1Ch, 1Co, 1Th, 1Ti, 1Pe, 1Jo, ...) already exist.
	["1Sam", "1 Samuel"], ["1Samuel", "1 Samuel"], ["2Sam", "2 Samuel"], ["2Samuel", "2 Samuel"],
	["1Kings", "1 Kings"], ["2Kings", "2 Kings"],
	["1Chron", "1 Chronicles"], ["1Chronicles", "1 Chronicles"], ["2Chron", "2 Chronicles"], ["2Chronicles", "2 Chronicles"],
	["1Cor", "1 Corinthians"], ["1Corinthians", "1 Corinthians"], ["2Cor", "2 Corinthians"], ["2Corinthians", "2 Corinthians"],
	["1Thess", "1 Thessalonians"], ["1Thessalonians", "1 Thessalonians"], ["2Thess", "2 Thessalonians"], ["2Thessalonians", "2 Thessalonians"],
	["1Tim", "1 Timothy"], ["1Timothy", "1 Timothy"], ["2Tim", "2 Timothy"], ["2Timothy", "2 Timothy"],
	["1Pet", "1 Peter"], ["1Peter", "1 Peter"], ["2Pet", "2 Peter"], ["2Peter", "2 Peter"],
	["1John", "1 John"], ["2John", "2 John"], ["3John", "3 John"]
]);

export const BookOrder = ["Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth", "1 Samuel", "2 Samuel", "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles",
	"Ezra", "Nehemiah", "Esther", "Job", "Psalms", "Proverbs", "Ecclesiastes", "Song of Solomon", "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos",
	"Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi", "Matthew", "Mark", "Luke", "John", "Acts", "Romans", "1 Corinthians", "2 Corinthians",
	"Galatians", "Ephesians", "Philippians", "Colossians", "1 Thessalonians", "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus", "Philemon", "Hebrews", "James", "1 Peter", "2 Peter",
	"1 John", "2 John", "3 John", "Jude", "Revelation"];

// Largest chapter/verse numbers the supported canon contains: Psalms has 150
// chapters and the longest chapter, Psalm 119, has 176 verses. These caps are
// the garbage boundary for scraping and for sanitizing persisted index data -
// numbers beyond them are typos or absorbed digits, never real scripture. If
// the canon table ever widens, revisit these caps in the same change.
export const MAX_CHAPTER = 150;
export const MAX_VERSE = 176;