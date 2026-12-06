import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseRssItems, parseRssChannel, toEpisode, toStory, parseCalendarEvents, eventDateKey, plainText, personName, parseDurationSeconds } from "../scripts/lib/parse.mjs";

const readFixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

test("plainText removes markup, decodes entities and squeezes whitespace", () => {
  assert.equal(plainText("<p>Wildfire &amp; flood\n readiness.</p><p>Air date</p>"), "Wildfire & flood readiness. Air date");
  assert.equal(plainText("It&apos;s &quot;free&quot; &#8211; really &#x2014; yes"), "It's \"free\" – really — yes");
  assert.equal(plainText("<![CDATA[<b>Bold</b> move]]>"), "Bold move");
  assert.equal(plainText(undefined), "");
});

test("personName keeps the name and never the email address", () => {
  assert.equal(personName("host@example.org (Kris Kington-Barker)"), "Kris Kington-Barker");
  assert.equal(personName("Kris Kington-Barker"), "Kris Kington-Barker");
  assert.equal(personName("host@example.org"), "");
  assert.equal(personName(""), "");
});

test("parseDurationSeconds reads seconds or clock notation", () => {
  assert.equal(parseDurationSeconds("3535"), 3535);
  assert.equal(parseDurationSeconds("58:55"), 3535);
  assert.equal(parseDurationSeconds("1:02:03"), 3723);
  assert.equal(parseDurationSeconds(""), 0);
  assert.equal(parseDurationSeconds("soon"), 0);
});

test("parseRssItems reads every item in a feed", () => {
  const items = parseRssItems(readFixture("podcast-feed.xml"));
  assert.equal(items.length, 3);
  assert.equal(items[0].title, "How the Central Coast Prepares for Emergencies");
  assert.equal(items[0].enclosureUrl, "https://cpa.ds.npr.org/s27/audio/2026/11/ccv-11-12-26.mp3");
  assert.equal(items[1].title, "Infinite Music – music education for community youth");
  assert.equal(items[2].enclosureUrl, "");
});

test("toEpisode shapes a podcast item for the player and drops items with no audio", () => {
  const [first, second, third] = parseRssItems(readFixture("podcast-feed.xml"));
  assert.deepEqual(toEpisode(first), {
    title: "How the Central Coast Prepares for Emergencies",
    link: "https://www.kcbx.org/podcast/central-coast-voices/2026-11-12/how-the-central-coast-prepares-for-emergencies",
    publishedAt: "2026-11-12T21:00:00.000Z",
    durationSeconds: 3535,
    audioUrl: "https://cpa.ds.npr.org/s27/audio/2026/11/ccv-11-12-26.mp3",
    summary: "Host Kris Kington-Barker speaks with guests about wildfire & flood readiness. Air date 11-12-2026",
    host: "Kris Kington-Barker",
  });
  assert.equal(toEpisode(second).durationSeconds, 3535);
  assert.equal(toEpisode(second).summary, "A non-profit supporting musical education. It's \"free\" for families.");
  assert.equal(toEpisode(third), null);
});

test("toStory shapes a news item with its reporter", () => {
  const stories = parseRssItems(readFixture("news-feed.xml")).map(toStory);
  assert.equal(stories.length, 2);
  assert.deepEqual(stories[0], {
    title: "New e-bike crash data could help with safety plans",
    link: "https://www.kcbx.org/government-and-politics/2026-12-03/new-e-bike-crash-data-could-help-with-safety-plans",
    publishedAt: "2026-12-04T01:59:57.000Z",
    summary: "Initial data for e-bike collisions in SLO County is from January to August of this year.",
    reporter: "Myriam-Fernanda Alcala",
  });
  assert.equal(stories[1].title, "SLO County voters used drop boxes ‘more than any other election’");
});

test("toStory refuses an item whose link is not a web address", () => {
  assert.equal(toStory({ title: "Bad", link: "javascript:alert(1)", pubDate: "Fri, 04 Dec 2026 01:59:57 GMT" }), null);
});

test("parseCalendarEvents reads the listing the station publishes", () => {
  const events = parseCalendarEvents(readFixture("calendar-page.html"), "2026-12-03");
  assert.equal(events.length, 2);
  assert.deepEqual(events[0], {
    title: "Deck the Barn!",
    link: "https://www.kcbx.org/community-calendar/event/deck-the-barn-29-10-2026-18-24-57",
    dateKey: "2026-12-03",
    dateLabel: "Dec 03",
    weekday: "Thursday",
    venue: "Octagon Barn",
    price: "Free",
    when: "04:00 PM - 08:00 PM on Thu, 3 Dec 2026",
    categories: ["Community Events"],
    summary: "Holiday market and barn lighting with The Land Conservancy of San Luis Obispo County. Market: 4:00 to 8:00 pm Lighting Ceremony: 7:00 pm",
  });
  assert.equal(events[1].title, "Art of Tea: History, Culture, Tasting and More");
  assert.equal(events[1].price, "$80");
  assert.deepEqual(events[1].categories, ["Classes/Workshops", "Community Events", "General"]);
  assert.equal(events[1].summary, "A morning class on tea history, culture & tasting.");
});

test("parseCalendarEvents returns nothing, rather than guessing, when the markup changes", () => {
  assert.deepEqual(parseCalendarEvents("<html><body><p>Redesigned!</p></body></html>"), []);
});

test("eventDateKey gives a year to the calendar's month-and-day labels", () => {
  assert.equal(eventDateKey("Dec 03", "2026-12-03"), "2026-12-03");
  assert.equal(eventDateKey("Dec 31", "2026-12-03"), "2026-12-31");
  assert.equal(eventDateKey("Jan 02", "2026-12-28"), "2027-01-02", "January listed in late December is next year");
  assert.equal(eventDateKey("Nov 29", "2026-12-03"), "2026-11-29", "a long-running exhibit can show a start date just past");
  assert.equal(eventDateKey("Sometime", "2026-12-03"), "");
  assert.equal(eventDateKey("", "2026-12-03"), "");
});

test("parseRssChannel reads the feed's own title, link and description", () => {
  assert.deepEqual(parseRssChannel(readFixture("podcast-feed.xml")), {
    title: "Central Coast Voices",
    link: "https://www.kcbx.org/podcast/central-coast-voices",
    about: "Conversations with people who make the Central Coast work.",
  });
});

test("the weekly program highlights page becomes days of shows, each with its time and a line", async () => {
  const { parseProgramHighlights } = await import("../scripts/lib/parse.mjs");
  const { readFileSync } = await import("node:fs");
  const html = readFileSync(new URL("./fixtures/highlights-page.html", import.meta.url), "utf8");
  const days = parseProgramHighlights(html);
  assert.deepEqual(days.map((day) => day.day), ["Friday 12/4", "Saturday 12/5"]);
  const first = days[0].items[0];
  assert.equal(first.time, "NOON – 1:00 PM");
  assert.equal(first.show, "Fresh Air", "the trailing ellipsis is dropped");
  assert.match(first.text, /^This week on Fresh Air, listen back/);
  assert.equal(days[1].items.length, 2);
  assert.match(days[1].items[0].text, /Don’t Tell Me!, the panelists/, "italic titles leave no stray space before punctuation");
  assert.ok(days.flatMap((day) => day.items).every((item) => item.show && item.time && !item.text.includes("<")));
  assert.deepEqual(parseProgramHighlights("<html><body>A redesigned page</body></html>"), [], "an unreadable page gives nothing, not nonsense");
});
