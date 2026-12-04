import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { showSlug, requestLineFor, requestEmailLink, phoneLink, checkNote, NOTE_LIMIT } from "../src/requests.js";
import { REQUEST_LINES, STATION } from "../src/config.js";

const STATION_CONTACT = { phone: "(805) 555-0100", generalEmail: "inbox@example.org" };
const SHOW_LINES = { "morning-cup": { invites: "requests and comments", email: "host@example.org", phone: "(805) 555-0142" } };
const MORNING_CUP = { name: "The Morning Cup", link: "https://www.kcbx.org/show/morning-cup" };
const JAZZ_LINER_NOTES = { name: "Jazz Liner Notes", link: "https://www.kcbx.org/show/jazz-liner-notes" };
const STATION_LINE = { goesTo: "station", email: "inbox@example.org", phone: "(805) 555-0100" };

/** Splits a mailto: address into who it goes to, its subject and its body. */
function readEmailLink(link) {
  assert.match(link, /^mailto:/);
  const [recipient, query = ""] = link.slice("mailto:".length).split("?");
  const fields = new URLSearchParams(query);
  return { recipient, subject: fields.get("subject"), body: fields.get("body") };
}

test("showSlug reads the last part of a show page's address", () => {
  assert.equal(showSlug("https://www.kcbx.org/show/morning-cup"), "morning-cup");
  assert.equal(showSlug("https://www.kcbx.org/podcast/central-coast-voices/"), "central-coast-voices");
  assert.equal(showSlug("http://kcbx.org/programs/Road-Home"), "road-home");
  assert.equal(showSlug("https://www.sciencefriday.com/"), null, "a bare site address names no show");
  assert.equal(showSlug(null), null);
  assert.equal(showSlug("not an address"), null);
});

test("a show whose page invites listeners to write in gets its own line while it is on", () => {
  assert.deepEqual(requestLineFor(MORNING_CUP, SHOW_LINES, STATION_CONTACT), {
    goesTo: "show",
    showName: "The Morning Cup",
    invites: "requests and comments",
    email: "host@example.org",
    phone: "(805) 555-0142",
  });
});

test("every other show, and no show at all, goes to the station's general contact", () => {
  assert.deepEqual(requestLineFor(JAZZ_LINER_NOTES, SHOW_LINES, STATION_CONTACT), STATION_LINE);
  assert.deepEqual(requestLineFor(null, SHOW_LINES, STATION_CONTACT), STATION_LINE);
  assert.deepEqual(requestLineFor({ name: "A show with no page", link: null }, SHOW_LINES, STATION_CONTACT), STATION_LINE);
});

test("a show is matched by its page, not by its name", () => {
  const sameNameElsewhere = { name: "The Morning Cup", link: "https://example.org/some-other-show" };
  assert.equal(requestLineFor(sameNameElsewhere, SHOW_LINES, STATION_CONTACT).goesTo, "station");
  const renamedSamePage = { name: "Morning Cup with a new name", link: "https://www.kcbx.org/show/morning-cup" };
  assert.equal(requestLineFor(renamedSamePage, SHOW_LINES, STATION_CONTACT).goesTo, "show");
});

test("the email opens addressed to the right place, saying what was on and when", () => {
  const link = requestEmailLink({
    line: requestLineFor(JAZZ_LINER_NOTES, SHOW_LINES, STATION_CONTACT),
    channelName: "KCBX 90.1 FM",
    program: JAZZ_LINER_NOTES,
    song: { title: "Soul Kiss", byline: "Roberto Fonseca & Vincent Segal" },
    heardAtMs: Date.parse("2026-12-04T07:23:00Z"), // 11:23 PM on Thursday 3 December at the station
  });
  const email = readEmailLink(link);
  assert.equal(email.recipient, "inbox@example.org");
  assert.equal(email.subject, "A listener's note for Jazz Liner Notes");
  assert.match(email.body, /^\r\n\r\n\r\n/, "the listener's own words go first, above what was on");
  assert.equal(
    email.body.trim(),
    'Written while listening to Jazz Liner Notes on KCBX 90.1 FM, 11:23 PM on Thursday, December 3, 2026. Playing: "Soul Kiss" by Roberto Fonseca & Vincent Segal.',
  );
});

test("the email leaves out what it does not know", () => {
  const showOnly = readEmailLink(
    requestEmailLink({ line: STATION_LINE, channelName: "KCBX 90.1 FM", program: { name: "Morning Edition", link: null }, song: null, heardAtMs: Date.parse("2026-12-04T15:05:00Z") }),
  );
  assert.equal(showOnly.subject, "A listener's note for Morning Edition");
  assert.equal(showOnly.body.trim(), "Written while listening to Morning Edition on KCBX 90.1 FM, 7:05 AM on Friday, December 4, 2026.");

  const nothingKnown = readEmailLink(requestEmailLink({ line: STATION_LINE, channelName: "KCBX 2", program: null, song: null, heardAtMs: Date.parse("2026-12-04T15:05:00Z") }));
  assert.equal(nothingKnown.subject, "A listener's note for KCBX");
  assert.equal(nothingKnown.body.trim(), "Written while listening to KCBX 2, 7:05 AM on Friday, December 4, 2026.");

  const songWithNoArtist = readEmailLink(
    requestEmailLink({ line: STATION_LINE, channelName: "KCBX 90.1 FM", program: JAZZ_LINER_NOTES, song: { title: "Untitled", byline: "" }, heardAtMs: Date.parse("2026-12-04T15:05:00Z") }),
  );
  assert.match(songWithNoArtist.body, /Playing: "Untitled"\.$/);
});

test("titles with awkward characters survive the trip into an email address", () => {
  const link = requestEmailLink({
    line: STATION_LINE,
    channelName: "KCBX 90.1 FM",
    program: { name: "Rhythm & Blues? Yes #1", link: null },
    song: { title: 'Rock & Roll "Queen" = 100%', byline: "Añejo + Søn" },
    heardAtMs: Date.parse("2026-12-04T15:05:00Z"),
  });
  assert.doesNotMatch(link.slice("mailto:".length).split("?")[1], /[ "#\n\r]/, "nothing that would end or break the address is left raw");
  const email = readEmailLink(link);
  assert.equal(email.subject, "A listener's note for Rhythm & Blues? Yes #1");
  assert.match(email.body, /Playing: "Rock & Roll "Queen" = 100%" by Añejo \+ Søn\.$/);
});

test("phoneLink keeps only the digits", () => {
  assert.equal(phoneLink("(805) 549-8855"), "tel:8055498855");
});

test("a note is tidied into one short paragraph", () => {
  assert.deepEqual(checkNote("  Loved   that\n\nJoey DeFrancesco set.\t More organ, please!  "), { ok: true, text: "Loved that Joey DeFrancesco set. More organ, please!" });
});

test("an empty note is turned back", () => {
  assert.deepEqual(checkNote("   \n "), { ok: false, problem: "Write your note first." });
});

test(`a note stops at ${NOTE_LIMIT} characters`, () => {
  assert.equal(NOTE_LIMIT, 200);
  assert.equal(checkNote("a".repeat(200)).ok, true);
  assert.deepEqual(checkNote("a".repeat(201)), { ok: false, problem: "Notes stop at 200 characters. This one is 201." });
  assert.equal(checkNote("🎷".repeat(200)).ok, true, "an emoji counts once, however the computer stores it");
});

test("a note cannot carry a link", () => {
  for (const typed of ["More at https://example.com/jazz", "see HTTP://EXAMPLE.COM", "www.example.org has the set list", "it's on kcbx.org", "go to bit.ly/abc123", "Example.COM"]) {
    assert.deepEqual(checkNote(typed), { ok: false, problem: "Notes can't include links." }, typed);
  }
});

test("a note cannot carry an email address or an @ handle", () => {
  for (const typed of ["write me at pat@example.com", "Pat.Smith+radio@mail.example.co.uk", "find me @patplaysjazz", "@pat says hi"]) {
    assert.deepEqual(checkNote(typed), { ok: false, problem: "Notes can't include email addresses or @ handles." }, typed);
  }
});

test("a note cannot carry a phone number", () => {
  for (const typed of ["call 805-549-8855", "(805) 549 8855 after six", "8055498855", "text 549-8855", "+1 805 549 8855", "1.805.549.8855", "my number is 805 549 8855"]) {
    assert.deepEqual(checkNote(typed), { ok: false, problem: "Notes can't include phone numbers." }, typed);
  }
});

test("ordinary talk about music is not mistaken for a link, an address or a phone number", () => {
  for (const typed of [
    "St. Louis Blues, please",
    "Mr. P.C. by Coltrane at 7 p.m.?",
    "Symphony No. 9 in D minor, Op. 125",
    "Listening on 90.1 FM since 1975",
    "That 1959 session, track 7 of 12",
    "The 2026 season opener at 7:30",
    "Play it again @ 9 tomorrow",
    "More jazz.Less talk",
    "Top 100 of 2026",
    "e.g. Monk, Mingus, etc.",
  ]) {
    assert.equal(checkNote(typed).ok, true, typed);
  }
});

test("the station's own contact details are well formed, because a typo here misdirects a listener's email", () => {
  const stationAddress = /^[a-z0-9.]+@kcbx\.org$/;
  const tenDigits = (phone) => phone.replace(/\D/g, "").length === 10;
  assert.match(STATION.generalEmail, stationAddress);
  assert.ok(tenDigits(STATION.phone));
  assert.ok(Object.keys(REQUEST_LINES).length > 0);
  for (const [slug, line] of Object.entries(REQUEST_LINES)) {
    assert.match(slug, /^[a-z0-9-]+$/, `${slug} should be the last part of the show page's address`);
    assert.match(line.email, stationAddress, slug);
    assert.ok(tenDigits(line.phone), `${slug}: ${line.phone}`);
    assert.ok(line.invites.length > 0, slug);
    assert.match(line.source, /^https:\/\/www\.kcbx\.org\//, `${slug} should say which page its details were read from`);
  }
});

// The README names the oldest browsers the site runs in: Safari and iOS 15.4, Firefox 98, Chrome and Edge 92.
// Each of these arrived later than that in at least one of them. The lookbehind is the worst of them: Safari
// before 16.4 cannot even read a file that contains one, which would stop the whole site there.
const NEWER_THAN_THE_OLDEST_BROWSERS = [
  ["a lookbehind in a pattern (Safari 16.4)", /\(\?<[=!]/],
  ["form.requestSubmit (Safari 16)", /\.requestSubmit\(/],
  ["toSorted, toReversed or toSpliced (Safari 16)", /\.to(?:Sorted|Reversed|Spliced)\(/],
  ["Array.fromAsync (Safari 16.4)", /\bArray\.fromAsync\(/],
  ["Object.groupBy or Map.groupBy (Safari 17.4)", /\b(?:Object|Map)\.groupBy\(/],
  ["Promise.withResolvers (Safari 17.4)", /\bPromise\.withResolvers\(/],
  ["findLast or findLastIndex (Chrome 97, Firefox 104)", /\.findLast(?:Index)?\(/],
  ["structuredClone (Chrome 98)", /\bstructuredClone\(/],
  ["Object.hasOwn (Chrome 93)", /\bObject\.hasOwn\(/],
];

test("nothing in the site's code needs a newer browser than the oldest ones the README names", () => {
  const sourceFiles = [...readdirSync(new URL("../src/", import.meta.url)).map((name) => `src/${name}`), ...readdirSync(new URL("../src/views/", import.meta.url)).map((name) => `src/views/${name}`)].filter((path) =>
    path.endsWith(".js"),
  );
  assert.ok(sourceFiles.length > 20);
  for (const path of sourceFiles) {
    const code = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    for (const [feature, pattern] of NEWER_THAN_THE_OLDEST_BROWSERS) {
      assert.doesNotMatch(code, pattern, `${path} uses ${feature}`);
    }
  }
});
