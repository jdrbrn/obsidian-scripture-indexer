import { describe, expect, it } from "vitest";
import { addRef, removeReferences, type ScriptureIndexMap } from "../src/index";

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