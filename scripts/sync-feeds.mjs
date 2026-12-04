#!/usr/bin/env node
// Refreshes data/feeds.json: local news headlines, the newest episodes of each
// KCBX-made show, and upcoming community events.
//
// Why a snapshot: kcbx.org publishes these as RSS feeds and a web page, and
// browsers on another address are not allowed to read them directly. (The live
// schedule and song log need no snapshot; the page reads those itself.)
//
//   npm run sync
//
// A source that fails keeps its previous contents, and the script exits 1 so
// whoever runs it notices. No dependencies; needs Node 22 or newer.
import { readFile, writeFile } from "node:fs/promises";
import { parseRssChannel, parseRssItems, toEpisode, toStory, parseCalendarEvents } from "./lib/parse.mjs";
import { stationDateKey } from "../src/time.js";
import { firstSentence } from "../src/format.js";

const STATION_SITE = "https://www.kcbx.org";
const NEWS_FEED = `${STATION_SITE}/kcbx-top-regional-stories.rss`;
// The station's own productions that publish a podcast feed, with a short name for buttons.
const SHOWS = [
  { slug: "kcbx-news", shortTitle: "KCBX News" },
  { slug: "issues-ideas", shortTitle: "Issues & Ideas" },
  { slug: "central-coast-voices", shortTitle: "Central Coast Voices" },
  { slug: "journeys-of-discovery-with-tom-wilmer", shortTitle: "Journeys of Discovery" },
  { slug: "a-conversation-with-the-reluctant-therapist", shortTitle: "The Reluctant Therapist" },
  { slug: "playing-with-food", shortTitle: "Playing With Food" },
];
const CALENDAR_PAGE_COUNT = 3; // ten events a page
const OUTPUT_FILE = new URL("../data/feeds.json", import.meta.url);
const REQUEST_TIMEOUT_MS = 30_000;

const failures = [];

async function fetchText(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "kcbx-on-air feed sync (https://github.com/shaneclary/KCBX)" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

/** Runs one source; on failure records it and returns what was there before. */
async function refreshed(sourceName, previousValue, readSource) {
  try {
    const freshValue = await readSource();
    const isEmpty = Array.isArray(freshValue) ? freshValue.length === 0 : !freshValue;
    if (isEmpty) throw new Error("nothing readable came back");
    return freshValue;
  } catch (error) {
    failures.push(`${sourceName}: ${error.message}`);
    return previousValue;
  }
}

async function readNews() {
  return parseRssItems(await fetchText(NEWS_FEED)).map(toStory).filter(Boolean);
}

async function readShow({ slug, shortTitle }) {
  const feedXml = await fetchText(`${STATION_SITE}/podcast/${slug}/rss.xml`);
  const channel = parseRssChannel(feedXml);
  const episodes = parseRssItems(feedXml).map(toEpisode).filter(Boolean);
  if (episodes.length === 0) return null;
  // The feed's description can run to a full credits list; one sentence says what the show is.
  return { slug, title: channel.title, shortTitle, link: channel.link ?? `${STATION_SITE}/podcast/${slug}`, about: firstSentence(channel.about, 260), episodes };
}

async function readEvents(readOnDateKey) {
  const eventsByLink = new Map();
  for (let pageNumber = 1; pageNumber <= CALENDAR_PAGE_COUNT; pageNumber += 1) {
    const pageHtml = await fetchText(`${STATION_SITE}/community-calendar?p=${pageNumber}`);
    for (const event of parseCalendarEvents(pageHtml, readOnDateKey)) {
      if (!eventsByLink.has(event.link)) eventsByLink.set(event.link, event);
    }
  }
  return [...eventsByLink.values()];
}

async function readPrevious() {
  try {
    return JSON.parse(await readFile(OUTPUT_FILE, "utf8"));
  } catch {
    return { news: [], shows: [], events: [] };
  }
}

const previous = await readPrevious();
const syncedAt = new Date();
const previousShowBySlug = new Map(previous.shows.map((show) => [show.slug, show]));

const news = await refreshed("news", previous.news, readNews);
const shows = [];
for (const showSource of SHOWS) {
  const show = await refreshed(`show ${showSource.slug}`, previousShowBySlug.get(showSource.slug) ?? null, () => readShow(showSource));
  if (show) shows.push(show);
}
const events = await refreshed("community calendar", previous.events, () => readEvents(stationDateKey(syncedAt.getTime())));

const snapshot = {
  about: "Snapshot of public kcbx.org feeds, written by scripts/sync-feeds.mjs. Do not edit by hand.",
  syncedAt: syncedAt.toISOString(),
  news,
  shows,
  events,
};
await writeFile(OUTPUT_FILE, `${JSON.stringify(snapshot, null, 2)}\n`);

console.log(`news stories:  ${news.length}`);
for (const show of shows) console.log(`episodes:      ${String(show.episodes.length).padStart(2)}  ${show.title}`);
console.log(`events:        ${events.length}`);
console.log(`written:       data/feeds.json at ${snapshot.syncedAt}`);

if (failures.length > 0) {
  console.error(`\n${failures.length} source(s) failed and kept their previous contents:`);
  for (const failure of failures) console.error(`  ${failure}`);
  process.exitCode = 1;
}
