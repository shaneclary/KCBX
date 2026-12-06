// News, episodes and events from kcbx.org: where they are read from, and
// choosing what to show.
//
// Browsers may not read the station's feeds from another address, so there are
// two sources. A host that can run api/feeds.js answers with the feeds as they
// are now. Every host also serves data/feeds.json, a snapshot from the last
// time `npm run sync` was run, which fills in whatever the live answer lacks.

const LIVE_FEEDS_PATH = "api/feeds";
const SNAPSHOT_PATH = "data/feeds.json";

function isFeeds(answer) {
  return Boolean(answer) && Array.isArray(answer.news) && Array.isArray(answer.shows) && Array.isArray(answer.events);
}

/**
 * The live answer, with anything it could not read filled in from the snapshot.
 * Either may be null. A result that leans on the snapshot carries the snapshot's
 * date, so the page never calls week-old episodes fresh.
 */
export function withSnapshotFallback(live, snapshot) {
  if (!live) return snapshot ?? null;
  if (!snapshot) return live;

  const liveShowBySlug = new Map(live.shows.map((show) => [show.slug, show]));
  const snapshotSlugs = new Set(snapshot.shows.map((show) => show.slug));
  const showsOnlyInSnapshot = snapshot.shows.filter((show) => !liveShowBySlug.has(show.slug));
  const missing = (key) => (live[key] ?? []).length === 0 && (snapshot[key] ?? []).length > 0;
  const leansOnSnapshot = live.news.length === 0 || live.events.length === 0 || showsOnlyInSnapshot.length > 0 || missing("npr") || missing("highlights");
  if (!leansOnSnapshot) return live;

  return {
    ...live,
    syncedAt: snapshot.syncedAt,
    news: live.news.length > 0 ? live.news : snapshot.news,
    npr: missing("npr") ? snapshot.npr : (live.npr ?? []),
    highlights: missing("highlights") ? snapshot.highlights : (live.highlights ?? []),
    // The snapshot's order is the station's own; a show the snapshot has never seen goes last.
    shows: [...snapshot.shows.map((show) => liveShowBySlug.get(show.slug) ?? show), ...live.shows.filter((show) => !snapshotSlugs.has(show.slug))],
    events: live.events.length > 0 ? live.events : snapshot.events,
  };
}

/**
 * Everything the pages show from kcbx.org's feeds, or null if neither source answers.
 * @param {(path: string) => Promise<unknown>} readJson resolves to the parsed file, or null when it cannot be had
 */
export async function readFeeds(readJson) {
  const liveAnswer = await readJson(LIVE_FEEDS_PATH);
  const live = isFeeds(liveAnswer) ? liveAnswer : null;
  if (live && (live.failed ?? []).length === 0) return live;
  const snapshotAnswer = await readJson(SNAPSHOT_PATH);
  return withSnapshotFallback(live, isFeeds(snapshotAnswer) ? snapshotAnswer : null);
}

/** Events on or after today. The snapshot can be days old; yesterday's events must not linger. */
export function upcomingEvents(events, todayKey) {
  return (events ?? []).filter((event) => typeof event.dateKey === "string" && event.dateKey !== "" && event.dateKey >= todayKey);
}

/**
 * The most recent episodes across shows, newest first.
 * @returns {Array<{show: object, episode: object}>}
 */
export function newestEpisodes(shows, { count, withoutSlugs = [] }) {
  return (shows ?? [])
    .filter((show) => !withoutSlugs.includes(show.slug))
    .flatMap((show) => show.episodes.map((episode) => ({ show, episode })))
    .sort((first, second) => Date.parse(second.episode.publishedAt) - Date.parse(first.episode.publishedAt))
    .slice(0, count);
}
