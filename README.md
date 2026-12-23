# Scripture Indexer

Scrapes your notes for Bible references and indexes them into a single note.

Requires Obsidian 1.13.0 or later.

Indexing removes old/dead references automatically. If enabled, indexing runs automatically on save, and the index is cleaned up on deletion and rename.

The index file is shown in reading view by default: the plugin switches it to reading view when it is opened or updated. This can be turned off in the plugin settings.

## Reference formats

References are indexed when they match one of these supported forms. `Book` can be a book's full name, an abbreviation, or a dotted abbreviation (`Genesis`, `Gen`, `Gen.`), and case is ignored. The chapter/verse delimiter defaults to `:` and can be changed in settings.

- `Gen 3:16` - a single verse
- `Gen 3:16-20` - a verse range, expanded to each verse
- `Gen 3:16,20` - multiple verses in the same chapter (a space after the comma is optional: `Gen 3:16, 20`)
- `Gen 3:16; 2:5` - a continuation in the same book (a chapter-only continuation like `Gen 3:16; 4` works too; the space after the `;` is optional: `Gen 3:16;2:5`)
- `Gen 3:16; Ex 2:2` - references to multiple books
- `Gen 3` - a chapter-only reference
- `Gen 4-6` - a chapter range, expanded to each chapter
- `Gen 3,4` - multiple chapters (a space after the comma is optional: `Gen 3, 4`)
- `Gen 3; 4` - a chapter-only continuation; chains like `Gen 3; 4; 5` work too
- `Jude 3` - a book without chapters; its verse number is indexed as a chapter
- `Jude 3-6` - a verse range in a book without chapters, expanded to each verse (essentially Jude 1:3-6)

A range dash must be written without spaces around it - for verses (`Gen 3:16-20`), chapters (`Gen 4-6`), and continuations (`Gen 3:16; 4-6`) alike. A dash surrounded by spaces is treated as prose, not as a range: `Gen 3:16 - 20 kings reigned` indexes only `Gen 3:16`, and `Gen 3 - 20 kings reigned` indexes only `Gen 3`.

A verse number can carry a single alphabetic-character suffix, upper- or lowercase (`Gen 3:25a`, `Gen 3:25C`); the suffix is stripped and the whole verse is indexed. Suffixes work at range bounds and in verse lists too: `Gen 3:25b-30a` indexes verses 25-30.

Numbers beyond the canon maximum - 150 chapters (Psalms), 176 verses (Psalm 119) - are treated as garbage and ignored. A range whose upper bound is over the cap still indexes its lower bound when that bound is valid: `Gen 1:1-300` indexes only `Gen 1:1`, while `Gen 1:300-400` indexes nothing.

Separate references with `;` (the following space is optional) or a line break - a single space between references is not a separator.

Example: `Gen 1:1,2,3-5; 2:1; Ex 1:1`

### Non-standard input

References separated in any other way - a bare space, or a comma placed before a book name (e.g. `Gen 2:1, 2 John 2:2`) - are non-standard. The indexer can produce unintended results for these: a real reference may be missed, or an extraneous or incorrect reference may be indexed.

## Commands

| Command | Description |
| --- | --- |
| Index all files | Indexes all markdown files in the vault |
| Index this file | Indexes the currently active note |
| Reset index | Resets the index |

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| Index file path | `Index.md` | Where the index is written; excluded from indexing. Type a path, or use Browse to pick an existing file |
| Show full file path in index | off | Show each reference's full path (minus `.md`) as the link text in the index instead of just the file name |
| Show index in reading view | on | Open the index file in reading view when it is opened or updated |
| Chapter and verse delimiter | `:` | Character separating chapters and verses (`:`, `#`, `.`); changing it offers to reset/reindex |
| Enable automatic indexing | on | Update the index when files are saved, renamed, moved, or deleted |
| Automatic indexing delay | 3 seconds | Wait after editing a file before indexing it; only used when automatic indexing is enabled |
| Paths to exclude from indexing | (empty) | Files and/or folders excluded from indexing when automatic indexing is enabled; type a path, or use Browse to pick one |

The delay and the excluded paths live on the **Automatic indexing settings** sub-page; its entry appears only while automatic indexing is enabled.

## AI Assistance

Parts of this codebase were written with the help of AI tools. AI is used as a development aid - for drafting, refactoring, research, and debugging - alongside hand-written code and human review.

- The author reviews, tests, and maintains all code, and is responsible for it.
- Commits materially assisted by AI note it with an `Assisted-by: <Harness> (<Model>)` trailer in the commit message (e.g. `Assisted-by: OpenCode (Qwen4-35B-A3B)`).
