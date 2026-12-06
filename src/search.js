// Search across everything the site knows: its own pages, the programs on the
// air, news, episodes, events, the station's history, and the station's own
// pages for giving and governance. Songs have their own search (the station's
// log is too big to hold here), so a search always offers to look there too.
import { foldForSearch } from "./programs.js";
import { firstSentence } from "./format.js";

/** The kinds of result, in the order they are shown. */
export const RESULT_KINDS = [
  { kind: "page", label: "On this site" },
  { kind: "program", label: "Programs" },
  { kind: "news", label: "News" },
  { kind: "episode", label: "Episodes" },
  { kind: "event", label: "Events" },
  { kind: "history", label: "Station history" },
  { kind: "station", label: "At kcbx.org" },
];

const MOST_PER_KIND = 8;

function entry(kind, title, detail, href, isExternal = true) {
  return { kind, title, detail: detail ?? "", href, isExternal, titleText: foldForSearch(title), allText: foldForSearch(`${title} ${detail ?? ""}`) };
}

/**
 * @param {{pages?: Array<{title: string, detail: string, href: string}>, programs?: object[], feeds?: object|null,
 *   history?: object[], stationLinks?: Array<{title: string, text: string, link: string}>}} sources
 */
export function buildSearchIndex({ pages = [], programs = [], feeds = null, history = [], stationLinks = [] }) {
  const index = [];
  for (const page of pages) index.push(entry("page", page.title, page.detail, page.href, false));
  for (const program of programs) {
    const when = program.times.map((time) => `${time.days} ${time.clock} on ${time.channelName}`).join("; ");
    const item = entry("program", program.name, [when, firstSentence(program.description, 160)].filter(Boolean).join(". "), `#/programs?q=${encodeURIComponent(program.name)}`, false);
    // The description is searched in full, but only its first sentence is shown.
    item.allText = foldForSearch(`${program.name} ${program.description} ${when}`);
    index.push(item);
  }
  for (const story of feeds?.news ?? []) index.push(entry("news", story.title, story.summary, story.link));
  for (const story of feeds?.npr ?? []) index.push(entry("news", story.title, `NPR. ${story.summary}`, story.link));
  for (const show of feeds?.shows ?? []) {
    for (const episode of show.episodes) {
      index.push(entry("episode", episode.title, `${show.title}. ${episode.summary}`, `#/episodes?show=${encodeURIComponent(show.slug)}`, false));
    }
  }
  for (const event of feeds?.events ?? []) index.push(entry("event", event.title, [event.dateLabel, event.venue, event.summary].filter(Boolean).join(". "), event.link));
  for (const moment of history) index.push(entry("history", `${moment.when}: ${moment.title}`, moment.text, "#/history", false));
  for (const link of stationLinks) index.push(entry("station", link.title, link.text, link.link));
  return index;
}

/**
 * Entries containing every word typed, grouped by kind in RESULT_KINDS order.
 * Within a kind, title matches come first; each kind shows at most `perKind`.
 * @returns {Array<{kind: string, label: string, results: object[], total: number}>}
 */
export function searchIndex(index, text, { perKind = MOST_PER_KIND } = {}) {
  const words = foldForSearch(text).split(" ").filter(Boolean);
  if (words.length === 0) return [];
  const matches = index.filter((item) => words.every((word) => item.allText.includes(word)));
  const inTitle = (item) => words.every((word) => item.titleText.includes(word));
  return RESULT_KINDS.map(({ kind, label }) => {
    const ofKind = matches.filter((item) => item.kind === kind);
    const ordered = [...ofKind.filter(inTitle), ...ofKind.filter((item) => !inTitle(item))];
    return { kind, label, results: ordered.slice(0, perKind), total: ordered.length };
  }).filter((group) => group.total > 0);
}
