import { describe, expect, it } from "vitest";
import { lookupBarcode } from "@/lib/food/barcode-adapter";

describe("lookupBarcode", () => {
  it("identifies a sample code without claiming a verified product", () => {
    const result = lookupBarcode("000000000104");
    expect(result?.verified).toBe(false);
    expect(result?.provider).toBe("fuelwell_seed");
    expect(result?.food.name).toBe("Chicken breast, grilled");
  });

  it("returns null for unknown or malformed barcodes", () => {
    expect(lookupBarcode("123")).toBeNull();
    expect(lookupBarcode("999999999999")).toBeNull();
  });
});
