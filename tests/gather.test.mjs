import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gatherFeeds, SHOWS } from "../scripts/lib/gather.mjs";

const readFixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const NEWS_XML = readFixture("news-feed.xml");
const PODCAST_XML = readFixture("podcast-feed.xml");
const CALENDAR_HTML = readFixture("calendar-page.html");
const HIGHLIGHTS_HTML = readFixture("highlights-page.html");

/** Stands in for the network: answers from fixtures, fails for any address containing one of `broken`. */
function stationSite({ broken = [], calendarHtml = CALENDAR_HTML } = {}) {
  const asked = [];
  const fetchText = async (url) => {
    asked.push(url);
    if (broken.some((fragment) => url.includes(fragment))) throw new Error("HTTP 503");
    if (url.endsWith(".rss")) return NEWS_XML;
    if (url.includes("/podcast/")) return PODCAST_XML;
    if (url.includes("/community-calendar")) return calendarHtml;
    if (url.endsWith("/weekly-program-highlights")) return HIGHLIGHTS_HTML;
    throw new Error("HTTP 404");
  };
  return { asked, fetchText };
}

test("gatherFeeds reads the news, NPR headlines, program highlights, every show and the calendar from kcbx.org", async () => {
  const site = stationSite();
  const gathered = await gatherFeeds({ fetchText: site.fetchText, readOnDateKey: "2026-12-03" });

  assert.equal(gathered.news.length, 2);
  assert.equal(gathered.news[0].title, "New e-bike crash data could help with safety plans");
  assert.equal(gathered.npr.length, 2, "NPR's headlines come from the station's own NPR feed");
  assert.deepEqual(gathered.highlights.map((day) => day.day), ["Friday 12/4", "Saturday 12/5"]);

  assert.deepEqual(gathered.shows.map((show) => show.slug), SHOWS.map((show) => show.slug), "shows keep their listed order");
  const firstShow = gathered.shows[0];
  assert.equal(firstShow.title, "Central Coast Voices", "the title comes from the feed");
  assert.equal(firstShow.shortTitle, SHOWS[0].shortTitle);
  assert.equal(firstShow.about, "Conversations with people who make the Central Coast work.");
  assert.equal(firstShow.episodes.length, 2, "the item with no audio is left out");

  assert.equal(gathered.events.length, 2, "the same event on a later page is counted once");
  assert.ok(gathered.events.every((event) => /^\d{4}-\d{2}-\d{2}$/.test(event.dateKey)));

  assert.deepEqual(gathered.failures, []);
  assert.ok(site.asked.every((url) => url.startsWith("https://www.kcbx.org/")), "nothing but the station's own site is read");
  assert.equal(site.asked.length, 3 + SHOWS.length + 3);
});

test("a source that fails keeps what was there before, and is named", async () => {
  const previous = {
    news: [{ title: "Yesterday's story" }],
    shows: [{ slug: "issues-ideas", title: "Issues & Ideas", episodes: [{ title: "Last week's ideas" }] }],
    events: [{ title: "Last week's market" }],
  };
  const site = stationSite({ broken: [".rss", "/podcast/issues-ideas/"], calendarHtml: "<html><body>A redesigned page</body></html>" });
  const gathered = await gatherFeeds({ fetchText: site.fetchText, readOnDateKey: "2026-12-03", previous });

  assert.deepEqual(gathered.news, previous.news);
  assert.deepEqual(gathered.shows.find((show) => show.slug === "issues-ideas"), previous.shows[0]);
  assert.equal(gathered.shows.length, SHOWS.length, "the shows that did load are all still there");
  assert.deepEqual(gathered.events, previous.events, "a calendar page that no longer parses does not wipe the events");
  assert.deepEqual(
    gathered.failures.map((failure) => failure.source),
    ["news", "npr news", "show issues-ideas", "community calendar"],
  );
  assert.equal(gathered.failures[0].reason, "HTTP 503");
});

test("with nothing from before, a source that fails comes back empty rather than made up", async () => {
  const site = stationSite({ broken: [".rss", "/podcast/issues-ideas/", "/community-calendar"] });
  const gathered = await gatherFeeds({ fetchText: site.fetchText, readOnDateKey: "2026-12-03" });

  assert.deepEqual(gathered.news, []);
  assert.deepEqual(gathered.events, []);
  assert.equal(gathered.shows.length, SHOWS.length - 1);
  assert.equal(gathered.shows.some((show) => show.slug === "issues-ideas"), false);
  assert.equal(gathered.failures.length, 4, "local news, NPR news, one show and the calendar");
});
