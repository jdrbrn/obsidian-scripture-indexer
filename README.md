# Obsidian Scripture Indexer

Scrapes your notes to find references to Scriptures and then indexes them.

When indexing files it will automatically get rid of old/dead indexes. If enabled it will index automatically on save, and automatically clean the index on deletion and renaming.

References should be cited in the form Book Chapter:Verse or Chapter.Verse
An interval of verses can be cited with a hyphen.<br>
Multiple verses or intervals in the same chapter can be seperated by a comma.<br>
Different chapters or books need to be seperated with a semicolon.<br>
Example: Gen 1:1,2,3-5; 2:1; Ex 1:1<br>

## Commands
Reset index - Resets the index

Index all files - Indexes all markdown files in the vault

Index this file - Indexes the currently active note

## Settings
Index file path - What file to write the index to  (Index.md by default)<br>
Index file path is excluded from automatic indexing if enabled.

Chapter and verse delimiter - What character you use to seperate chapters and verse in your notes (Defaults to ':')

Enable automatic indexing - Toggles if index should be automatically updated when files changes are detected (Enabled by default)

Automatic indexing delay - How long to wait after to make sure a file is done being edited before indexing it (3 Seconds by default)

Paths to exclude from indexing - Files and/or folders that should not be automatically indexed

## AI Assistance

Parts of this codebase were written with the help of AI tools. AI is used as a development aid - for drafting, refactoring, research, and debugging - alongside hand-written code and human review.

- The author reviews, tests, and maintains all code, and is responsible for it.
- Commits materially assisted by AI note it with an `Assisted-by:` trailer in the commit message.