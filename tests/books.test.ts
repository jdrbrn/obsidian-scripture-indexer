import { describe, expect, it } from "vitest";
import { BibleBooksNameTable, BookOrder } from "../src/books";

describe("BibleBooksNameTable", () => {
	it("maps every key to a book in BookOrder", () => {
		for (const book of BibleBooksNameTable.values()) {
			expect(BookOrder).toContain(book);
		}
	});

	it("maps canonical names to themselves and abbreviations to full names", () => {
		expect(BibleBooksNameTable.get("Genesis")).toBe("Genesis");
		expect(BibleBooksNameTable.get("Gen")).toBe("Genesis");
		expect(BibleBooksNameTable.get("Rev")).toBe("Revelation");
		expect(BibleBooksNameTable.get("Jude")).toBe("Jude");
		expect(BibleBooksNameTable.get("1 Sam")).toBe("1 Samuel");
	});
});

describe("BookOrder", () => {
	it("has the 66 books of the canon in order", () => {
		expect(BookOrder).toHaveLength(66);
		expect(BookOrder[0]).toBe("Genesis");
		expect(BookOrder[65]).toBe("Revelation");
		expect(BookOrder).toContain("Jude");
	});
});