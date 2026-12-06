// Local shows on demand: the newest episodes of each KCBX production, playable
// in the same player as the live radio.
import { el, outboundLink, replaceChildren } from "../dom.js";
import { LINKS, podcastFeedUrl } from "../config.js";
import { stationDateKey, formatDayLabel } from "../time.js";
import { pageHeader, episodeRow, redrawEpisodeRows, loadingNote, problemNote, siteFooter } from "../ui.js";
import { newestEpisodes } from "../feeds.js";

const NEWEST_ACROSS_ALL_SHOWS = 24;

export function renderEpisodes(container, { player, loadFeeds, query }) {
  let shows = null;
  let chosenSlug = query.get("show") ?? "all";
  let isGone = false;

  const filterRow = el("div", { class: "chip-row", role: "group", "aria-label": "Show" });
  const showAbout = el("div", { class: "show-about" });
  const listing = el("div", { class: "episode-listing" }, loadingNote("Getting the latest episodes…"));
  const episodeList = el("ul", { class: "plain-list episode-list" });
  const snapshotNote = el("p", { class: "note note-quiet" });

  container.append(
    pageHeader({ title: "Local shows, on demand", lead: "Made here on the Central Coast. Start one and keep browsing; it keeps playing." }),
    el("div", { class: "page" }, filterRow, showAbout, listing, snapshotNote),
    siteFooter(),
  );

  function chooseShow(slug) {
    chosenSlug = slug;
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/episodes${slug === "all" ? "" : `?show=${encodeURIComponent(slug)}`}`);
    drawFilters();
    drawEpisodes();
  }

  function chosenShow() {
    return shows.find((show) => show.slug === chosenSlug) ?? null;
  }

  function drawFilters() {
    if (!shows) return;
    if (chosenSlug !== "all" && !chosenShow()) chosenSlug = "all";
    const focusedSlug = filterRow.contains(document.activeElement) ? document.activeElement.dataset.slug : null;
    replaceChildren(
      filterRow,
      [{ slug: "all", shortTitle: "All shows" }, ...shows].map((show) =>
        el("button", { class: "chip", type: "button", "data-slug": show.slug, "aria-pressed": String(show.slug === chosenSlug), onclick: () => chooseShow(show.slug) }, show.shortTitle ?? show.title),
      ),
    );
    if (focusedSlug) [...filterRow.children].find((chip) => chip.dataset.slug === focusedSlug)?.focus({ preventScroll: true });

    const show = chosenShow();
    replaceChildren(
      showAbout,
      el("h2", { class: "show-heading" }, show ? show.title : "Newest from every show"),
      show && el("p", { class: "show-about-text" }, show.about),
      show?.link && el("p", { class: "aside-link" }, outboundLink(show.link, `Every ${show.title} episode at kcbx.org`), " · ", outboundLink(podcastFeedUrl(show.slug), "Subscribe: podcast feed (RSS)", { "aria-label": `Subscribe: podcast feed (RSS) for ${show.title}` })),
    );
  }

  /** Redrawn whenever the player changes, so the row that is playing shows a pause button. */
  function drawEpisodes() {
    if (!shows) return;
    const show = chosenShow();
    // Everything from every show at once is a very long page; one show's list is not.
    const picked = newestEpisodes(show ? [show] : shows, { count: show ? show.episodes.length : NEWEST_ACROSS_ALL_SHOWS });
    if (picked.length === 0) {
      replaceChildren(listing, problemNote("No episodes to show right now.", { fallbackLink: outboundLink(LINKS.onDemand, "Listen on demand at kcbx.org") }));
      return;
    }
    if (episodeList.parentNode !== listing) replaceChildren(listing, episodeList);
    redrawEpisodeRows(episodeList, picked.map((pick) => episodeRow(pick.show, pick.episode, { player, showName: !show })));
  }

  const onPlayerChange = () => drawEpisodes();
  player.addEventListener("statechange", onPlayerChange);

  loadFeeds().then((feeds) => {
    if (isGone) return;
    if (!feeds) {
      replaceChildren(listing, problemNote("The episode list didn't load.", { fallbackLink: outboundLink(LINKS.onDemand, "Listen on demand at kcbx.org") }));
      return;
    }
    shows = feeds.shows.filter((show) => show.episodes.length > 0);
    const todayKey = stationDateKey(Date.now());
    snapshotNote.textContent = `Pick a show to see its newest twenty episodes. This list was last refreshed ${formatDayLabel(stationDateKey(Date.parse(feeds.syncedAt)), todayKey).toLowerCase()}; older episodes live at kcbx.org.`;
    drawFilters();
    drawEpisodes();
  });

  return () => {
    isGone = true;
    player.removeEventListener("statechange", onPlayerChange);
  };
}
