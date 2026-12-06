// The station itself: who runs it, the records it keeps in public, where else to find it.
import { el, outboundLink } from "../dom.js";
import { STATION_RECORDS, SOCIAL, PARTNERS, STATION, LINKS } from "../config.js";
import { pageHeader, sectionHead, linkCards, siteFooter } from "../ui.js";

export function renderStation(container) {
  container.append(
    pageHeader({ title: "The station", lead: `${STATION.name}, ${STATION.fullName}: who runs it, and the records it keeps in public.` }),
    el(
      "div",
      { class: "page" },
      el(
        "section",
        { class: "block is-first" },
        sectionHead("People, records and jobs"),
        linkCards(STATION_RECORDS.map((record) => ({ ...record, linkLabel: `${record.title} at kcbx.org` }))),
      ),
      el(
        "section",
        { class: "block" },
        sectionHead("Find KCBX"),
        el(
          "dl",
          { class: "steps-list" },
          el("dt", {}, "The studio"),
          el("dd", {}, STATION.address, ". ", el("a", { href: `tel:${STATION.phone.replace(/[^\d]/g, "")}` }, STATION.phone), ", ", el("a", { href: `mailto:${STATION.generalEmail}` }, STATION.generalEmail), "."),
          el("dt", {}, "Online"),
          el("dd", {}, SOCIAL.flatMap((account, position) => [position > 0 && ", ", outboundLink(account.link, account.name)]), "."),
          el("dt", {}, "On the air"),
          el("dd", {}, el("a", { href: "#/listen" }, "Every frequency and stream"), "."),
        ),
      ),
      el(
        "section",
        { class: "block" },
        sectionHead("Where the national programs come from"),
        el(
          "p",
          { class: "prose" },
          "KCBX is a member station of NPR, and carries programs from ",
          PARTNERS.flatMap((partner, position) => [position > 0 && (position === PARTNERS.length - 1 ? " and " : ", "), outboundLink(partner.link, partner.name)]),
          ".",
        ),
        el("p", { class: "aside-link" }, outboundLink(LINKS.liveOak, "The Live Oak Music Festival, the station's June fundraiser")),
      ),
    ),
    siteFooter(),
  );
  return () => {};
}
