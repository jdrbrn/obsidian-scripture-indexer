import { describe, expect, it } from "vitest";
import { addRef, removeReferences, sanitizeIndexMap, type ScriptureIndexMap } from "../src/index";

describe("addRef", () => {
	it("creates the nested structure and stores the ref", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 3, 16, "notes/a.md");
		expect(indexMap[0]?.[3]?.[16]).toEqual(["notes/a.md"]);
	});

	it("uses the canon order for the book index", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Revelation", 3, 16, "notes/a.md");
		expect(indexMap).toHaveLength(66);
		expect(indexMap[65]?.[3]?.[16]).toEqual(["notes/a.md"]);
	});

	it("does not add the same ref path twice", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 3, 16, "notes/a.md");
		addRef(indexMap, "Genesis", 3, 16, "notes/a.md");
		expect(indexMap[0]?.[3]?.[16]).toEqual(["notes/a.md"]);
	});

	it("keeps distinct refs in insertion order", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 3, 16, "notes/a.md");
		addRef(indexMap, "Genesis", 3, 16, "notes/b.md");
		expect(indexMap[0]?.[3]?.[16]).toEqual(["notes/a.md", "notes/b.md"]);
	});

	it("supports chapter-only (verse 0) and whole-book (chapter 0) refs", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Jude", 16, 0, "notes/jude.md");
		addRef(indexMap, "Genesis", 0, 0, "notes/genesis.md");
		expect(indexMap[64]?.[16]?.[0]).toEqual(["notes/jude.md"]);
		expect(indexMap[0]?.[0]?.[0]).toEqual(["notes/genesis.md"]);
	});

	it("drops refs with a NaN chapter or verse", () => {
		// The parser can emit NaN refs when a match absorbs garbage; a NaN
		// index would become a named property invisible to the renderer and
		// to removeReferences, so the index layer refuses them outright
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 1, NaN, "notes/a.md");
		addRef(indexMap, "Genesis", NaN, 3, "notes/b.md");
		expect(indexMap).toHaveLength(0);
		// Valid refs still land normally afterwards
		addRef(indexMap, "Genesis", 1, 2, "notes/c.md");
		expect(indexMap[0]?.[1]?.[2]).toEqual(["notes/c.md"]);
	});
});

describe("sanitizeIndexMap", () => {
	// Persisted data (data.json) is user-editable and syncs across devices;
	// sanitize drops anything the scraper could never produce so the renderer,
	// removeReferences, and settings serialization cannot trip on it.
	// Dirty levels are rebuilt into fresh arrays, so results are read through
	// the returned map

	it("keeps a valid map unchanged", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 3, 16, "notes/a.md");
		addRef(indexMap, "Jude", 16, 0, "notes/jude.md");
		const sanitized = sanitizeIndexMap(indexMap);
		// Nothing to drop - the map keeps its identity
		expect(sanitized).toBe(indexMap);
		expect(sanitized[0]?.[3]?.[16]).toEqual(["notes/a.md"]);
		expect(sanitized[64]?.[16]?.[0]).toEqual(["notes/jude.md"]);
	});

	it("drops book, chapter, and verse indices beyond the canon bounds", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 3, 16, "notes/a.md");
		// Garbage indices as corrupt or outdated persisted data could carry
		const rawMap = indexMap as unknown as unknown[];
		rawMap[70] = [["outside the canon"]];
		(indexMap[0] as unknown[])[151] = [["over the chapter cap"]];
		((indexMap[0] as unknown[])[3] as unknown[])[177] = [["over the verse cap"]];
		const sanitized = sanitizeIndexMap(indexMap) as unknown as unknown[];
		expect(sanitized[70]).toBeUndefined();
		expect(sanitized).toHaveLength(1);
		const genesis = sanitized[0] as unknown[];
		expect(genesis[151]).toBeUndefined();
		expect(genesis).toHaveLength(4);
		const chapter3 = genesis[3] as unknown[];
		expect(chapter3[177]).toBeUndefined();
		expect(chapter3).toHaveLength(17);
		expect(chapter3[16]).toEqual(["notes/a.md"]);
	});

	it("drops non-string refs and non-array levels", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 3, 16, "notes/a.md");
		const verse = indexMap[0]?.[3]?.[16] as unknown[];
		verse.push(42, null, "notes/b.md");
		const rawMap = indexMap as unknown as unknown[];
		rawMap[1] = "not an array";
		const sanitized = sanitizeIndexMap(indexMap) as unknown as unknown[];
		// The root level is dirty (the garbage book slot), so read through the
		// returned map
		expect(sanitized[1]).toBeUndefined();
		expect(sanitized).toHaveLength(1);
		// Kept refs close up - positions in a ref list carry no meaning
		const cleanedVerse = ((sanitized[0] as unknown[])[3] as unknown[])[16] as unknown[];
		expect(cleanedVerse).toEqual(["notes/a.md", "notes/b.md"]);
	});

	it("cleans a huge sparse level without walking its length", () => {
		// A garbage key far beyond any cap is a named property (beyond 2^32-2),
		// which a length reset cannot clear - the level is rebuilt around it.
		// The walk visits only set keys, so cleaning never iterates the length
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 3, 16, "notes/a.md");
		const genesis = indexMap[0] as unknown[];
		genesis[1e20] = [["garbage"]];
		const sanitized = sanitizeIndexMap(indexMap) as unknown as unknown[];
		const cleanedGenesis = sanitized[0] as unknown[];
		expect(cleanedGenesis[1e20]).toBeUndefined();
		expect(cleanedGenesis).toHaveLength(4);
		// The dirty level was replaced, not trimmed in place
		expect(cleanedGenesis).not.toBe(genesis);
	});
});

describe("removeReferences", () => {
	it("removes the ref from every verse it appears in", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 3, 16, "notes/a.md");
		addRef(indexMap, "Genesis", 4, 1, "notes/a.md");
		addRef(indexMap, "Exodus", 2, 3, "notes/a.md");
		removeReferences(indexMap, "notes/a.md");
		expect(indexMap[0]?.[3]?.[16]).toEqual([]);
		expect(indexMap[0]?.[4]?.[1]).toEqual([]);
		expect(indexMap[1]?.[2]?.[3]).toEqual([]);
	});

	it("leaves other refs untouched", () => {
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Genesis", 3, 16, "notes/a.md");
		addRef(indexMap, "Genesis", 3, 16, "notes/b.md");
		removeReferences(indexMap, "notes/a.md");
		expect(indexMap[0]?.[3]?.[16]).toEqual(["notes/b.md"]);
	});

	it("survives sparse (holey) index maps", () => {
		// A holey map (book 0 never written) must not throw
		const indexMap: ScriptureIndexMap = [];
		addRef(indexMap, "Exodus", 2, 3, "notes/a.md");
		expect(() => removeReferences(indexMap, "notes/missing.md")).not.toThrow();
		expect(indexMap[1]?.[2]?.[3]).toEqual(["notes/a.md"]);
		removeReferences(indexMap, "notes/a.md");
		expect(indexMap[1]?.[2]?.[3]).toEqual([]);
	});
});