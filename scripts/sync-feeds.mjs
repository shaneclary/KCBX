#!/usr/bin/env node
// Refreshes data/feeds.json: local and NPR news headlines, the week's program highlights, the newest episodes of each
// KCBX-made show, and upcoming community events.
//
// Why a snapshot: kcbx.org publishes these as RSS feeds and a web page, and
// browsers on another address are not allowed to read them directly. (The live
// schedule and song log need no snapshot; the page reads those itself.) A host
// that can run api/feeds.js serves the same thing fresh; this file is what
// every other host shows, and what fills any gap in the fresh answer.
//
//   npm run sync
//
// A source that fails keeps its previous contents, and the script exits 1 so
// whoever runs it notices. No dependencies; needs Node 22 or newer.
import { readFile, writeFile } from "node:fs/promises";
import { gatherFeeds, createFetchText } from "./lib/gather.mjs";
import { stationDateKey } from "../src/time.js";

const OUTPUT_FILE = new URL("../data/feeds.json", import.meta.url);
const REQUEST_TIMEOUT_MS = 30_000;

async function readPrevious() {
  try {
    return JSON.parse(await readFile(OUTPUT_FILE, "utf8"));
  } catch {
    return undefined;
  }
}

const syncedAt = new Date();
const { news, npr, highlights, shows, events, failures } = await gatherFeeds({
  fetchText: createFetchText(REQUEST_TIMEOUT_MS),
  readOnDateKey: stationDateKey(syncedAt.getTime()),
  previous: await readPrevious(),
});

const snapshot = {
  about: "Snapshot of public kcbx.org feeds, written by scripts/sync-feeds.mjs. Do not edit by hand.",
  syncedAt: syncedAt.toISOString(),
  news,
  npr,
  highlights,
  shows,
  events,
};
await writeFile(OUTPUT_FILE, `${JSON.stringify(snapshot, null, 2)}\n`);

console.log(`news stories:  ${news.length}`);
console.log(`NPR stories:   ${npr.length}`);
console.log(`highlight days: ${highlights.length}`);
for (const show of shows) console.log(`episodes:      ${String(show.episodes.length).padStart(2)}  ${show.title}`);
console.log(`events:        ${events.length}`);
console.log(`written:       data/feeds.json at ${snapshot.syncedAt}`);

if (failures.length > 0) {
  console.error(`\n${failures.length} source(s) failed and kept their previous contents:`);
  for (const failure of failures) console.error(`  ${failure.source}: ${failure.reason}`);
  process.exitCode = 1;
}
