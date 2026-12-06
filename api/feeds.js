// The same news, episodes and events as data/feeds.json, read fresh.
//
// Browsers may not read kcbx.org's feeds from another address, so a host that
// can run this file reads them here (Vercel runs it at /api/feeds). The answer
// is kept at the edge for a quarter of an hour, so the station sees one round
// of requests in that time however many people have the site open. A host that
// only serves files answers 404 here, and the site shows data/feeds.json instead.
import { gatherFeeds, createFetchText } from "../scripts/lib/gather.mjs";
import { stationDateKey } from "../src/time.js";

const STATION_TIME_LIMIT_MS = 6_000;
const FRESH_FOR_SECONDS = 15 * 60;
// Past fresh, the kept answer is still sent at once while a new one is fetched behind it.
const USABLE_WHILE_REFRESHING_SECONDS = 60 * 60;
// If the station's site is down, ask again soon, but not on every visit.
const ASK_AGAIN_AFTER_NOTHING_SECONDS = 60;

function refusal(status, message, headers = {}) {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "public, s-maxage=3600", ...headers } });
}

export default {
  async fetch(request) {
    // One address, one kept answer. Anything that would get round that answer
    // (another method, a query string) could be used to make this site hammer
    // the station's, so it is turned away before any request goes out.
    if (request.method !== "GET" && request.method !== "HEAD") return refusal(405, "Only GET is answered here.", { Allow: "GET, HEAD" });
    if (new URL(request.url).search !== "") return refusal(400, "This address takes no query string.");

    const readAt = new Date();
    const { news, npr, highlights, shows, events, failures } = await gatherFeeds({
      fetchText: createFetchText(STATION_TIME_LIMIT_MS),
      readOnDateKey: stationDateKey(readAt.getTime()),
    });
    const nothingCameBack = news.length === 0 && npr.length === 0 && shows.length === 0 && events.length === 0;

    return Response.json(
      {
        about: "Public kcbx.org feeds, read by api/feeds.js. Anything named in `failed` could not be read this time.",
        syncedAt: readAt.toISOString(),
        news,
        npr,
        highlights,
        shows,
        events,
        failed: failures.map((failure) => failure.source),
      },
      {
        headers: {
          "Cache-Control": nothingCameBack
            ? `public, s-maxage=${ASK_AGAIN_AFTER_NOTHING_SECONDS}`
            : `public, s-maxage=${FRESH_FOR_SECONDS}, stale-while-revalidate=${USABLE_WHILE_REFRESHING_SECONDS}`,
        },
      },
    );
  },
};
