// What is on the air right now, and what to show on a phone's lock screen.
import { safeHttpUrl } from "./format.js";
import { describeSong } from "./songs.js";

// The log keeps the last song until the next one starts. After this long past
// its end, the host is talking or a break is on, so stop calling it "now".
const SONG_LINGER_MS = 45_000;

function parseInstant(timeObject) {
  const instantMs = Date.parse(timeObject?.utc ?? "");
  return Number.isNaN(instantMs) ? null : instantMs;
}

function toProgram(airing) {
  const startMs = parseInstant(airing?.start);
  const endMs = parseInstant(airing?.end);
  const name = airing?.programName ?? airing?.program?.name;
  if (!name || startMs === null || endMs === null) return null;
  return {
    name,
    startMs,
    endMs,
    genre: airing.program?.format ?? "",
    description: typeof airing.programDescription === "string" ? airing.programDescription.trim() : "",
    link: safeHttpUrl(airing.programLink),
  };
}

function toSong(loggedSong) {
  const described = describeSong(loggedSong);
  const startMs = parseInstant(loggedSong?.start);
  if (described.title === "" || startMs === null) return null;
  return { ...described, startMs, endMs: parseInstant(loggedSong.end) };
}

/**
 * @returns {{program: object, song: object|null, lastSong: object|null, upNext: object|null}|null}
 *   `song` is set only while it is actually playing; `lastSong` is the most recent one logged.
 */
export function buildNowPlaying(nowPayload, nowMs) {
  const program = toProgram(nowPayload?.onNow);
  if (!program) return null;

  const lastSong = toSong(nowPayload.currentlyPlayingSong);
  const songIsStillPlaying = lastSong !== null && (lastSong.endMs === null || nowMs <= lastSong.endMs + SONG_LINGER_MS);

  return {
    program,
    song: songIsStillPlaying ? lastSong : null,
    lastSong,
    upNext: toProgram(nowPayload.upNext),
  };
}

/**
 * The three lines a phone shows on its lock screen and in its media controls.
 * @param {{mode: "live"|"episode", channelName: string, nowPlaying?: object|null, episode?: object|null}} playback
 */
export function lockScreenText({ mode, channelName, nowPlaying = null, episode = null }) {
  if (mode === "episode" && episode) {
    return { title: episode.title, artist: episode.showTitle, album: "KCBX on demand" };
  }
  if (nowPlaying?.song) {
    return {
      title: nowPlaying.song.title,
      artist: nowPlaying.song.byline || nowPlaying.program.name,
      album: `${nowPlaying.program.name} on ${channelName}`,
    };
  }
  if (nowPlaying?.program) {
    return { title: nowPlaying.program.name, artist: channelName, album: "Live" };
  }
  return { title: channelName, artist: "Central Coast Public Radio", album: "Live" };
}
