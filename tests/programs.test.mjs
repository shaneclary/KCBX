import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeEpisodes } from "../src/schedule.js";
import { programDirectory, describeWeekdays, filterPrograms, foldForSearch, weekdayOf } from "../src/programs.js";

const schedule = JSON.parse(readFileSync(new URL("./fixtures/cadence-schedule.json", import.meta.url), "utf8"));

test("describeWeekdays says a week's pattern the way a program guide would", () => {
  assert.equal(describeWeekdays([0, 1, 2, 3, 4, 5, 6]), "Every day");
  assert.equal(describeWeekdays([5, 1, 3, 2, 4]), "Weekdays");
  assert.equal(describeWeekdays([6, 0]), "Weekends");
  assert.equal(describeWeekdays([1, 2, 3, 4]), "Mon – Thu");
  assert.equal(describeWeekdays([5, 6, 0]), "Fri – Sun", "a run can cross the weekend");
  assert.equal(describeWeekdays([1, 3, 5]), "Mon, Wed, Fri");
  assert.equal(describeWeekdays([6]), "Sat");
});

test("weekdayOf reads the day of the week from a date key", () => {
  assert.equal(weekdayOf("2026-12-05"), 6);
  assert.equal(weekdayOf("2026-12-07"), 1);
});

test("programDirectory lists each program once, with its page and when it airs on each channel", () => {
  const airings = normalizeEpisodes(schedule);
  const directory = programDirectory([
    { channelKey: "main", channelName: "KCBX", airings },
    { channelKey: "second", channelName: "KCBX 2", airings: airings.slice(0, 1) },
  ]);
  const names = directory.map((program) => program.name);
  assert.equal(new Set(names).size, names.length, "one entry per program");
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })), "A to Z");

  const fringe = directory.find((program) => program.name === "Beyond the Fringe");
  assert.equal(fringe.link, "https://www.kcbx.org/show/beyond-the-fringe");
  assert.match(fringe.description, /Sal España/);
  assert.deepEqual(fringe.channelNames, ["KCBX", "KCBX 2"]);
  assert.ok(fringe.times.every((time) => time.days && time.clock && time.channelName));
  assert.ok(fringe.times.some((time) => time.clock === "10 PM – 1 AM"));
});

test("a program that airs at the same time on several days becomes one line, not one per day", () => {
  const day = (dateKey, hourUtc) => ({
    id: `${dateKey}-${hourUtc}`,
    programId: "p",
    name: "Morning Edition",
    startMs: Date.parse(`${dateKey}T${hourUtc}:00:00Z`),
    endMs: Date.parse(`${dateKey}T${hourUtc}:00:00Z`) + 3 * 3600_000,
    dayKey: dateKey,
    description: "",
    link: null,
  });
  const airings = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"].map((dateKey) => day(dateKey, "13"));
  const [program] = programDirectory([{ channelKey: "main", channelName: "KCBX", airings }]);
  assert.deepEqual(program.times.map(({ days, clock }) => ({ days, clock })), [{ days: "Weekdays", clock: "5 – 8 AM" }]);
});

test("filterPrograms finds every word, accents and case aside, and puts name matches first", () => {
  const programs = [
    { name: "Jazz After Dark", description: "Late-night jazz." },
    { name: "Café Society", description: "Talk about food and jazz clubs." },
    { name: "Morning Cup", description: "Coffee and folk." },
  ];
  assert.deepEqual(filterPrograms(programs, "JAZZ").map((program) => program.name), ["Jazz After Dark", "Café Society"]);
  assert.deepEqual(filterPrograms(programs, "cafe").map((program) => program.name), ["Café Society"]);
  assert.equal(filterPrograms(programs, "  ").length, 3);
  assert.equal(foldForSearch("Wait, Wait… Don't!"), "wait wait don t");
});
