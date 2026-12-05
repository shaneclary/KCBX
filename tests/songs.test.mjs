import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describeSong, normalizeSongs, songsOnDay, groupByProgramRun, addSearchPage, gatherOlderPlays } from "../src/songs.js";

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

// ---- Search results, page by page ----
// The log answers a search 20 plays at a time, newest first, with a cursor for the next older page.
/** A stand-in log of `count` plays of one song, an hour apart, ending at noon on 1 December 2026. */
function standInLog(count, { pageSize = 20, failOnPage = null } = {}) {
  const plays = Array.from({ length: count }, (_, index) => {
    const startUtc = new Date(Date.parse("2026-12-01T20:00:00Z") - index * 3_600_000).toISOString();
    return { programName: "Night Train", song: { title: `Play ${index + 1}`, artist: ["Ella Fitzgerald"], start: { utc: startUtc, local: startUtc.slice(0, 19) } } };
  }); // newest first
  const asked = [];
  async function fetchOlder(cursor) {
    asked.push(cursor);
    const from = Number(cursor);
    if (failOnPage !== null && asked.length === failOnPage) throw new Error("the log stopped answering");
    const page = plays.slice(from, from + pageSize).reverse(); // the log lists a page oldest first
    return { songs: page, previousCursor: from + pageSize < count ? String(from + pageSize) : null };
  }
  return { fetchOlder, asked, firstPage: () => fetchOlder("0") };
}

test("addSearchPage adds a page newest first, skips plays already shown, and keeps the cursor for older plays", async () => {
  const log = standInLog(45);
  const first = addSearchPage([], await log.firstPage());
  assert.equal(first.plays.length, 20);
  assert.equal(first.plays[0].title, "Play 1");
  assert.equal(first.olderCursor, "20");
  assert.equal(first.addedCount, 20);
  const again = addSearchPage(first.plays, await log.fetchOlder("0"));
  assert.equal(again.plays.length, 20, "the same page twice adds nothing");
  assert.equal(again.olderCursor, null, "a page with nothing new is the end of the log");
});

test("gatherOlderPlays keeps going to the end of the log", async () => {
  const log = standInLog(65);
  const start = addSearchPage([], await log.firstPage());
  const pagesSeen = [];
  const gathered = await gatherOlderPlays({ fetchOlder: log.fetchOlder, plays: start.plays, olderCursor: start.olderCursor, mostPages: 50, onPage: (plays) => pagesSeen.push(plays.length) });
  assert.equal(gathered.plays.length, 65);
  assert.equal(gathered.plays.at(-1).title, "Play 65");
  assert.equal(gathered.olderCursor, null);
  assert.equal(gathered.endedBecause, "end");
  assert.deepEqual(pagesSeen, [40, 60, 65]);
});

test("gatherOlderPlays stops at its page limit and leaves the cursor for later", async () => {
  const log = standInLog(500);
  const start = addSearchPage([], await log.firstPage());
  const gathered = await gatherOlderPlays({ fetchOlder: log.fetchOlder, plays: start.plays, olderCursor: start.olderCursor, mostPages: 3 });
  assert.equal(gathered.plays.length, 80);
  assert.equal(gathered.olderCursor, "80");
  assert.equal(gathered.endedBecause, "limit");
  assert.equal(log.asked.length, 4, "the first page and three more");
});

test("gatherOlderPlays stops when asked, between pages", async () => {
  const log = standInLog(500);
  const start = addSearchPage([], await log.firstPage());
  let pages = 0;
  const gathered = await gatherOlderPlays({ fetchOlder: log.fetchOlder, plays: start.plays, olderCursor: start.olderCursor, mostPages: 50, onPage: () => pages++, shouldStop: () => pages >= 2 });
  assert.equal(gathered.plays.length, 60);
  assert.equal(gathered.endedBecause, "stopped");
  assert.equal(gathered.olderCursor, "60");
});

test("gatherOlderPlays keeps what it found when the log stops answering", async () => {
  const log = standInLog(500, { failOnPage: 3 });
  const start = addSearchPage([], await log.firstPage());
  const gathered = await gatherOlderPlays({ fetchOlder: log.fetchOlder, plays: start.plays, olderCursor: start.olderCursor, mostPages: 50 });
  assert.equal(gathered.plays.length, 40);
  assert.equal(gathered.endedBecause, "failed");
  assert.equal(gathered.olderCursor, "40", "so the listener can try again from where it stopped");
});

test("gatherOlderPlays does nothing when there is nothing older", async () => {
  const log = standInLog(5);
  const gathered = await gatherOlderPlays({ fetchOlder: log.fetchOlder, plays: [], olderCursor: null, mostPages: 50 });
  assert.equal(gathered.endedBecause, "end");
  assert.equal(log.asked.length, 0);
});
