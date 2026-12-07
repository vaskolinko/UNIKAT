import { describe, it, expect } from "vitest";
import {
  getMaxRequestedDate,
  getTodayInLjubljana,
  isRequestedDateInRange,
  isValidDateString,
} from "../src/utils/flowerOrderDate.js";

// Fiksni datumi so tu dovoljeni, ker funkcije "danes" dobijo kot parameter.

describe("getTodayInLjubljana", () => {
  it("vrne datum v obliki YYYY-MM-DD", () => {
    expect(getTodayInLjubljana(new Date("2026-12-07T10:00:00Z"))).toBe("2026-12-07");
  });

  it("upošteva časovni pas: 23.30 UTC je v Ljubljani že naslednji dan", () => {
    expect(getTodayInLjubljana(new Date("2026-12-07T23:30:00Z"))).toBe("2026-12-08");
  });

  it("upošteva poletni čas: 22.30 UTC poleti je v Ljubljani že naslednji dan", () => {
    expect(getTodayInLjubljana(new Date("2026-07-14T22:30:00Z"))).toBe("2026-07-15");
  });

  it("tik pred polnočjo v Ljubljani vrne še isti dan", () => {
    expect(getTodayInLjubljana(new Date("2026-12-07T22:59:00Z"))).toBe("2026-12-07");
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

  it("vrže napako pri neveljavnem vhodu", () => {
    expect(() => getMaxRequestedDate("jutri")).toThrow();
  });
});

describe("isValidDateString", () => {
  it.each(["2026-12-07", "2028-02-29"])("sprejme veljaven datum %s", (value) => {
    expect(isValidDateString(value)).toBe(true);
  });

  it.each(["2026-02-30", "2027-02-29", "2026-13-01", "2026-00-10", "26-12-07", "2026-12-7", "jutri", ""])(
    "zavrne neveljaven niz %j",
    (value) => {
      expect(isValidDateString(value)).toBe(false);
    }
  );

  it.each([undefined, null, 20261207, {}, ["2026-12-07"]])("zavrne vrednost, ki ni niz: %j", (value) => {
    expect(isValidDateString(value)).toBe(false);
  });
});

describe("isRequestedDateInRange", () => {
  const now = new Date("2026-12-07T10:00:00Z");

  it("sprejme današnji datum (spodnja meja)", () => {
    expect(isRequestedDateInRange("2026-12-07", now)).toBe(true);
  });

  it("sprejme isti dan naslednjega meseca (zgornja meja)", () => {
    expect(isRequestedDateInRange("2027-01-07", now)).toBe(true);
  });

  it("sprejme datum znotraj obdobja", () => {
    expect(isRequestedDateInRange("2026-12-24", now)).toBe(true);
  });

  it("zavrne včerajšnji datum", () => {
    expect(isRequestedDateInRange("2026-12-06", now)).toBe(false);
  });

  it("zavrne dan po zgornji meji", () => {
    expect(isRequestedDateInRange("2027-01-08", now)).toBe(false);
  });
});
