import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildNowPlaying, lockScreenText } from "../src/nowplaying.js";

const nowPayload = JSON.parse(readFileSync(new URL("./fixtures/cadence-now.json", import.meta.url), "utf8"));
const duringTheSong = Date.parse("2026-12-04T04:05:00Z"); // 8:05 PM PST, mid-song

test("buildNowPlaying describes the show on the air and the song inside it", () => {
  const nowPlaying = buildNowPlaying(nowPayload, duringTheSong);
  assert.equal(nowPlaying.program.name, "Across the Tracks");
  assert.equal(nowPlaying.program.startMs, Date.parse("2026-12-04T04:00:00Z"));
  assert.equal(nowPlaying.program.endMs, Date.parse("2026-12-04T06:00:00Z"));
  assert.equal(nowPlaying.program.genre, "Country");
  assert.equal(nowPlaying.program.link, "https://www.kcbx.org/show/across-the-tracks");
  assert.equal(nowPlaying.song.title, "Don't Talk to Strangers");
  assert.equal(nowPlaying.song.byline, "Kimmi Bitter");
  assert.equal(nowPlaying.song.album, "Bittersweet");
  assert.equal(nowPlaying.upNext.name, "Jazz Liner Notes");
  assert.equal(nowPlaying.upNext.startMs, Date.parse("2026-12-04T06:00:00Z"));
});

test("buildNowPlaying stops claiming a song once it has clearly ended", () => {
  const twoMinutesAfterTheSong = Date.parse("2026-12-04T04:10:30Z");
  const nowPlaying = buildNowPlaying(nowPayload, twoMinutesAfterTheSong);
  assert.equal(nowPlaying.song, null);
  assert.equal(nowPlaying.lastSong.title, "Don't Talk to Strangers");
  assert.equal(nowPlaying.program.name, "Across the Tracks");
});

test("buildNowPlaying handles a talk show with no song at all", () => {
  const talkPayload = { onNow: nowPayload.onNow, upNext: nowPayload.upNext };
  const nowPlaying = buildNowPlaying(talkPayload, duringTheSong);
  assert.equal(nowPlaying.song, null);
  assert.equal(nowPlaying.lastSong, null);
  assert.equal(nowPlaying.program.name, "Across the Tracks");
});

test("buildNowPlaying returns null when the station sends nothing usable", () => {
  assert.equal(buildNowPlaying({}, duringTheSong), null);
  assert.equal(buildNowPlaying(null, duringTheSong), null);
});

test("lockScreenText puts the song first when music is playing live", () => {
  const nowPlaying = buildNowPlaying(nowPayload, duringTheSong);
  assert.deepEqual(lockScreenText({ mode: "live", channelName: "KCBX 90.1 FM", nowPlaying }), {
    title: "Don't Talk to Strangers",
    artist: "Kimmi Bitter",
    album: "Across the Tracks on KCBX 90.1 FM",
  });
});

test("lockScreenText falls back to the show, then to the station", () => {
  const talk = buildNowPlaying({ onNow: nowPayload.onNow }, duringTheSong);
  assert.deepEqual(lockScreenText({ mode: "live", channelName: "KCBX 90.1 FM", nowPlaying: talk }), {
    title: "Across the Tracks",
    artist: "KCBX 90.1 FM",
    album: "Live",
  });
  assert.deepEqual(lockScreenText({ mode: "live", channelName: "KCBX 2", nowPlaying: null }), {
    title: "KCBX 2",
    artist: "Central Coast Public Radio",
    album: "Live",
  });
});

test("lockScreenText names the episode and its show for on-demand listening", () => {
  const episode = { title: "KCBX 50th Anniversary Special", showTitle: "Issues & Ideas" };
  assert.deepEqual(lockScreenText({ mode: "episode", channelName: "KCBX 90.1 FM", episode }), {
    title: "KCBX 50th Anniversary Special",
    artist: "Issues & Ideas",
    album: "KCBX on demand",
  });
});
