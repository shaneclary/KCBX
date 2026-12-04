import test from "node:test";
import assert from "node:assert/strict";
import {
  stationDateKey,
  shiftDateKey,
  weekRangeFor,
  dateKeyYearsAgo,
  formatClock,
  formatClockExact,
  formatClockRange,
  formatDayLabel,
  formatLongDate,
  formatDuration,
  formatTimecode,
  instantAtStationTime,
  stationLocalIso,
} from "../src/time.js";

test("stationDateKey reads the calendar day at the station, not in UTC", () => {
  // 8 PM Thursday in San Luis Obispo is already Friday in UTC.
  assert.equal(stationDateKey(Date.parse("2026-12-04T04:00:00Z")), "2026-12-03");
  assert.equal(stationDateKey(Date.parse("2026-12-04T08:00:00Z")), "2026-12-04");
  // Daylight time: 11:30 PM PDT on July 3.
  assert.equal(stationDateKey(Date.parse("2026-07-04T06:30:00Z")), "2026-07-03");
});

test("shiftDateKey moves across month and year boundaries", () => {
  assert.equal(shiftDateKey("2026-12-03", 1), "2026-12-04");
  assert.equal(shiftDateKey("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftDateKey("2026-03-01", -1), "2026-02-28");
  assert.equal(shiftDateKey("2026-12-03", 0), "2026-12-03");
});

test("weekRangeFor returns the Sunday-to-Saturday week the station prints", () => {
  assert.deepEqual(weekRangeFor("2026-12-03"), { startKey: "2026-11-29", endKey: "2026-12-05" });
  assert.deepEqual(weekRangeFor("2026-11-29"), { startKey: "2026-11-29", endKey: "2026-12-05" });
  assert.deepEqual(weekRangeFor("2026-12-05"), { startKey: "2026-11-29", endKey: "2026-12-05" });
});

test("dateKeyYearsAgo keeps the month and day, and survives leap day", () => {
  assert.equal(dateKeyYearsAgo("2026-12-03", 10), "2016-12-03");
  assert.equal(dateKeyYearsAgo("2024-02-29", 1), "2023-02-28");
});

test("formatClock is compact on the hour and shows minutes otherwise", () => {
  assert.equal(formatClock(Date.parse("2026-12-04T04:00:00Z")), "8 PM");
  assert.equal(formatClock(Date.parse("2026-12-04T02:30:00Z")), "6:30 PM");
  assert.equal(formatClock(Date.parse("2026-12-03T08:00:00Z")), "12 AM");
  assert.equal(formatClock(Date.parse("2026-12-03T20:00:00Z")), "12 PM");
});

test("formatClockRange drops the repeated AM/PM", () => {
  const eightPm = Date.parse("2026-12-04T04:00:00Z");
  const tenPm = Date.parse("2026-12-04T06:00:00Z");
  const elevenThirtyAm = Date.parse("2026-12-03T19:30:00Z");
  const onePm = Date.parse("2026-12-03T21:00:00Z");
  assert.equal(formatClockRange(eightPm, tenPm), "8 – 10 PM");
  assert.equal(formatClockRange(elevenThirtyAm, onePm), "11:30 AM – 1 PM");
});

test("formatDayLabel names the days around today and dates the rest", () => {
  assert.equal(formatDayLabel("2026-12-03", "2026-12-03"), "Today");
  assert.equal(formatDayLabel("2026-12-04", "2026-12-03"), "Tomorrow");
  assert.equal(formatDayLabel("2026-12-02", "2026-12-03"), "Yesterday");
  assert.equal(formatDayLabel("2026-11-29", "2026-12-03"), "Sun, Nov 29");
  assert.equal(formatDayLabel("2019-11-26", "2026-12-03"), "Nov 26, 2019", "another year always shows the year");
});

test("formatLongDate spells out the full date", () => {
  assert.equal(formatLongDate("2019-07-04"), "Thursday, July 4, 2019");
});

test("formatDuration reads like a person would say it", () => {
  assert.equal(formatDuration(30), "30 sec");
  assert.equal(formatDuration(69), "1 min");
  assert.equal(formatDuration(1393), "23 min");
  assert.equal(formatDuration(3600), "1 hr");
  assert.equal(formatDuration(3535), "59 min");
  assert.equal(formatDuration(5400), "1 hr 30 min");
  assert.equal(formatDuration(0), "");
  assert.equal(formatDuration(Number.NaN), "");
});

test("formatTimecode shows hours only when needed", () => {
  assert.equal(formatTimecode(7), "0:07");
  assert.equal(formatTimecode(187), "3:07");
  assert.equal(formatTimecode(3723), "1:02:03");
  assert.equal(formatTimecode(-5), "0:00");
  assert.equal(formatTimecode(Number.NaN), "0:00");
});

test("instantAtStationTime finds the moment the station clock reads a given time, in winter and summer", () => {
  assert.equal(instantAtStationTime("2026-12-03", 20, 0), Date.parse("2026-12-04T04:00:00Z")); // PST, UTC-8
  assert.equal(instantAtStationTime("2026-07-04", 9, 30), Date.parse("2026-07-04T16:30:00Z")); // PDT, UTC-7
  assert.equal(instantAtStationTime("2026-12-03", 0, 0), Date.parse("2026-12-03T08:00:00Z"));
});

test("formatClockExact always shows the minutes", () => {
  assert.equal(formatClockExact(Date.parse("2026-12-04T04:00:00Z")), "8:00 PM");
  assert.equal(formatClockExact(Date.parse("2026-12-04T04:03:39Z")), "8:03 PM");
});

test("stationLocalIso gives the station's wall-clock time in the form the playlist log expects", () => {
  assert.equal(stationLocalIso(Date.parse("2026-12-04T04:03:39Z")), "2026-12-03T20:03:39");
  assert.equal(stationLocalIso(Date.parse("2026-07-04T07:00:00Z")), "2026-07-04T00:00:00");
});
