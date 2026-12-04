// Choosing what to show from the snapshot in data/feeds.json.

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
