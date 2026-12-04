// What is happening around the Central Coast, and how to take part in the station.
import { el, outboundLink, replaceChildren } from "../dom.js";
import { LINKS, STATION } from "../config.js";
import { pageHeader, sectionHead, eventRow, loadingNote, problemNote, siteFooter } from "../ui.js";
import { upcomingEvents } from "../feeds.js";
import { stationDateKey } from "../time.js";

const FEWEST_EVENTS_FOR_A_FILTER = 2;
const MOST_FILTERS = 5;

const WAYS_TO_TAKE_PART = [
  {
    title: "Volunteer",
    text: "Hundreds of people give the station their time each year: answering phones during the spring and fall pledge drives, working the Live Oak Music Festival in June, and helping the newsroom.",
    link: LINKS.volunteer,
    linkLabel: "How to volunteer",
  },
  {
    title: "Live Oak Music Festival",
    text: "Three days of music every June, and the station's annual fundraiser since 1989. The 38th was held at El Chorro Regional Park in 2026.",
    link: LINKS.liveOak,
    linkLabel: "liveoakfest.org",
  },
  {
    title: "Put your event on the calendar",
    text: "Concerts, classes, exhibits, markets, meetings. The community calendar is open to listings from across the region.",
    link: LINKS.submitEvent,
    linkLabel: "Submit an event",
  },
  {
    title: "Get the weekly program update",
    text: "What's coming up on the air this week, by email.",
    link: LINKS.newsletter,
    linkLabel: "Sign up",
  },
];

export function renderCommunity(container, { loadFeeds }) {
  let events = null;
  let chosenCategory = "All";
  let isGone = false;

  const filterRow = el("div", { class: "chip-row", role: "group", "aria-label": "Kind of event" });
  const listing = el("div", {}, loadingNote("Getting the calendar…"));

  container.append(
    pageHeader({ title: "Community", lead: "What's on around the Central Coast, and how to be part of the station." }),
    el(
      "div",
      { class: "page" },
      el("section", { class: "block is-first" }, sectionHead("Around the Central Coast", outboundLink(LINKS.calendar, "Full calendar at kcbx.org")), filterRow, listing),
      el(
        "section",
        { class: "block" },
        sectionHead("Take part"),
        el(
          "ul",
          { class: "plain-list part-list" },
          WAYS_TO_TAKE_PART.map((way) =>
            el("li", { class: "part-row" }, el("h3", {}, way.title), el("p", {}, way.text), el("p", {}, outboundLink(way.link, way.linkLabel))),
          ),
        ),
      ),
      el(
        "section",
        { class: "block" },
        sectionHead("Talk to the station"),
        el(
          "dl",
          { class: "contact-list" },
          el("dt", {}, "Tell the newsroom something"),
          el("dd", {}, el("a", { href: `mailto:${STATION.newsroomEmail}` }, STATION.newsroomEmail)),
          el("dt", {}, "Everything else"),
          el("dd", {}, el("a", { href: `mailto:${STATION.generalEmail}` }, STATION.generalEmail)),
          el("dt", {}, "Call"),
          el("dd", {}, el("a", { href: `tel:${STATION.phone.replace(/[^\d]/g, "")}` }, STATION.phone)),
          el("dt", {}, "Visit"),
          el("dd", {}, STATION.address),
        ),
        el("p", { class: "aside-link" }, outboundLink(LINKS.people, "The people of KCBX")),
      ),
    ),
    siteFooter(),
  );

  function chooseCategory(category) {
    chosenCategory = category;
    draw();
  }

  function draw() {
    if (!events) return;
    const eventCountByCategory = new Map();
    for (const event of events) {
      for (const category of event.categories) eventCountByCategory.set(category, (eventCountByCategory.get(category) ?? 0) + 1);
    }
    const categories = [...eventCountByCategory]
      .filter(([category, eventCount]) => eventCount >= FEWEST_EVENTS_FOR_A_FILTER && category !== "General")
      .sort(([, firstCount], [, secondCount]) => secondCount - firstCount)
      .slice(0, MOST_FILTERS)
      .map(([category]) => category);

    const focusedCategory = filterRow.contains(document.activeElement) ? document.activeElement.textContent : null;
    replaceChildren(
      filterRow,
      ["All", ...categories].map((category) =>
        el("button", { class: "chip", type: "button", "aria-pressed": String(category === chosenCategory), onclick: () => chooseCategory(category) }, category),
      ),
    );
    if (focusedCategory) [...filterRow.children].find((chip) => chip.textContent === focusedCategory)?.focus({ preventScroll: true });

    const shownEvents = chosenCategory === "All" ? events : events.filter((event) => event.categories.includes(chosenCategory));
    replaceChildren(listing, el("ul", { class: "plain-list event-list is-full" }, shownEvents.map((event) => eventRow(event))));
  }

  loadFeeds().then((feeds) => {
    if (isGone) return;
    const stillToCome = upcomingEvents(feeds?.events, stationDateKey(Date.now()));
    if (stillToCome.length === 0) {
      replaceChildren(filterRow);
      replaceChildren(
        listing,
        problemNote(feeds ? "The calendar here is out of date." : "The calendar didn't load.", { fallbackLink: outboundLink(LINKS.calendar, "See what's on at kcbx.org") }),
      );
      return;
    }
    events = stillToCome;
    draw();
  });

  return () => {
    isGone = true;
  };
}
