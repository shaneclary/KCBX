// Turns the station's schedule feed into plain airings the views can draw.
import { safeHttpUrl } from "./format.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

function parseInstant(timeObject) {
  const instantMs = Date.parse(timeObject?.utc ?? "");
  return Number.isNaN(instantMs) ? null : instantMs;
}

/** The station logs some late shows as ending at 11:59 PM. On the air, they run to midnight. */
function roundSignOffToTheHour(endMs) {
  return endMs % HOUR === 59 * MINUTE ? endMs + MINUTE : endMs;
}

/**
 * @returns {Array<{id: string, programId: string, name: string, startMs: number, endMs: number,
 *   dayKey: string, description: string, link: string|null}>} airings in broadcast order
 */
export function normalizeEpisodes(schedulePayload) {
  const seenIds = new Set();
  const episodes = [];

  for (const entry of schedulePayload?.episodes ?? []) {
    const airing = entry?.episode;
    const startMs = parseInstant(airing?.start);
    const endMs = parseInstant(airing?.end);
    const localStart = airing?.start?.local;
    if (startMs === null || endMs === null || typeof localStart !== "string" || !airing.programName) continue;

    const id = airing.episodeId ?? `${airing.programId}-${startMs}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    episodes.push({
      id,
      programId: airing.programId ?? "",
      name: airing.programName,
      startMs,
      endMs: roundSignOffToTheHour(endMs),
      dayKey: localStart.slice(0, 10),
      description: typeof entry.programDescription === "string" ? entry.programDescription.trim() : "",
      link: safeHttpUrl(entry.programLink),
    });
  }

  return episodes.sort((first, second) => first.startMs - second.startMs);
}

/** A Map of date key to that day's airings. A show that crosses midnight stays with the night it starts. */
export function groupByStationDay(episodes) {
  const days = new Map();
  for (const episode of episodes) {
    if (!days.has(episode.dayKey)) days.set(episode.dayKey, []);
    days.get(episode.dayKey).push(episode);
  }
  return days;
}

export function findOnAir(episodes, nowMs) {
  return episodes.find((episode) => episode.startMs <= nowMs && nowMs < episode.endMs) ?? null;
}

/** How far through a show we are, from 0 to 1. */
export function progressThrough(startMs, endMs, nowMs) {
  if (endMs <= startMs) return 0;
  return Math.min(1, Math.max(0, (nowMs - startMs) / (endMs - startMs)));
}
