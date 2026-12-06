import test from "node:test";
import assert from "node:assert/strict";
import { buildSearchIndex, searchIndex } from "../src/search.js";

const index = buildSearchIndex({
  pages: [{ title: "Schedule", detail: "This week on both channels", href: "#/schedule" }],
  programs: [
    { name: "Night Train", description: "Jazz and blues through the night.", times: [{ days: "Weekdays", clock: "10 PM – 1 AM", channelName: "KCBX" }] },
    { name: "Morning Cup", description: "Folk and acoustic music, with jazz on Fridays.", times: [{ days: "Weekdays", clock: "9 AM – Noon", channelName: "KCBX" }] },
  ],
  feeds: {
    news: [{ title: "Central Coast farms cope with flooded fields", summary: "Growers in the Salinas Valley…", link: "https://www.kcbx.org/a" }],
    npr: [{ title: "Floods across the West", summary: "", link: "https://www.kcbx.org/b" }],
    shows: [{ slug: "playing-with-food", title: "Playing With Food", episodes: [{ title: "Winter citrus", summary: "Jazz-age cocktails." }] }],
    events: [{ title: "Jazz at the Fremont", dateLabel: "Dec 12", venue: "Fremont Theater", summary: "", link: "https://www.kcbx.org/c" }],
  },
  history: [{ when: "1975", title: "On the air", text: "KCBX signs on from Cuesta Peak." }],
  stationLinks: [{ title: "Donate a vehicle", text: "Cars, trucks, boats.", link: "https://www.kcbx.org/vehicle-donations" }],
});

test("a search finds every kind of thing, grouped and in a fixed order", () => {
  const groups = searchIndex(index, "jazz");
  assert.deepEqual(groups.map((group) => group.kind), ["program", "episode", "event"]);
  assert.deepEqual(groups[0].results.map((result) => result.title), ["Night Train", "Morning Cup"], "both mention jazz; neither has it in its name");
});

test("every word must match; case, accents and punctuation don't matter", () => {
  assert.deepEqual(searchIndex(index, "FLOOD fields").flatMap((group) => group.results.map((result) => result.title)), ["Central Coast farms cope with flooded fields"]);
  assert.equal(searchIndex(index, "cuesta").find((group) => group.kind === "history").results[0].href, "#/history");
  assert.equal(searchIndex(index, "boats")[0].results[0].isExternal, true, "station pages open at kcbx.org");
  assert.deepEqual(searchIndex(index, "   "), []);
  assert.deepEqual(searchIndex(index, "zzzz"), []);
});

test("a title match comes before a match in the description, and each kind is capped", () => {
  const groups = searchIndex(index, "night");
  assert.equal(groups.find((group) => group.kind === "program").results[0].title, "Night Train");
  const many = buildSearchIndex({ stationLinks: Array.from({ length: 12 }, (_, n) => ({ title: `Link ${n}`, text: "", link: "https://www.kcbx.org/" })) });
  const [group] = searchIndex(many, "link");
  assert.equal(group.results.length, 8);
  assert.equal(group.total, 12);
});

test("a program result links to the programs page filtered to it", () => {
  const program = searchIndex(index, "night train")[0].results[0];
  assert.equal(program.href, "#/programs?q=Night%20Train");
  assert.equal(program.isExternal, false);
  assert.match(program.detail, /Weekdays 10 PM – 1 AM on KCBX/);
});
