import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describeSong, normalizeSongs, songsOnDay, groupByProgramRun } from "../src/songs.js";

const readFixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const dayPayload = readFixture("cadence-songs-day.json");
const classicalEntry = readFixture("cadence-song-classical.json");

test("describeSong credits the performer for a popular track", () => {
  const described = describeSong(dayPayload.songs[2].song);
  assert.equal(described.title, "The Peacocks");
  assert.equal(described.byline, "Cécile McLorin Salvant");
  assert.equal(described.album, "The Window");
  assert.equal(described.composer, "");
});

test("describeSong names composer, performers and conductor for a classical piece", () => {
  const described = describeSong(classicalEntry.song);
  assert.equal(described.title, "Nocturnal Songs");
  assert.equal(described.composer, "Helena Tulve");
  assert.equal(described.byline, "Helsinki Chamber Choir, Nils Shweckendiek");
});

test("describeSong does not repeat a name the station entered twice", () => {
  const described = describeSong({ title: "Duet", artist: ["A. Player"], soloists: ["A. Player"], ensemble: ["The Band"], conductor: [] });
  assert.equal(described.byline, "A. Player, The Band");
});

test("describeSong tolerates the gaps in old log entries", () => {
  assert.deepEqual(describeSong({ title: "  Untitled  " }), { title: "Untitled", byline: "", album: "", composer: "" });
  assert.deepEqual(describeSong(null), { title: "", byline: "", album: "", composer: "" });
});

test("normalizeSongs returns plays oldest first with the day they aired at the station", () => {
  const songs = normalizeSongs(dayPayload);
  assert.equal(songs.length, 9);
  assert.equal(songs[0].title, "I Got Rhythm");
  assert.equal(songs[0].dayKey, "2019-07-03");
  assert.equal(songs[0].startMs, Date.parse("2019-07-04T05:58:45.901Z"));
  assert.equal(songs[0].programName, "The Cutting Edge");
  assert.equal(songs[0].programLink, "https://www.kcbx.org/show/the-cutting-edge");
  assert.equal(songs.at(-1).title, "Bayou Magic");
  assert.equal(songs.at(-1).dayKey, "2019-07-04");
});

test("normalizeSongs drops repeats of the same play and entries with no title or time", () => {
  const [first] = dayPayload.songs;
  const untitled = structuredClone(first);
  untitled.song.title = "";
  const untimed = structuredClone(first);
  untimed.song.start = null;
  assert.equal(normalizeSongs({ songs: [first, first, untitled, untimed] }).length, 1);
  assert.deepEqual(normalizeSongs({}), []);
  assert.deepEqual(normalizeSongs(undefined), []);
});

test("songsOnDay leaves out the tail of the night before", () => {
  const songs = songsOnDay(normalizeSongs(dayPayload), "2019-07-04");
  assert.deepEqual(songs.map((song) => song.title), ["Love for Sale (feat. Eric Alexander)", "Somewhere", "Limbo Jazz", "Bayou Magic"]);
});

test("groupByProgramRun keeps each stretch of a show together, newest stretch first", () => {
  const runs = groupByProgramRun(normalizeSongs(dayPayload));
  assert.deepEqual(runs.map((run) => run.programName), ["Jazz Liner Notes", "The Cutting Edge"]);
  assert.equal(runs[0].songs.length, 4);
  assert.equal(runs[0].songs[0].title, "Bayou Magic", "newest song first inside a run");
  assert.equal(runs[1].songs.length, 5);
  assert.equal(runs[1].programLink, "https://www.kcbx.org/show/the-cutting-edge");
});

test("groupByProgramRun starts a new run when a show comes back later in the day", () => {
  const play = (title, programName, startMs) => ({ title, programName, programLink: null, startMs });
  const runs = groupByProgramRun([play("one", "Morning Edition", 1), play("two", "The Morning Cup", 2), play("three", "Morning Edition", 3)]);
  assert.deepEqual(runs.map((run) => run.programName), ["Morning Edition", "The Morning Cup", "Morning Edition"]);
});
