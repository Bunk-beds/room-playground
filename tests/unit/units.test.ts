import { describe, expect, it } from "vitest";
import { displayToMm, formatArea, formatDimension } from "@/engine/units";

describe("unit conversion", () => {
  it("converts mm to and from centimetres", () => {
    expect(displayToMm(123.4, "cm")).toBe(1234);
  });

  it("converts mm to and from metres", () => {
    expect(displayToMm(2.5, "m")).toBe(2500);
  });

  it("converts mm to inches and rounds to integer mm", () => {
    expect(displayToMm(10, "ft_in")).toBe(254);
    expect(displayToMm(1.234, "cm")).toBe(12); // rounds to integer mm
  });
});

describe("formatDimension", () => {
  it("formats centimetres", () => {
    expect(formatDimension(1230, "cm")).toBe("123 cm");
  });

  it("formats metres with two decimals", () => {
    expect(formatDimension(2500, "m")).toBe("2.50 m");
  });

  it("formats feet and inches", () => {
    expect(formatDimension(1828, "ft_in")).toBe("6′");
    expect(formatDimension(1524, "ft_in")).toBe("5′");
    expect(formatDimension(1600, "ft_in")).toBe("5′ 3″");
  });

  it("drops the inch mark for whole feet", () => {
    expect(formatDimension(304.8, "ft_in")).toBe("1′");
  });
});

describe("formatArea", () => {
  it("formats square metres with one decimal", () => {
    expect(formatArea("m", 12_000_000)).toBe("12.0 m²");
    expect(formatArea("cm", 1_234_567)).toBe("1.2 m²");
  });

  it("formats square feet for ft_in", () => {
    expect(formatArea("ft_in", 929_030.4)).toBe("10.0 ft²");
  });

  it("renders zero area", () => {
    expect(formatArea("m", 0)).toBe("0.0 m²");
  });
});
