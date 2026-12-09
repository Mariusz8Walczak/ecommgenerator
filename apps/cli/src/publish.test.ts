import { describe, expect, it } from "vitest";
import { publishPlan } from "./publish.js";

const base = { dir: "D:/shops/shop-x", owner: "octo", visibility: "public" as const, slug: "x", name: "X Shop", manifestHash: "a".repeat(64), rootFiles: ["README.md"], verifyOk: true };

describe("ecomm publish plan (FR-012-12, dry-run only)", () => {
  it("prints the gh/git commands, checks the repo does not exist first, public flag honoured", () => {
    const p = publishPlan(base);
    expect(p.repo).toBe("octo/shop-x");
    expect(p.blockers).toEqual([]);
    expect(p.commands[1]).toBe("gh repo view octo/shop-x --json name");
    expect(p.commands.some((c) => c.startsWith("gh repo create octo/shop-x --public --source D:/shops/shop-x"))).toBe(true);
    expect(p.warnings.some((w) => w.includes("LICENSE"))).toBe(true);
  });

  it("blocks on verify differences and invalid owners; dates the first commit with startDate", () => {
    const p = publishPlan({ ...base, owner: "bad owner", verifyOk: false, startDate: "2026-12-01", visibility: "private" });
    expect(p.blockers).toHaveLength(2);
    expect(p.commands.find((c) => c.includes("commit -m"))).toMatch(/^GIT_AUTHOR_DATE=2026-12-01T00:00:00Z GIT_COMMITTER_DATE=2026-12-01T00:00:00Z git/);
    expect(p.commands.some((c) => c.includes("--private"))).toBe(true);
  });
});
