import { describe, expect, it } from "vitest";
import { inpostQuery, mapInpostResponse, pointsUrl } from "../backend/src/lib/inpost";

describe("InPost points", () => {
  it("builds queries for code, postcode and city", () => {
    expect(inpostQuery("  ")).toBeNull();
    expect(inpostQuery("kra01a")).toMatchObject({ name: "KRA01A", type: "parcel_locker" });
    expect(inpostQuery("30001")).toMatchObject({ relative_post_code: "30-001", max_distance: "10000" });
    expect(inpostQuery("bielsko-biała")).toMatchObject({ city: "Bielsko-Biała", sort_by: "name" });
  });

  it("maps items and skips non-operating points", () => {
    const pts = mapInpostResponse({
      items: [
        { name: "KRA01A", status: "Operating", display_name: "InPost Paczkomat KRA01A", location_247: true,
          address_details: { street: "Długa", building_number: "1", post_code: "30-001", city: "Kraków" }, location_description: "Przy sklepie" },
        { name: "KRA02B", status: "NonOperating" },
        { name: "KRA03C", address: { line1: "Krótka 2" } },
      ],
    });
    expect(pts).toEqual([
      { id: "KRA01A", name: "Paczkomat KRA01A", street: "Długa 1", postcode: "30-001", city: "Kraków", open_247: true, description: "Przy sklepie" },
      { id: "KRA03C", name: "Paczkomat KRA03C", street: "Krótka 2", postcode: "", city: "", open_247: false },
    ]);
    expect(() => mapInpostResponse({})).toThrow();
  });

  it("picks the API host", () => {
    expect(pointsUrl({})).toBe("https://api-shipx-pl.easypack24.net/v1/points");
    expect(pointsUrl({ INPOST_SANDBOX: "1" })).toContain("sandbox");
    expect(pointsUrl({ INPOST_POINTS_API: "http://localhost:1/p" })).toBe("http://localhost:1/p");
  });
});
