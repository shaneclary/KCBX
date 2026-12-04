// What this site is, and what it is not.
import { el, outboundLink } from "../dom.js";
import { STATION } from "../config.js";
import { pageHeader, sectionHead, siteFooter } from "../ui.js";

const SKY_PREVIEWS = [
  ["First light, with the marine layer", "06:40"],
  ["Midday", "12:30"],
  ["Golden hour", "16:15"],
  ["Just after sunset", "17:05"],
  ["Night", "22:00"],
];

export function renderAbout(container) {
  container.append(
    pageHeader({ title: "About this concept", lead: "A listener's sketch of what kcbx.org could be if the radio came first." }),
    el(
      "div",
      { class: "page" },
      el(
        "section",
        { class: "block is-first" },
        sectionHead("What this is"),
        el(
          "p",
          { class: "prose" },
          "This site was made by a listener as a gift to KCBX. It is not run by the station, and nothing here speaks for it. The station's real site is ",
          outboundLink(STATION.officialSite, "kcbx.org"),
          ", and that is where to donate, read the news in full and reach the staff.",
        ),
      ),
      el(
        "section",
        { class: "block" },
        sectionHead("Where everything comes from"),
        el(
          "dl",
          { class: "steps-list" },
          el("dt", {}, "The sound"),
          el("dd", {}, "The station's own public streams, the same ones kcbx.org plays."),
          el("dt", {}, "What's on, the schedule and the song log"),
          el("dd", {}, "Read live from the station's scheduling system each time you look. Nothing is copied or stored here."),
          el("dt", {}, "News, episodes and events"),
          el("dd", {}, "The station's public feeds. Where this site's host can fetch them they are at most about fifteen minutes old; otherwise you see the copy saved when the site was last updated. Every item links back to kcbx.org."),
          el("dt", {}, "Requests and notes"),
          el("dd", {}, "The email and phone buttons open your own email and phone, and what you send goes to the station. The part marked Sketch is a model for the station to try: your taps and notes reach nobody and nothing is kept. Its song search looks in the station's own log, as the Songs page does."),
          el("dt", {}, "The history"),
          el("dd", {}, "Compiled from published sources, linked entry by entry. It needs the station's review."),
        ),
      ),
      el(
        "section",
        { class: "block" },
        sectionHead("What it keeps about you"),
        el(
          "p",
          { class: "prose" },
          "This site keeps nothing about you. There are no accounts, no ads, no trackers and no cookies. Your browser remembers two choices on your own device: which channel you last chose, and whether you want the radio to start when you arrive. To play the radio and show the schedule, your browser talks directly to the station's stream and scheduling services, just as it does on kcbx.org.",
        ),
      ),
      el(
        "section",
        { class: "block" },
        sectionHead("The sky"),
        el(
          "p",
          { class: "prose" },
          "The colours follow the real sun over the transmitter on Cuesta Peak, so the site looks like the Central Coast does when you tune in. See the other hours:",
        ),
        el(
          "ul",
          { class: "plain-list link-list" },
          SKY_PREVIEWS.map(([label, stationTime]) => el("li", {}, el("a", { href: `?at=${stationTime}#/` }, label))),
          el("li", {}, el("a", { href: `${window.location.pathname}#/` }, "Back to the real time")),
        ),
      ),
    ),
    siteFooter(),
  );

  return () => {};
}
