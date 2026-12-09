import { describe, expect, it } from "vitest";
import { depositTotal, planDepositLine, variantDeposit, type CartLine } from "../backend/src/lib/deposit";
import { fromMinor, parseMinor, toMinor } from "../backend/src/lib/money";

const item = (id: string, quantity: number, deposit?: unknown): CartLine => ({
  id,
  quantity,
  unitPriceMinor: 1900,
  variantMetadata: deposit === undefined ? {} : { ecomm_deposit: deposit },
});
const depositLine = (id: string, minor: number, quantity = 1): CartLine => ({
  id,
  quantity,
  unitPriceMinor: minor,
  metadata: { ecomm_kind: "deposit" },
});

describe("money", () => {
  it("converts major <-> minor without float drift", () => {
    expect(toMinor("19.99")).toBe(1999);
    expect(toMinor(19.99)).toBe(1999);
    expect(toMinor(0.1 + 0.2)).toBe(30);
    expect(toMinor("2490")).toBe(249000);
    expect(toMinor({ numeric: 1.005 })).toBe(101);
    expect(fromMinor(1999)).toBe(19.99);
    expect(() => toMinor("abc")).toThrow();
  });

  it("parses ecomm_* minor metadata strictly", () => {
    expect(parseMinor(100)).toBe(100);
    expect(parseMinor(" 50 ")).toBe(50);
    expect(parseMinor("1.00")).toBeNull();
    expect(parseMinor(-1)).toBeNull();
    expect(parseMinor(null)).toBeNull();
  });
});

describe("deposit", () => {
  it("sums deposit x quantity, ignoring invalid metadata and the deposit line itself", () => {
    expect(variantDeposit({ ecomm_deposit: "100" })).toBe(100);
    expect(depositTotal([item("a", 3, 100), item("b", 1, 50), item("c", 2), item("d", 1, "1.00"), depositLine("z", 999)])).toBe(350);
  });

  it("plans create / none / update / delete", () => {
    expect(planDepositLine([item("a", 2, 100)])).toEqual({ action: "create", amount: 200, remove: [] });
    expect(planDepositLine([item("a", 2, 100), depositLine("z", 200)])).toEqual({ action: "none" });
    expect(planDepositLine([item("a", 3, 100), depositLine("z", 200)])).toEqual({ action: "update", id: "z", amount: 300, remove: [] });
    expect(planDepositLine([item("a", 2, 100), depositLine("z", 200, 4)])).toEqual({ action: "update", id: "z", amount: 200, remove: [] });
    expect(planDepositLine([item("a", 1)])).toEqual({ action: "none" });
    expect(planDepositLine([item("a", 1), depositLine("z", 200)])).toEqual({ action: "delete", remove: ["z"] });
    expect(planDepositLine([item("a", 1, 100), depositLine("y", 100), depositLine("z", 100)])).toEqual({ action: "update", id: "y", amount: 100, remove: ["z"] });
  });
});
