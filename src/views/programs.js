// Every program on KCBX and KCBX 2 and when it airs, worked out from this week's
// schedule; the station's highlights for the week; and the podcast feeds.
import { el, outboundLink, replaceChildren, announce } from "../dom.js";
import { LINKS, podcastFeedUrl } from "../config.js";
import { filterPrograms } from "../programs.js";
import { firstSentence } from "../format.js";
import { pageHeader, sectionHead, loadingNote, problemNote, siteFooter } from "../ui.js";

export function renderPrograms(container, { loadPrograms, loadFeeds, query }) {
  let programs = null;
  let filterText = (query.get("q") ?? "").trim();
  let chosenDay = null;
  let highlights = [];
  let isGone = false;

  const filterInput = el("input", {
    class: "text-input",
    type: "search",
    id: "program-filter",
    placeholder: "Name, host or kind of music",
    autocomplete: "off",
    enterkeyhint: "search",
    value: filterText,
    oninput: () => {
      filterText = filterInput.value.trim();
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/programs${filterText ? `?q=${encodeURIComponent(filterText)}` : ""}`);
      drawDirectory();
    },
  });
  const filterForm = el(
    "form",
    { class: "search-form", role: "search", onsubmit: (event) => event.preventDefault() },
    el("label", { class: "field-label", for: "program-filter" }, "Find a program"),
    el("div", { class: "search-row" }, filterInput),
  );
  const count = el("p", { class: "note note-quiet", role: "status" });
  const directory = el("div", {}, loadingNote("Reading this week's schedule…"));
  const highlightsBlock = el("section", { class: "block", id: "highlights", tabindex: "-1", hidden: true });
  const podcastsBlock = el("section", { class: "block", id: "podcasts", tabindex: "-1", hidden: true });
  // The list of every program is long; these reach what follows it. Hash links
  // would be read as pages, so they scroll instead.
  const jumpTo = (target) => (event) => {
    event.preventDefault();
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    target.focus({ preventScroll: true });
  };
  const highlightsJump = el("a", { href: "#/programs", hidden: true, onclick: jumpTo(highlightsBlock) }, "This week's highlights");
  const podcastsJump = el("a", { href: "#/programs", hidden: true, onclick: jumpTo(podcastsBlock) }, "Podcasts made here");
  const jumpLinks = el("p", { class: "jump-links" }, highlightsJump, podcastsJump);

  container.append(
    pageHeader({ title: "Programs", lead: "Everything on KCBX and KCBX 2, and when to hear it. Worked out from this week's schedule." }),
    el(
      "div",
      { class: "page" },
      jumpLinks,
      el("section", { class: "block is-first" }, sectionHead("Every program", outboundLink(LINKS.allPrograms, "Programs at kcbx.org")), filterForm, count, directory),
      highlightsBlock,
      podcastsBlock,
      el(
        "p",
        { class: "aside-link" },
        outboundLink(LINKS.newsTalkPrograms, "News and talk programs"),
        " · ",
        outboundLink(LINKS.musicPrograms, "Music programs"),
        " · ",
        outboundLink(LINKS.onDemand, "On demand"),
        " at kcbx.org",
      ),
    ),
    siteFooter(),
  );

  function programRow(program) {
    return el(
      "li",
      { class: "program-row" },
      el("h3", { class: "program-name" }, program.link ? outboundLink(program.link, program.name) : program.name),
      el(
        "ul",
        { class: "plain-list program-times" },
        program.times.map((time) => el("li", {}, el("span", { class: "program-days" }, time.days), ` ${time.clock}`, el("span", { class: "program-channel" }, ` on ${time.channelName}`))),
      ),
      program.description && el("p", { class: "program-about" }, firstSentence(program.description, 200)),
    );
  }

  function drawDirectory() {
    if (!programs) return;
    const shown = filterPrograms(programs, filterText);
    count.textContent = filterText ? `${shown.length} of ${programs.length} programs match “${filterText}”.` : `${programs.length} programs this week.`;
    replaceChildren(
      directory,
      shown.length > 0
        ? el("ul", { class: "plain-list program-list" }, shown.map(programRow))
        : el("p", { class: "note note-quiet" }, "Nothing on the schedule this week matches. ", el("a", { href: `#/search?q=${encodeURIComponent(filterText)}` }, "Search the whole site"), "."),
    );
  }

  function drawHighlights() {
    highlightsBlock.hidden = highlights.length === 0;
    highlightsJump.hidden = highlightsBlock.hidden;
    if (highlights.length === 0) return;
    if (!highlights.some((day) => day.day === chosenDay)) chosenDay = highlights[0].day;
    const day = highlights.find((candidate) => candidate.day === chosenDay);
    replaceChildren(
      highlightsBlock,
      sectionHead("This week's highlights", outboundLink(LINKS.highlights, "At kcbx.org")),
      el(
        "div",
        { class: "chip-row", role: "group", "aria-label": "Day" },
        highlights.map((candidate) =>
          el("button", { class: "chip", type: "button", "aria-pressed": String(candidate.day === chosenDay), onclick: () => chooseDay(candidate.day) }, candidate.day),
        ),
      ),
      el(
        "ul",
        { class: "plain-list highlight-list" },
        day.items.map((item) => el("li", { class: "highlight-row" }, el("p", { class: "highlight-time" }, item.time), el("h3", { class: "highlight-show" }, item.show), item.text && el("p", { class: "highlight-text" }, item.text))),
      ),
    );
  }

  function chooseDay(day) {
    chosenDay = day;
    drawHighlights();
    highlightsBlock.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    announce(`Highlights for ${day}.`);
  }

  function drawPodcasts(shows) {
    podcastsBlock.hidden = shows.length === 0;
    podcastsJump.hidden = podcastsBlock.hidden;
    replaceChildren(
      podcastsBlock,
      sectionHead("Podcasts made here", outboundLink(LINKS.podcastsAndRss, "Every feed at kcbx.org")),
      el("p", { class: "prose" }, "Copy a feed into any podcast app to get new episodes as they come out, or play them here."),
      el(
        "ul",
        { class: "plain-list podcast-list" },
        shows.map((show) =>
          el(
            "li",
            { class: "podcast-row" },
            el("h3", {}, show.title),
            el("p", {}, el("a", { href: `#/episodes?show=${encodeURIComponent(show.slug)}` }, "Play episodes here"), " · ", outboundLink(podcastFeedUrl(show.slug), "Podcast feed (RSS)", { "aria-label": `Podcast feed (RSS) for ${show.title}` })),
          ),
        ),
      ),
    );
  }

  function load() {
    replaceChildren(directory, loadingNote("Reading this week's schedule…"));
    loadPrograms()
      .then((loaded) => {
        if (isGone) return;
        programs = loaded;
        drawDirectory();
      })
      .catch(() => {
        if (isGone) return;
        count.textContent = "";
        replaceChildren(directory, problemNote("The station's schedule service didn't answer.", { retry: load, fallbackLink: outboundLink(LINKS.allPrograms, "See the programs at kcbx.org") }));
      });
  }

  load();
  loadFeeds().then((feeds) => {
    if (isGone || !feeds) return;
    highlights = feeds.highlights ?? [];
    drawHighlights();
    drawPodcasts(feeds.shows ?? []);
  });

  return () => {
    isGone = true;
  };
}
