// Reads kcbx.org's public feeds and shapes them for the site. Shared by the
// command-line sync (scripts/sync-feeds.mjs), which writes data/feeds.json, and
// the hosted endpoint (api/feeds.js), which answers with the same thing fresh.
import { parseRssChannel, parseRssItems, toEpisode, toStory, parseCalendarEvents, parseProgramHighlights } from "./parse.mjs";
import { firstSentence } from "../../src/format.js";

const STATION_SITE = "https://www.kcbx.org";
const NEWS_FEED = `${STATION_SITE}/kcbx-top-regional-stories.rss`;
const NPR_FEED = `${STATION_SITE}/npr-top-news.rss`;
const HIGHLIGHTS_PAGE = `${STATION_SITE}/weekly-program-highlights`;
// The station's own productions that publish a podcast feed, with a short name for buttons.
export const SHOWS = [
  { slug: "kcbx-news", shortTitle: "KCBX News" },
  { slug: "issues-ideas", shortTitle: "Issues & Ideas" },
  { slug: "central-coast-voices", shortTitle: "Central Coast Voices" },
  { slug: "journeys-of-discovery-with-tom-wilmer", shortTitle: "Journeys of Discovery" },
  { slug: "a-conversation-with-the-reluctant-therapist", shortTitle: "The Reluctant Therapist" },
  { slug: "playing-with-food", shortTitle: "Playing With Food" },
];
const CALENDAR_PAGE_COUNT = 3; // ten events a page
const NOTHING_FROM_BEFORE = { news: [], npr: [], highlights: [], shows: [], events: [] };

/** A reader for `gatherFeeds` that says who is asking and gives up after `timeLimitMs`. */
export function createFetchText(timeLimitMs) {
  return async function fetchText(url) {
    const response = await fetch(url, {
      headers: { "User-Agent": "kcbx-on-air feed sync (https://github.com/shaneclary/KCBX)" },
      signal: AbortSignal.timeout(timeLimitMs),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.text();
  };
}

async function readNews(fetchText) {
  return parseRssItems(await fetchText(NEWS_FEED)).map(toStory).filter(Boolean);
}

async function readNprNews(fetchText) {
  return parseRssItems(await fetchText(NPR_FEED)).map(toStory).filter(Boolean);
}

async function readHighlights(fetchText) {
  return parseProgramHighlights(await fetchText(HIGHLIGHTS_PAGE));
}

async function readShow(fetchText, { slug, shortTitle }) {
  const feedXml = await fetchText(`${STATION_SITE}/podcast/${slug}/rss.xml`);
  const channel = parseRssChannel(feedXml);
  const episodes = parseRssItems(feedXml).map(toEpisode).filter(Boolean);
  if (episodes.length === 0) return null;
  // The feed's description can run to a full credits list; one sentence says what the show is.
  return { slug, title: channel.title, shortTitle, link: channel.link ?? `${STATION_SITE}/podcast/${slug}`, about: firstSentence(channel.about, 260), episodes };
}

async function readEvents(fetchText, readOnDateKey) {
  const pageNumbers = Array.from({ length: CALENDAR_PAGE_COUNT }, (_, pageIndex) => pageIndex + 1);
  const pages = await Promise.all(pageNumbers.map((pageNumber) => fetchText(`${STATION_SITE}/community-calendar?p=${pageNumber}`)));
  const eventsByLink = new Map();
  for (const pageHtml of pages) {
    for (const event of parseCalendarEvents(pageHtml, readOnDateKey)) {
      if (!eventsByLink.has(event.link)) eventsByLink.set(event.link, event);
    }
  }
  return [...eventsByLink.values()];
}

/**
 * Every source is read at once. One that fails, or comes back with nothing
 * readable, keeps what `previous` had for it and is named in `failures`.
 *
 * @param {{fetchText: (url: string) => Promise<string>, readOnDateKey: string,
 *   previous?: {news: object[], npr?: object[], highlights?: object[], shows: object[], events: object[]}}} options
 *   `readOnDateKey` is today at the station; the calendar prints dates without a year.
 * @returns {Promise<{news: object[], npr: object[], highlights: object[], shows: object[], events: object[], failures: Array<{source: string, reason: string}>}>}
 */
export async function gatherFeeds({ fetchText, readOnDateKey, previous = NOTHING_FROM_BEFORE }) {
  const failures = [];

  async function refreshed(sourceName, previousValue, readSource) {
    try {
      const freshValue = await readSource();
      const isEmpty = Array.isArray(freshValue) ? freshValue.length === 0 : !freshValue;
      if (isEmpty) throw new Error("nothing readable came back");
      return freshValue;
    } catch (error) {
      failures.push({ source: sourceName, reason: error.message });
      return previousValue;
    }
  }

  const previousShowBySlug = new Map(previous.shows.map((show) => [show.slug, show]));
  const [news, npr, highlights, showsOrGaps, events] = await Promise.all([
    refreshed("news", previous.news, () => readNews(fetchText)),
    refreshed("npr news", previous.npr ?? [], () => readNprNews(fetchText)),
    refreshed("program highlights", previous.highlights ?? [], () => readHighlights(fetchText)),
    Promise.all(SHOWS.map((show) => refreshed(`show ${show.slug}`, previousShowBySlug.get(show.slug) ?? null, () => readShow(fetchText, show)))),
    refreshed("community calendar", previous.events, () => readEvents(fetchText, readOnDateKey)),
  ]);

  // Sources finish in any order; report them in the order they are listed above.
  const listedOrder = ["news", "npr news", "program highlights", ...SHOWS.map((show) => `show ${show.slug}`), "community calendar"];
  failures.sort((first, second) => listedOrder.indexOf(first.source) - listedOrder.indexOf(second.source));

  return { news, npr, highlights, shows: showsOrGaps.filter(Boolean), events, failures };
}
