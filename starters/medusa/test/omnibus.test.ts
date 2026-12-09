import { describe, expect, it } from "vitest";
import { DAY_MS, lowestPriceBeforeCurrent, normalizeHistory, prunable, shouldRecord } from "../backend/src/lib/omnibus";

const t0 = Date.UTC(2026, 10, 1);
const day = (n: number) => t0 + n * DAY_MS;

describe("lowestPriceBeforeCurrent (Omnibus, 30 days)", () => {
  it("is null for a single price (nothing before the current price)", () => {
    expect(lowestPriceBeforeCurrent([{ at: day(0), amount: 249000 }])).toBeNull();
  });

  it("mirrors the Woo demo: 2490 -> 2290 -> 2490 -> sale 1990 gives 2290", () => {
    const h = [
      { at: day(0), amount: 249000 },
      { at: day(1), amount: 229000 },
      { at: day(2), amount: 249000 },
      { at: day(3), amount: 199000 },
    ];
    expect(lowestPriceBeforeCurrent(h)).toBe(229000);
  });

  it("ignores prices that ended before the 30-day window", () => {
    const h = [
      { at: day(0), amount: 100000 }, // ended day 10, window starts day 20
      { at: day(10), amount: 150000 },
      { at: day(50), amount: 120000 },
    ];
    expect(lowestPriceBeforeCurrent(h)).toBe(150000);
  });

  it("counts a price that started before the window but was still in effect inside it", () => {
    const h = [
      { at: day(0), amount: 90000 }, // in effect until day 45, window = day 15..45
      { at: day(45), amount: 120000 },
    ];
    expect(lowestPriceBeforeCurrent(h)).toBe(90000);
  });

  it("is order-independent and merges repeated snapshots", () => {
    const h = [
      { at: day(3), amount: 199000 },
      { at: day(0), amount: 249000 },
      { at: day(1), amount: 249000 },
    ];
    expect(normalizeHistory(h)).toEqual([{ at: day(0), amount: 249000 }, { at: day(3), amount: 199000 }]);
    expect(lowestPriceBeforeCurrent(h)).toBe(249000);
  });

  it("a price that ends exactly at the window start is outside", () => {
    expect(lowestPriceBeforeCurrent([{ at: day(0), amount: 1 }, { at: day(10), amount: 5 }, { at: day(40), amount: 3 }])).toBe(5);
  });
});

describe("shouldRecord / prunable", () => {
  it("records only changes", () => {
    expect(shouldRecord([], 100)).toBe(true);
    expect(shouldRecord([{ at: day(0), amount: 100 }], 100)).toBe(false);
    expect(shouldRecord([{ at: day(0), amount: 100 }], 90)).toBe(true);
  });

  it("prunes only snapshots that ended before retention, never the current price", () => {
    const h = [
      { at: day(0), amount: 1, id: "a" },
      { at: day(5), amount: 2, id: "b" },
      { at: day(200), amount: 3, id: "c" },
    ];
    expect(prunable(h, day(210), 90).map((x) => x.id)).toEqual(["a"]);
    expect(prunable([{ at: day(0), amount: 1, id: "x" }], day(1000), 90)).toEqual([]);
  });
});
