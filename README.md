# Obsidian Scripture Indexer

Scrapes your notes to find references to Scriptures and then indexes them.

When indexing files it will automatically get rid of old/dead indexes. If enabled it will index automatically on save, and automatically clean the index on deletion and renaming.

## Reference formats

References are indexed when they match one of these supported forms. `Book` can be a book's full name, an abbreviation, or a dotted abbreviation (`Genesis`, `Gen`, `Gen.`), and case is ignored. The chapter/verse delimiter defaults to `:` and can be changed in settings.

- `Gen 3:16` - a single verse
- `Gen 3:16-20` - a verse range, expanded to each verse
- `Gen 3:16,20` - multiple verses in the same chapter (a space after the comma is optional: `Gen 3:16, 20`)
- `Gen 3:16; 2:5` - a continuation in the same book (a chapter-only continuation like `Gen 3:16; 4` works too; the space after the `;` is optional: `Gen 3:16;2:5`)
- `Gen 3:16; Ex 2:2` - references to multiple books
- `Gen 3` - a chapter-only reference
- `Jude 3` - a book without chapters; its verse number is indexed as a chapter

A range dash must be written without spaces around it (`Gen 3:16-20`; likewise for chapter intervals like `Gen 3:16; 4-6`). A dash surrounded by spaces is treated as prose, not as a range: `Gen 3:16 - 20 kings reigned` indexes only `Gen 3:16`.

A verse number can carry a single alphabetic-character suffix, upper- or lowercase (`Gen 3:25a`, `Gen 3:25C`); the suffix is stripped and the whole verse is indexed. Suffixes work at range bounds and in verse lists too: `Gen 3:25b-30a` indexes verses 25-30.

Separate references with `;` (the following space is optional) or a line break - a single space between references is not a separator.

References separated in any other way - a bare space, or a comma placed before a book name (e.g. `Gen 2:1, 2 John 2:2`) - are non-standard. The indexer can produce unintended results for these: a real reference may be missed, or an extraneous or incorrect reference may be indexed.

Example: `Gen 1:1,2,3-5; 2:1; Ex 1:1`

## Commands
Reset index - Resets the index

Index all files - Indexes all markdown files in the vault

Index this file - Indexes the currently active note

## Settings
Index file path - What file to write the index to  (Index.md by default)<br>
Index file path is excluded from automatic indexing if enabled.

Chapter and verse delimiter - What character you use to separate chapters and verses in your notes (Defaults to ':')

Enable automatic indexing - Toggles if index should be automatically updated when files changes are detected (Enabled by default)

Automatic indexing delay - How long to wait to make sure a file is done being edited before indexing it (3 Seconds by default)

Paths to exclude from indexing - Files and/or folders that should not be automatically indexed

## AI Assistance

Parts of this codebase were written with the help of AI tools. AI is used as a development aid - for drafting, refactoring, research, and debugging - alongside hand-written code and human review.

- The author reviews, tests, and maintains all code, and is responsible for it.
- Commits materially assisted by AI note it with an `Assisted-by:` trailer in the commit message.