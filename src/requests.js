// Reaching the station about what is on: who a listener's email goes to, what
// it opens saying, and the rules a note would have to pass. Nothing here touches
// the page; the views use it.
import { REQUEST_LINES, STATION } from "./config.js";
import { formatClockExact, formatLongDate, stationDateKey } from "./time.js";

/** The last part of a show page's address: ".../show/morning-cup" gives "morning-cup". */
export function showSlug(showPageAddress) {
  let pathParts;
  try {
    pathParts = new URL(showPageAddress).pathname.split("/").filter(Boolean);
  } catch {
    return null;
  }
  return pathParts.length > 0 ? pathParts.at(-1).toLowerCase() : null;
}

/**
 * Where a request or a comment about `program` should go: to the show, if its
 * own page invites listeners to write in while it is on, otherwise to the
 * station. A show is matched by its page, which outlasts a change of name.
 */
export function requestLineFor(program, showLines = REQUEST_LINES, station = STATION) {
  const showLine = program?.link ? showLines[showSlug(program.link)] : undefined;
  if (!showLine) return { goesTo: "station", email: station.generalEmail, phone: station.phone };
  return { goesTo: "show", showName: program.name, invites: showLine.invites, email: showLine.email, phone: showLine.phone };
}

/**
 * An address that opens the listener's own email, already addressed and saying
 * what was on. The listener's words go first, so that is where the body starts.
 * @param {{line: {email: string}, channelName: string, program: {name: string}|null,
 *   song: {title: string, byline: string}|null, heardAtMs: number}} whatWasOn
 */
export function requestEmailLink({ line, channelName, program, song, heardAtMs }) {
  const subject = `A listener's note for ${program ? program.name : STATION.name}`;
  const heardOn = program ? `${program.name} on ${channelName}` : channelName;
  const heardAt = `${formatClockExact(heardAtMs)} on ${formatLongDate(stationDateKey(heardAtMs))}`;
  const playing = song ? ` Playing: "${song.title}"${song.byline ? ` by ${song.byline}` : ""}.` : "";
  const body = `\r\n\r\n\r\nWritten while listening to ${heardOn}, ${heardAt}.${playing}`;
  return `mailto:${line.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function phoneLink(phone) {
  return `tel:${phone.replace(/\D/g, "")}`;
}

// ---- A listener's note ----
// These rules are what keeps a note box from turning into a way for listeners
// to find each other: short, and nothing that leads anywhere else. They would
// run again wherever the notes are kept; a rule only the page enforces is no rule.

export const NOTE_LIMIT = 200;

const EMAIL_ADDRESS = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const AT_HANDLE = /(?:^|\s)@\w{2,}/;
// A web address: one that says so (http, www), a name ending the way sites
// usually do, or any name.something followed by a slash.
const WEB_ADDRESSES = [/\bhttps?:\/\//i, /\bwww\.[\w-]/i, /\b[\w-]{2,}\.(?:com|org|net|edu|gov|info|biz)\b/i, /\b[\w-]{2,}\.[a-z]{2,}\/\S/i];
// A phone number as people write them here: ten digits in threes and a four,
// seven with a dash or a dot, or any run of nine or more. Years, clock times
// and "90.1" are none of these. (No lookbehind: Safari before 16.4 cannot read one.)
const PHONE_NUMBERS = [/(?:^|\D)(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/, /(?:^|\D)\d{3}[.-]\d{4}(?!\d)/, /\d{9,}/];

/**
 * Tidies what a listener typed into one short paragraph and says whether it
 * may go to the studio.
 * @returns {{ok: true, text: string} | {ok: false, problem: string}}
 */
export function checkNote(typed) {
  const text = typed.replace(/\s+/g, " ").trim();
  if (text === "") return { ok: false, problem: "Write your note first." };
  const length = [...text].length; // by character, so an emoji counts once
  if (length > NOTE_LIMIT) return { ok: false, problem: `Notes stop at ${NOTE_LIMIT} characters. This one is ${length}.` };
  if (EMAIL_ADDRESS.test(text) || AT_HANDLE.test(text)) return { ok: false, problem: "Notes can't include email addresses or @ handles." };
  if (WEB_ADDRESSES.some((pattern) => pattern.test(text))) return { ok: false, problem: "Notes can't include links." };
  if (PHONE_NUMBERS.some((pattern) => pattern.test(text))) return { ok: false, problem: "Notes can't include phone numbers." };
  return { ok: true, text };
}
