import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeEpisodes, groupByStationDay, findOnAir, progressThrough } from "../src/schedule.js";

const schedulePayload = JSON.parse(readFileSync(new URL("./fixtures/cadence-schedule.json", import.meta.url), "utf8"));

test("normalizeEpisodes keeps every airing, in broadcast order, with plain fields", () => {
  const episodes = normalizeEpisodes(schedulePayload);
  assert.equal(episodes.length, 16);
  const startTimes = episodes.map((episode) => episode.startMs);
  assert.deepEqual(startTimes, [...startTimes].sort((first, second) => first - second));

  const acrossTheTracks = episodes.find((episode) => episode.name === "Across the Tracks");
  assert.equal(acrossTheTracks.startMs, Date.parse("2026-12-04T04:00:00Z"));
  assert.equal(acrossTheTracks.endMs, Date.parse("2026-12-04T06:00:00Z"));
  assert.equal(acrossTheTracks.dayKey, "2026-12-03");
  assert.equal(acrossTheTracks.link, "https://www.kcbx.org/show/across-the-tracks");
  assert.match(acrossTheTracks.description, /honky-tonk/);
  assert.ok(acrossTheTracks.id, "each airing carries an id");
});

test("normalizeEpisodes treats an 11:59 PM sign-off as midnight", () => {
  const jazzLinerNotes = normalizeEpisodes(schedulePayload).find((episode) => episode.name === "Jazz Liner Notes");
  assert.equal(jazzLinerNotes.endMs, Date.parse("2026-12-04T08:00:00Z"));
});

test("normalizeEpisodes repairs a link with no scheme and never passes a script link through", () => {
  const theDaily = normalizeEpisodes(schedulePayload).find((episode) => episode.name === "The Daily");
  assert.equal(theDaily.link, "https://nytimes.com/thedaily");

  const hostile = structuredClone(schedulePayload.episodes[0]);
  hostile.episode.episodeId = "hostile";
  hostile.programLink = "javascript:alert(1)";
  const [episode] = normalizeEpisodes({ episodes: [hostile] });
  assert.equal(episode.link, null);
});

test("normalizeEpisodes drops duplicates and entries it cannot place in time", () => {
  const first = schedulePayload.episodes[0];
  const broken = structuredClone(first);
  broken.episode.episodeId = "broken";
  broken.episode.start = {};
  const episodes = normalizeEpisodes({ episodes: [first, first, broken] });
  assert.equal(episodes.length, 1);
  assert.deepEqual(normalizeEpisodes({}), []);
  assert.deepEqual(normalizeEpisodes(null), []);
});

test("groupByStationDay files a show that runs past midnight under the night it starts", () => {
  const days = groupByStationDay(normalizeEpisodes(schedulePayload));
  assert.deepEqual([...days.keys()], ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
  assert.equal(days.get("2026-12-03").length, 13);
  assert.deepEqual(days.get("2026-12-01").map((episode) => episode.name), ["Beyond the Fringe"]);
});

test("findOnAir returns the show on the air at a given moment", () => {
  const episodes = normalizeEpisodes(schedulePayload);
  assert.equal(findOnAir(episodes, Date.parse("2026-12-04T04:10:00Z")).name, "Across the Tracks");
  // 12:30 AM Wednesday: Tuesday night's show is still going.
  assert.equal(findOnAir(episodes, Date.parse("2026-12-02T08:30:00Z")).name, "Beyond the Fringe");
  // The boundary belongs to the show that is starting.
  assert.equal(findOnAir(episodes, Date.parse("2026-12-04T06:00:00Z")).name, "Jazz Liner Notes");
  assert.equal(findOnAir(episodes, Date.parse("2026-12-10T00:00:00Z")), null);
});

test("progressThrough is the fraction of a show that has aired, clamped to the show", () => {
  const eightPm = Date.parse("2026-12-04T04:00:00Z");
  const tenPm = Date.parse("2026-12-04T06:00:00Z");
  assert.equal(progressThrough(eightPm, tenPm, Date.parse("2026-12-04T04:30:00Z")), 0.25);
  assert.equal(progressThrough(eightPm, tenPm, eightPm - 1000), 0);
  assert.equal(progressThrough(eightPm, tenPm, tenPm + 1000), 1);
  assert.equal(progressThrough(eightPm, eightPm, eightPm), 0);
});
