// One search for the whole site. Programs, news, episodes, events, history and
// the station's pages are searched here; songs go to the song log's own search,
// and anything else to kcbx.org's search.
import { el, icon, outboundLink, replaceChildren, announce } from "../dom.js";
import { LINKS, WAYS_TO_GIVE, STATION_RECORDS } from "../config.js";
import { buildSearchIndex, searchIndex } from "../search.js";
import { pageHeader, loadingNote, siteFooter } from "../ui.js";

const SITE_PAGES = [
  { title: "On the air", detail: "What's playing now, what's next, listen live", href: "#/" },
  { title: "Schedule", detail: "This week on KCBX and KCBX 2", href: "#/schedule" },
  { title: "Songs", detail: "Every song played since 2013, playlist, what was that song", href: "#/songs" },
  { title: "Programs", detail: "Every program and when it airs, weekly highlights, podcasts", href: "#/programs" },
  { title: "Local shows on demand", detail: "Episodes, podcasts, listen again", href: "#/episodes" },
  { title: "News", detail: "Central Coast and NPR headlines, newsroom", href: "#/news" },
  { title: "Community", detail: "Events calendar, volunteer, Live Oak Music Festival, newsletter", href: "#/community" },
  { title: "Requests and notes", detail: "Request a song, email or call the station or the show on air", href: "#/requests" },
  { title: "Since 1975", detail: "Station history, timeline, Cuesta Peak", href: "#/history" },
  { title: "Ways to listen", detail: "Frequencies, FM dial, app, smart speaker, stream", href: "#/listen" },
  { title: "Support KCBX", detail: "Donate, membership, vehicle donation, legacy, endowment, underwriting", href: "#/support" },
  { title: "The station", detail: "People, contact, governance, public files, EEO, jobs, privacy, social", href: "#/station" },
];

export function renderSearch(container, { loadFeeds, loadPrograms, query }) {
  let searchText = (query.get("q") ?? "").trim();
  let index = null;
  let isGone = false;

  const searchInput = el("input", {
    class: "text-input",
    type: "search",
    name: "q",
    id: "site-search",
    placeholder: "A program, a story, an event…",
    autocomplete: "off",
    enterkeyhint: "search",
    value: searchText,
    oninput: () => {
      searchText = searchInput.value.trim();
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/search${searchText ? `?q=${encodeURIComponent(searchText)}` : ""}`);
      drawResults();
    },
  });
  const searchForm = el(
    "form",
    {
      class: "search-form",
      role: "search",
      onsubmit: (event) => {
        event.preventDefault();
        drawResults();
        announce(results.querySelector(".search-summary")?.textContent ?? "");
      },
    },
    el("label", { class: "field-label", for: "site-search" }, "Search the site"),
    el("div", { class: "search-row" }, searchInput, el("button", { class: "square-button", type: "submit", "aria-label": "Search" }, icon("search"))),
  );
  const results = el("div", { class: "search-results" });

  container.append(
    pageHeader({ title: "Search", lead: "Programs, news, local episodes, events and the station's history, all at once." }),
    el("div", { class: "page" }, el("section", { class: "block is-first" }, searchForm, results)),
    siteFooter(),
  );

  function resultRow(result) {
    const title = result.isExternal ? outboundLink(result.href, result.title) : el("a", { href: result.href }, result.title);
    return el("li", { class: "result-row" }, el("h3", { class: "result-title" }, title), result.detail && el("p", { class: "result-detail" }, result.detail));
  }

  function elsewhere() {
    const encoded = encodeURIComponent(searchText);
    return el(
      "ul",
      { class: "plain-list search-elsewhere" },
      el("li", {}, el("a", { href: `#/songs?q=${encoded}` }, `Look for “${searchText}” in every song played since 2013`)),
      el("li", {}, outboundLink(`${LINKS.stationSearch}?q=${encoded}`, `Search kcbx.org for “${searchText}”`)),
    );
  }

  function drawResults() {
    if (!searchText) {
      replaceChildren(results, el("p", { class: "note note-quiet" }, "Try a host, a kind of music, a town or a year."));
      return;
    }
    if (!index) {
      replaceChildren(results, loadingNote("Gathering everything to search…"));
      return;
    }
    const groups = searchIndex(index, searchText);
    const total = groups.reduce((sum, group) => sum + group.total, 0);
    replaceChildren(
      results,
      el("p", { class: "search-summary note note-quiet", role: "status" }, total === 0 ? `Nothing here matches “${searchText}”.` : `${total} ${total === 1 ? "match" : "matches"} for “${searchText}”.`),
      groups.map((group) =>
        el(
          "section",
          { class: "result-group" },
          el("h2", { class: "result-group-title" }, group.label, group.total > group.results.length && el("span", { class: "result-more" }, ` (first ${group.results.length} of ${group.total})`)),
          el("ul", { class: "plain-list result-list" }, group.results.map(resultRow)),
        ),
      ),
      el("h2", { class: "result-group-title" }, "Also look"),
      elsewhere(),
    );
  }

  async function readHistory() {
    try {
      const response = await fetch("data/history.json");
      return response.ok ? (await response.json()).entries ?? [] : [];
    } catch {
      return [];
    }
  }

  drawResults();
  Promise.all([loadFeeds(), loadPrograms().catch(() => []), readHistory()]).then(([feeds, programs, history]) => {
    if (isGone) return;
    index = buildSearchIndex({
      pages: SITE_PAGES,
      programs,
      feeds,
      history,
      stationLinks: [...WAYS_TO_GIVE, ...STATION_RECORDS],
    });
    drawResults();
  });

  return () => {
    isGone = true;
  };
}
