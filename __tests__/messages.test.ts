import { importSummary } from "@/messages";

describe("importSummary", () => {
  it("uses the singular for one account", () => {
    expect(importSummary(1, 0)).toBe("1 account imported");
  });

  it("uses the plural for several accounts", () => {
    expect(importSummary(3, 0)).toBe("3 accounts imported");
  });

  it("adds skipped duplicates in the plural", () => {
    expect(importSummary(3, 2)).toBe("3 accounts imported, 2 duplicates skipped");
  });

  it("adds a single skipped duplicate in the singular", () => {
    expect(importSummary(1, 1)).toBe("1 account imported, 1 duplicate skipped");
  });

  it("reports nothing new when everything was skipped", () => {
    expect(importSummary(0, 2)).toBe("No new accounts. 2 duplicates skipped");
    expect(importSummary(0, 1)).toBe("No new accounts. 1 duplicate skipped");
  });

  it("reports nothing new for an empty result", () => {
    expect(importSummary(0, 0)).toBe("No new accounts.");
  });
});