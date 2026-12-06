import { expect, test } from "vitest";
import { lunarNewYear } from "./season";

test("lunarNewYear: New Year's Day through the Lantern Festival, inclusive", () => {
  expect(lunarNewYear("2027-02-05")).toBe(false);
  expect(lunarNewYear("2027-02-06")).toBe(true);
  expect(lunarNewYear("2027-02-20")).toBe(true);
  expect(lunarNewYear("2027-02-21")).toBe(false);
  expect(lunarNewYear("2028-01-30")).toBe(true);
  expect(lunarNewYear("2026-12-25")).toBe(false);
});
