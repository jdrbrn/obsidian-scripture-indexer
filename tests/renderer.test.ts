import { describe, expect, it } from "vitest";
import { addRef, type ScriptureIndexMap } from "../src/index";
import { renderIndex } from "../src/renderer";

describe("renderIndex", () => {
	it("renders only the header for an empty index", () => {
		expect(renderIndex([])).toBe("File is automatically generated and any changes will be overwritten\n");
	});

	it("renders a verse ref as a table row with a wikilink", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 3, 16, "Notes/faith.md");
		const output = renderIndex(indexMap);
		expect(output).toContain("### Genesis\n");
		// The wikilink target keeps the full path (including the .md extension),
		// while the display name is the file name without the extension
		expect(output).toContain("| 3:16 | [[Notes/faith.md\\|faith]] |\n");
	});

	it("renders a chapter-only ref with the chapter number and no verse", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 3, 0, "Notes/faith.md");
		expect(renderIndex(indexMap)).toContain("| 3 | [[Notes/faith.md\\|faith]] |\n");
	});

	it("renders a whole-book ref (chapter 0) without a verse label", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 0, 0, "Notes/faith.md");
		expect(renderIndex(indexMap)).toContain("| | [[Notes/faith.md\\|faith]] |\n");
	});

	it("renders the ref name from the file name without the extension", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 1, 1, "folder/sub/My Note.md");
		expect(renderIndex(indexMap)).toContain("[[folder/sub/My Note.md\\|My Note]]");
	});

	it("shows the full path as the display text when full paths are on", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 1, 1, "folder/sub/My Note.md");
		// The link target is unchanged; only the display text becomes the full
		// path (minus the .md extension)
		expect(renderIndex(indexMap, true)).toContain("[[folder/sub/My Note.md\\|folder/sub/My Note]]");
	});

	it("keeps the file name as the display text when full paths are off", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 1, 1, "folder/sub/My Note.md");
		expect(renderIndex(indexMap, false)).toContain("[[folder/sub/My Note.md\\|My Note]]");
	});

	it("orders books by canon and only emits tables that have refs", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Revelation", 3, 16, "Notes/z.md");
		addRef(indexMap, "Genesis", 3, 16, "Notes/a.md");
		const output = renderIndex(indexMap);
		expect(output.indexOf("### Genesis")).toBeLessThan(output.indexOf("### Revelation"));
		expect(output).not.toContain("### Exodus");
	});

	it("renders Jude chapter refs as verse rows", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Jude", 16, 0, "Notes/jude.md");
		expect(renderIndex(indexMap)).toContain("| 16 | [[Notes/jude.md\\|jude]] |\n");
	});

	it("renders multiple refs in the same verse as consecutive rows", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 3, 16, "Notes/a.md");
		addRef(indexMap, "Genesis", 3, 16, "Notes/b.md");
		const output = renderIndex(indexMap);
		expect(output).toContain("| 3:16 | [[Notes/a.md\\|a]] |\n| | [[Notes/b.md\\|b]] |\n");
	});
});