/** The device's language and region: which copy, and which table rules a new player gets. */
import { expect, test } from "vitest";
import { deviceLang, deviceTable, pickLang, pickTable } from "./locale";

test("pickLang: the first language with copy wins; Traditional Chinese for Hong Kong, Taiwan, Macau and Hant, Simplified for the rest", () => {
  expect(pickLang(["zh-TW"])).toBe("zh-Hant");
  expect(pickLang(["zh-Hant-HK", "en-US"])).toBe("zh-Hant");
  expect(pickLang(["zh-MO"])).toBe("zh-Hant");
  expect(pickLang(["en-HK", "zh-HK"])).toBe("en");
  expect(pickLang(["zh-CN", "zh-TW"])).toBe("zh-Hans");
  expect(pickLang(["zh-Hans-CN"])).toBe("zh-Hans");
  expect(pickLang(["zh-SG"])).toBe("zh-Hans");
  expect(pickLang(["zh"])).toBe("zh-Hans");
  expect(pickLang(["fil-PH"])).toBe("en");
  expect(pickLang([])).toBe("en");
  expect(pickLang(["en-US"], "?seed=3&lang=zh-Hant")).toBe("zh-Hant");
  expect(pickLang(["en-US"], "?lang=zh-Hans")).toBe("zh-Hans");
  expect(pickLang(["zh-TW"], "?lang=en")).toBe("en");
});

test("pickTable: a language's region first, then the time zone, else Hong Kong", () => {
  expect(pickTable(["zh-TW"], "America/Los_Angeles")).toBe("tw");
  expect(pickTable(["zh-Hant-TW"], "")).toBe("tw");
  expect(pickTable(["en-PH"], "")).toBe("ph");
  expect(pickTable(["fil"], "")).toBe("ph");
  expect(pickTable(["en-US"], "Asia/Taipei")).toBe("tw");
  expect(pickTable(["en-US"], "Asia/Manila")).toBe("ph");
  expect(pickTable(["zh-HK"], "Asia/Taipei")).toBe("hk");
  expect(pickTable(["en-US"], "America/New_York")).toBe("hk");
});

test("under node (no document) the device is English at a Hong Kong table, whatever the machine", () => {
  expect(deviceLang()).toBe("en");
  expect(deviceTable()).toBe("hk");
});
