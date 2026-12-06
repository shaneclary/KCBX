import test from "node:test";
import assert from "node:assert/strict";
import { upcomingEvents, newestEpisodes, withSnapshotFallback, readFeeds } from "../src/feeds.js";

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

const LIVE = {
  syncedAt: "2026-12-10T18:00:00.000Z",
  news: [{ title: "This morning's story" }],
  shows: [
    { slug: "kcbx-news", episodes: [{ title: "Today's newscast" }] },
    { slug: "issues-ideas", episodes: [{ title: "This week's ideas" }] },
  ],
  events: [{ title: "Saturday concert", dateKey: "2026-12-12" }],
  failed: [],
};
const SNAPSHOT = {
  syncedAt: "2026-12-04T04:54:21.887Z",
  news: [{ title: "Last week's story" }],
  shows: [
    { slug: "kcbx-news", episodes: [{ title: "Last week's newscast" }] },
    { slug: "issues-ideas", episodes: [{ title: "Last week's ideas" }] },
  ],
  events: [{ title: "Last week's market", dateKey: "2026-12-05" }],
};

test("withSnapshotFallback leaves a whole live answer alone", () => {
  assert.deepEqual(withSnapshotFallback(LIVE, SNAPSHOT), LIVE);
});

test("withSnapshotFallback fills only what the live answer could not read, and dates the result by its oldest part", () => {
  const liveWithGaps = { ...LIVE, shows: [LIVE.shows[0]], events: [], failed: ["show issues-ideas", "community calendar"] };
  const merged = withSnapshotFallback(liveWithGaps, SNAPSHOT);
  assert.deepEqual(merged.news, LIVE.news);
  assert.deepEqual(
    merged.shows.map((show) => `${show.slug}: ${show.episodes[0].title}`),
    ["kcbx-news: Today's newscast", "issues-ideas: Last week's ideas"],
  );
  assert.deepEqual(merged.events, SNAPSHOT.events);
  assert.equal(merged.syncedAt, SNAPSHOT.syncedAt, "part of this is as old as the snapshot, so it must not claim to be fresh");
});

test("withSnapshotFallback returns whichever of the two exists", () => {
  assert.deepEqual(withSnapshotFallback(null, SNAPSHOT), SNAPSHOT);
  assert.deepEqual(withSnapshotFallback(LIVE, null), LIVE);
  assert.equal(withSnapshotFallback(null, null), null);
});

test("readFeeds asks for the snapshot file only when the live answer is missing or has gaps", async () => {
  const answering = (answers) => {
    const asked = [];
    const readJson = async (path) => {
      asked.push(path);
      return answers[path] ?? null;
    };
    return { asked, readJson };
  };

  const whole = answering({ "api/feeds": LIVE, "data/feeds.json": SNAPSHOT });
  assert.deepEqual(await readFeeds(whole.readJson), LIVE);
  assert.deepEqual(whole.asked, ["api/feeds"]);

  const noEndpoint = answering({ "data/feeds.json": SNAPSHOT }); // a host that only serves files
  assert.deepEqual(await readFeeds(noEndpoint.readJson), SNAPSHOT);
  assert.deepEqual(noEndpoint.asked, ["api/feeds", "data/feeds.json"]);

  const gaps = answering({ "api/feeds": { ...LIVE, events: [], failed: ["community calendar"] }, "data/feeds.json": SNAPSHOT });
  assert.deepEqual((await readFeeds(gaps.readJson)).events, SNAPSHOT.events);

  const nothing = answering({});
  assert.equal(await readFeeds(nothing.readJson), null);
});

test("readFeeds ignores an answer that is not a feeds object (a host that serves its home page for every address)", async () => {
  const readJson = async (path) => (path === "api/feeds" ? "<!doctype html>" : SNAPSHOT);
  assert.deepEqual(await readFeeds(readJson), SNAPSHOT);
});

test("withSnapshotFallback fills NPR headlines and program highlights from the snapshot when the live answer has none", () => {
  const live = { syncedAt: "2026-12-05T20:00:00.000Z", news: [{ title: "Local" }], npr: [], highlights: [], shows: [], events: [{ title: "Market" }] };
  const snapshot = { syncedAt: "2026-12-04T20:00:00.000Z", news: [], npr: [{ title: "National" }], highlights: [{ day: "Friday 12/4", items: [] }], shows: [], events: [] };
  const merged = withSnapshotFallback(live, snapshot);
  assert.deepEqual(merged.npr, snapshot.npr);
  assert.deepEqual(merged.highlights, snapshot.highlights);
  assert.deepEqual(merged.news, live.news, "what the live answer did read is kept");
  assert.equal(merged.syncedAt, snapshot.syncedAt, "dated by its oldest part");
  const olderSnapshot = { ...snapshot, npr: undefined, highlights: undefined };
  assert.deepEqual(withSnapshotFallback({ ...live, npr: [{ title: "Fresh" }] }, olderSnapshot).npr ?? [{ title: "Fresh" }], [{ title: "Fresh" }]);
});
