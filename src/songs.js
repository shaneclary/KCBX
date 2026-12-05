// Turns the station's playlist log into plain song plays the views can draw.
import { safeHttpUrl } from "./format.js";

const cleanText = (value) => (typeof value === "string" ? value.trim() : "");
const cleanList = (value) => (Array.isArray(value) ? value.map(cleanText).filter(Boolean) : []);

/**
 * Who to credit for a song. Popular tracks carry an artist; classical entries
 * also carry soloists, an ensemble, a conductor and a composer.
 * @returns {{title: string, byline: string, album: string, composer: string}}
 */
export function describeSong(loggedSong) {
  const performers = [
    ...cleanList(loggedSong?.artist),
    ...cleanList(loggedSong?.soloists),
    ...cleanList(loggedSong?.ensemble),
    ...cleanList(loggedSong?.conductor),
  ];
  return {
    title: cleanText(loggedSong?.title),
    byline: [...new Set(performers)].join(", "),
    album: cleanText(loggedSong?.album),
    composer: cleanText(loggedSong?.composer),
  };
}

/**
 * @returns {Array<{title: string, byline: string, album: string, composer: string, startMs: number,
 *   endMs: number|null, dayKey: string, programName: string, programLink: string|null}>} plays, oldest first
 */
export function normalizeSongs(playlistPayload) {
  const seenPlays = new Set();
  const songs = [];

  for (const entry of playlistPayload?.songs ?? []) {
    const loggedSong = entry?.song;
    const startMs = Date.parse(loggedSong?.start?.utc ?? "");
    const localStart = loggedSong?.start?.local;
    const described = describeSong(loggedSong);
    if (Number.isNaN(startMs) || typeof localStart !== "string" || described.title === "") continue;

    const playKey = `${startMs}|${described.title}`;
    if (seenPlays.has(playKey)) continue;
    seenPlays.add(playKey);

    const endMs = Date.parse(loggedSong.end?.utc ?? "");
    songs.push({
      ...described,
      startMs,
      endMs: Number.isNaN(endMs) ? null : endMs,
      dayKey: localStart.slice(0, 10),
      programName: cleanText(entry.programName),
      programLink: safeHttpUrl(entry.programLink),
    });
  }

  return songs.sort((first, second) => first.startMs - second.startMs);
}

/** Only the plays that started on this station day. The log's day view includes the last hour of the night before. */
export function songsOnDay(songs, dateKey) {
  return songs.filter((song) => song.dayKey === dateKey);
}

/**
 * Groups plays into unbroken stretches of one show, newest stretch first and
 * newest song first within each, the way you would scroll back through a day.
 * @returns {Array<{programName: string, programLink: string|null, songs: Array}>}
 */
export function groupByProgramRun(songs) {
  const runs = [];
  const newestFirst = [...songs].sort((first, second) => second.startMs - first.startMs);
  for (const song of newestFirst) {
    const currentRun = runs.at(-1);
    if (currentRun && currentRun.programName === song.programName) {
      currentRun.songs.push(song);
    } else {
      runs.push({ programName: song.programName, programLink: song.programLink ?? null, songs: [song] });
    }
  }
  return runs;
}

/**
 * Adds one page of search answers to the plays already shown, newest first, leaving out any already there.
 * The log gives a cursor for the next older page; a page that brings nothing new is treated as the end.
 * @returns {{ plays: Array, addedCount: number, olderCursor: string|null }}
 */
export function addSearchPage(shownPlays, playlistPayload) {
  const shownStarts = new Set(shownPlays.map((song) => song.startMs));
  const added = normalizeSongs(playlistPayload)
    .reverse()
    .filter((song) => !shownStarts.has(song.startMs));
  const olderCursor = added.length > 0 && typeof playlistPayload?.previousCursor === "string" ? playlistPayload.previousCursor : null;
  return { plays: [...shownPlays, ...added], addedCount: added.length, olderCursor };
}

/**
 * Asks for older pages one after another until the log runs out, `mostPages` have come back, `shouldStop()`
 * says so, or the log stops answering. What was found is kept in every case, with the cursor to go on from.
 * @returns {Promise<{ plays: Array, olderCursor: string|null, endedBecause: "end"|"limit"|"stopped"|"failed" }>}
 */
export async function gatherOlderPlays({ fetchOlder, plays, olderCursor, mostPages, shouldStop = () => false, onPage = () => {} }) {
  let pagesAsked = 0;
  while (olderCursor) {
    if (shouldStop()) return { plays, olderCursor, endedBecause: "stopped" };
    if (pagesAsked >= mostPages) return { plays, olderCursor, endedBecause: "limit" };
    let playlistPayload;
    try {
      playlistPayload = await fetchOlder(olderCursor);
    } catch {
      return { plays, olderCursor, endedBecause: "failed" };
    }
    pagesAsked += 1;
    ({ plays, olderCursor } = addSearchPage(plays, playlistPayload));
    onPage(plays);
  }
  return { plays, olderCursor: null, endedBecause: "end" };
}
