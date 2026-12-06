/**
 * Seasonal dressing for the saloon. Lunar New Year runs from New Year's Day to the Lantern
 * Festival (the 15th day); the title hangs red lanterns and wishes a happy new year. PURE: the
 * day comes in as "YYYY-MM-DD".
 */

/** New Year's Day and the Lantern Festival for each year the app might be played in. */
const LUNAR_NEW_YEAR: ReadonlyArray<readonly [string, string]> = [
  ["2027-02-06", "2027-02-20"],
  ["2028-01-26", "2028-02-09"],
  ["2029-02-13", "2029-02-27"],
  ["2030-02-03", "2030-02-17"],
];

export const lunarNewYear = (day: string): boolean => LUNAR_NEW_YEAR.some(([from, to]) => day >= from && day <= to);
