import test from "node:test";
import assert from "node:assert/strict";
import { upcomingEvents, newestEpisodes } from "../src/feeds.js";

test("upcomingEvents drops events that are over, so an old snapshot never advertises last week", () => {
  const events = [
    { title: "Last week's market", dateKey: "2026-11-27" },
    { title: "Tonight's barn lighting", dateKey: "2026-12-03" },
    { title: "Saturday concert", dateKey: "2026-12-05" },
  ];
  assert.deepEqual(
    upcomingEvents(events, "2026-12-03").map((event) => event.title),
    ["Tonight's barn lighting", "Saturday concert"],
  );
});

test("upcomingEvents drops an event whose date could not be read; a dateless listing cannot be trusted to be current", () => {
  assert.deepEqual(upcomingEvents([{ title: "Mystery", dateKey: "" }, { title: "Undated" }], "2026-12-03"), []);
  assert.deepEqual(upcomingEvents(undefined, "2026-12-03"), []);
});

test("newestEpisodes mixes shows by date and can leave a show out", () => {
  const shows = [
    { slug: "kcbx-news", title: "KCBX News", episodes: [{ title: "Newscast", publishedAt: "2026-12-04T02:00:00.000Z" }] },
    {
      slug: "issues-ideas",
      title: "Issues & Ideas",
      episodes: [
        { title: "Newer ideas", publishedAt: "2026-12-01T00:00:00.000Z" },
        { title: "Older ideas", publishedAt: "2026-11-01T00:00:00.000Z" },
      ],
    },
    { slug: "central-coast-voices", title: "Central Coast Voices", episodes: [{ title: "Voices", publishedAt: "2026-12-03T20:00:00.000Z" }] },
  ];
  const picked = newestEpisodes(shows, { count: 2, withoutSlugs: ["kcbx-news"] });
  assert.deepEqual(
    picked.map(({ show, episode }) => `${show.title}: ${episode.title}`),
    ["Central Coast Voices: Voices", "Issues & Ideas: Newer ideas"],
  );
  assert.equal(newestEpisodes(shows, { count: 10 }).length, 4);
  assert.deepEqual(newestEpisodes(undefined, { count: 3 }), []);
});
