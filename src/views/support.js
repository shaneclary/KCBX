// Every way to support the station. Giving itself always happens on kcbx.org.
import { el, outboundLink } from "../dom.js";
import { WAYS_TO_GIVE, CHARITY, STATION } from "../config.js";
import { pageHeader, sectionHead, linkCards, siteFooter } from "../ui.js";

export function renderSupport(container) {
  container.append(
    pageHeader({ title: "Support KCBX", lead: "Listener-supported since 1975. Every way to give, each done on the station's own site." }),
    el(
      "div",
      { class: "page" },
      el(
        "section",
        { class: "block is-first" },
        sectionHead("Ways to give"),
        linkCards(WAYS_TO_GIVE),
      ),
      el(
        "section",
        { class: "block" },
        sectionHead("Where it goes"),
        el(
          "p",
          { class: "prose" },
          `${STATION.name} is a registered nonprofit, 501(c)(3), tax ID ${CHARITY.taxId}. ${CHARITY.rating}. `,
          outboundLink(CHARITY.link, "See the rating"),
          ".",
        ),
        el("p", { class: "prose" }, "Volunteering counts too: ", el("a", { href: "#/community" }, "ways to take part"), "."),
      ),
    ),
    siteFooter(),
  );
  return () => {};
}
