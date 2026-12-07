import { describe, it, expect } from "vitest";
import { formatDate, getMaxRequestedDate, getToday } from "./flowerOrderDate";

// Fiksni datumi so tu dovoljeni, ker funkcije "danes" dobijo kot parameter.

describe("getToday", () => {
  it("vrne datum v obliki YYYY-MM-DD", () => {
    expect(getToday(new Date("2026-12-07T10:00:00Z"))).toBe("2026-12-07");
  });

  it("upošteva časovni pas Europe/Ljubljana", () => {
    expect(getToday(new Date("2026-12-07T23:30:00Z"))).toBe("2026-12-08");
  });
});

describe("getMaxRequestedDate", () => {
  it.each([
    ["2026-12-07", "2027-01-07", "prelom leta"],
    ["2027-01-31", "2027-02-28", "31. januar v neprestopnem letu"],
    ["2028-01-31", "2028-02-29", "31. januar v prestopnem letu"],
    ["2026-03-31", "2026-04-30", "31. marec"],
    ["2026-05-15", "2026-06-15", "navaden dan"],
  ])("iz %s vrne %s (%s)", (today, expected) => {
    expect(getMaxRequestedDate(today)).toBe(expected);
  });
});

describe("formatDate", () => {
  it("oblikuje datum YYYY-MM-DD", () => {
    expect(formatDate("2026-12-24")).toBe("24. 12. 2026");
  });

  it("oblikuje ISO niz brez zamika zaradi časovnega pasu", () => {
    expect(formatDate("2027-01-07T00:00:00.000Z")).toBe("7. 1. 2027");
  });

  it("neveljaven niz vrne nespremenjen", () => {
    expect(formatDate("jutri")).toBe("jutri");
  });
});
