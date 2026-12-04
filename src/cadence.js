// The station's own schedule and playlist system (NPR Cadence), read live from
// the listener's browser. These are the same public endpoints kcbx.org's player
// and playlist widget call; they allow any origin and cache for 15 seconds.
import { CADENCE_API } from "./config.js";
import { timeoutSignal } from "./net.js";

const REQUEST_TIMEOUT_MS = 12_000;

async function requestJson(url, requestBody) {
  const options = requestBody
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(requestBody) }
    : {};
  const response = await fetch(url, { ...options, signal: timeoutSignal(REQUEST_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`The station's schedule service answered ${response.status}`);
  return response.json();
}

/** The show on the air, the song inside it, and what follows. */
export function fetchNowPlaying(channelId) {
  return requestJson(`${CADENCE_API}/${encodeURIComponent(channelId)}?show_song=true`);
}

/** Every airing between two station days (inclusive), with descriptions. */
export function fetchSchedule(channelId, startKey, endKey) {
  return requestJson(`${CADENCE_API}/`, { channelId, startDate: startKey, endDate: endKey, from: 0, size: 10000, includeProgramDetails: true });
}

/**
 * Songs logged from an hour before `stationLocalTime` ("2026-12-03T20:00:00",
 * station wall-clock) to the end of that day, or to now if that day is today.
 */
export function fetchSongsFrom(channelId, stationLocalTime) {
  return requestJson(`${CADENCE_API}/${encodeURIComponent(channelId)}/songs`, { cursor: stationLocalTime, size: 100 });
}

/** Every song logged on one station day (plus the last hour of the night before). */
export function fetchSongsForDay(channelId, dateKey) {
  return fetchSongsFrom(channelId, `${dateKey}T00:00:00`);
}

/**
 * Songs matching an artist or title, newest first, twenty at a time.
 * Pass the previous answer's `previousCursor` as `olderThan` to keep going back.
 */
export function searchSongs(channelId, searchText, olderThan = null) {
  const requestBody = { searchString: searchText, size: 20 };
  if (olderThan) requestBody.cursor = olderThan;
  return requestJson(`${CADENCE_API}/${encodeURIComponent(channelId)}/songs`, requestBody);
}
