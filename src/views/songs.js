// "What was that song?" Every song the station has logged since 2013, by day or by search.
import { el, icon, outboundLink, replaceChildren, announce } from "../dom.js";
import { CHANNELS, PLAYLIST_LOG_BEGINS } from "../config.js";
import { fetchSongsForDay, searchSongs } from "../cadence.js";
import { normalizeSongs, songsOnDay, groupByProgramRun, addSearchPage, gatherOlderPlays } from "../songs.js";
import { stationDateKey, shiftDateKey, dateKeyYearsAgo, formatLongDate, formatClockExact } from "../time.js";
import { pageHeader, songRow, loadingNote, problemNote, note, siteFooter } from "../ui.js";

const SHORTEST_SEARCH = 2;
// "Show all" asks for up to this many more pages of 20 at once: 1,000 plays, about half a minute.
// Some artists have more plays than that since 2013; "Show more" carries on from there.
const MOST_PAGES_AT_ONCE = 50;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function renderSongs(container, { query }) {
  const channel = CHANNELS.main;
  const todayKey = stationDateKey(Date.now());
  const requestedDate = query.get("date");
  let shownDayKey = DATE_KEY_PATTERN.test(requestedDate ?? "") && requestedDate >= PLAYLIST_LOG_BEGINS && requestedDate <= todayKey ? requestedDate : todayKey;
  let searchText = (query.get("q") ?? "").trim();
  let searchResults = [];
  let olderCursor = null;
  let isShowingAll = false;
  let stopAsked = false;
  let requestNumber = 0; // answers to superseded requests are dropped
  let isGone = false;

  // ---- Controls ----
  const searchInput = el("input", {
    class: "text-input",
    type: "search",
    name: "q",
    id: "song-search",
    placeholder: "Artist or song title",
    autocomplete: "off",
    enterkeyhint: "search",
    value: searchText,
  });
  const searchForm = el(
    "form",
    { class: "search-form", role: "search", onsubmit: onSearchSubmitted },
    el("label", { class: "field-label", for: "song-search" }, "Search the whole log"),
    el("div", { class: "search-row" }, searchInput, el("button", { class: "square-button", type: "submit", "aria-label": "Search" }, icon("search"))),
  );

  const dateInput = el("input", { class: "text-input date-input", type: "date", id: "song-date", min: PLAYLIST_LOG_BEGINS, max: todayKey, value: shownDayKey, onchange: onDatePicked });
  const previousDayButton = el("button", { class: "square-button", type: "button", "aria-label": "The day before", onclick: () => showDay(shiftDateKey(shownDayKey, -1)) }, icon("left"));
  const nextDayButton = el("button", { class: "square-button", type: "button", "aria-label": "The day after", onclick: () => showDay(shiftDateKey(shownDayKey, 1)) }, icon("right"));
  const jumps = [
    ["Today", todayKey],
    ["Yesterday", shiftDateKey(todayKey, -1)],
    ["A year ago", dateKeyYearsAgo(todayKey, 1)],
    ["Five years ago", dateKeyYearsAgo(todayKey, 5)],
    ["Ten years ago", dateKeyYearsAgo(todayKey, 10)],
  ].filter(([, dayKey]) => dayKey >= PLAYLIST_LOG_BEGINS);
  const jumpButtons = jumps.map(([label, dayKey]) => el("button", { class: "chip", type: "button", "data-day": dayKey, onclick: () => showDay(dayKey) }, label));
  const dayControls = el(
    "div",
    { class: "day-controls" },
    el("label", { class: "field-label", for: "song-date" }, "Or pick a day"),
    el("div", { class: "date-row" }, previousDayButton, dateInput, nextDayButton),
    el("div", { class: "chip-row" }, jumpButtons),
  );

  const resultsHeading = el("h2", { class: "results-heading", tabindex: "-1" });
  const resultsSummary = el("p", { class: "results-summary" });
  const results = el("div", { class: "song-results" });

  container.append(
    pageHeader({
      title: "What was that song?",
      lead: `Every song ${channel.name} has logged since June ${PLAYLIST_LOG_BEGINS.slice(0, 4)}.`,
    }),
    el("div", { class: "page" }, searchForm, dayControls, resultsHeading, resultsSummary, results),
    siteFooter(),
  );

  // ---- Actions ----
  function rememberInAddress(parameters) {
    const search = new URLSearchParams(parameters).toString();
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/songs${search ? `?${search}` : ""}`);
  }

  function onSearchSubmitted(submitEvent) {
    submitEvent.preventDefault();
    const typed = searchInput.value.trim();
    if (typed === "") {
      searchText = "";
      showDay(shownDayKey);
      return;
    }
    if (typed.length < SHORTEST_SEARCH) {
      replaceChildren(resultsSummary, "Type at least two letters to search.");
      return;
    }
    runSearch(typed);
  }

  function onDatePicked() {
    if (DATE_KEY_PATTERN.test(dateInput.value)) showDay(dateInput.value);
  }

  function drawDayControls() {
    dateInput.value = shownDayKey;
    previousDayButton.disabled = shownDayKey <= PLAYLIST_LOG_BEGINS;
    nextDayButton.disabled = shownDayKey >= todayKey;
    for (const button of jumpButtons) button.setAttribute("aria-pressed", String(searchText === "" && button.dataset.day === shownDayKey));
  }

  async function showDay(dayKey) {
    shownDayKey = dayKey < PLAYLIST_LOG_BEGINS ? PLAYLIST_LOG_BEGINS : dayKey > todayKey ? todayKey : dayKey;
    searchText = "";
    searchInput.value = "";
    drawDayControls();
    rememberInAddress(shownDayKey === todayKey ? {} : { date: shownDayKey });

    const thisRequest = ++requestNumber;
    resultsHeading.textContent = shownDayKey === todayKey ? `Today, ${formatLongDate(shownDayKey)}` : formatLongDate(shownDayKey);
    resultsSummary.textContent = "";
    replaceChildren(results, loadingNote("Opening the log…"));

    try {
      const playlistPayload = await fetchSongsForDay(channel.channelId, shownDayKey);
      if (isGone || thisRequest !== requestNumber) return;
      const daySongs = songsOnDay(normalizeSongs(playlistPayload), shownDayKey);
      drawDay(daySongs);
    } catch {
      if (isGone || thisRequest !== requestNumber) return;
      replaceChildren(results, problemNote("The playlist log can't be reached right now.", { retry: () => showDay(shownDayKey) }));
    }
  }

  function drawDay(daySongs) {
    if (daySongs.length === 0) {
      resultsSummary.textContent = "";
      replaceChildren(
        results,
        note(
          shownDayKey === todayKey
            ? "No songs logged yet today. News and talk shows don't appear here; music does."
            : `No songs were logged that day. The log begins in June ${PLAYLIST_LOG_BEGINS.slice(0, 4)} and is patchy until 2014.`,
        ),
      );
      announce("No songs logged that day.");
      return;
    }
    resultsSummary.textContent = `${daySongs.length} songs, newest first.`;
    announce(`${daySongs.length} songs on ${formatLongDate(shownDayKey)}.`);
    replaceChildren(
      results,
      groupByProgramRun(daySongs).map((run) => {
        const earliest = run.songs.at(-1).startMs;
        const latest = run.songs[0].startMs;
        return el(
          "section",
          { class: "song-run" },
          el(
            "h3",
            { class: "song-run-head" },
            run.programLink ? outboundLink(run.programLink, run.programName) : run.programName || "Between shows",
            el("span", { class: "song-run-span" }, `${formatClockExact(earliest)} to ${formatClockExact(latest)}`),
          ),
          el("ol", { class: "plain-list song-list" }, run.songs.map((song) => songRow(song))),
        );
      }),
    );
  }

  async function runSearch(typed, { older = false } = {}) {
    isShowingAll = false;
    searchText = typed;
    drawDayControls();
    rememberInAddress({ q: typed });
    const thisRequest = ++requestNumber;

    if (!older) {
      searchResults = [];
      olderCursor = null;
      resultsHeading.textContent = `Plays matching “${typed}”`;
      resultsSummary.textContent = "";
      replaceChildren(results, loadingNote("Searching the log…"));
    }

    try {
      const playlistPayload = await searchSongs(channel.channelId, typed, older ? olderCursor : null);
      if (isGone || thisRequest !== requestNumber) return;
      const page = addSearchPage(searchResults, playlistPayload);
      searchResults = page.plays;
      olderCursor = page.olderCursor;
      drawSearch();
      if (searchResults.length > 0) announce(older ? `${page.addedCount} older plays added.` : `${searchResults.length} plays found.`);
    } catch {
      if (isGone || thisRequest !== requestNumber) return;
      replaceChildren(results, problemNote("The playlist log can't be reached right now.", { retry: () => runSearch(typed, { older }) }));
    }
  }

  async function showAll() {
    const thisRequest = ++requestNumber;
    isShowingAll = true;
    stopAsked = false;
    drawSearch();
    focusMoreButton();
    announce("Loading every play. This can take half a minute.");
    const gathered = await gatherOlderPlays({
      fetchOlder: (cursor) => searchSongs(channel.channelId, searchText, cursor),
      plays: searchResults,
      olderCursor,
      mostPages: MOST_PAGES_AT_ONCE,
      shouldStop: () => stopAsked || isGone || thisRequest !== requestNumber,
      onPage: (plays) => {
        if (thisRequest === requestNumber) resultsSummary.textContent = `${plays.length} plays so far, loading older ones…`;
      },
    });
    if (isGone || thisRequest !== requestNumber) return;
    isShowingAll = false;
    searchResults = gathered.plays;
    olderCursor = gathered.olderCursor;
    drawSearch(gathered.endedBecause);
    focusMoreButton();
    announce(
      {
        end: `All ${searchResults.length} plays are showing.`,
        limit: `Showing ${searchResults.length} plays. There are older ones.`,
        stopped: `Stopped at ${searchResults.length} plays.`,
        failed: `The log stopped answering at ${searchResults.length} plays.`,
      }[gathered.endedBecause],
    );
  }

  /** The list is redrawn when loading starts and ends; keep the keyboard on the button the listener pressed. */
  function focusMoreButton() {
    if (!results.contains(document.activeElement) && document.activeElement !== document.body) return;
    results.querySelector(".results-more button")?.focus({ preventScroll: true });
  }

  function drawSearch(endedBecause = null) {
    const backToDay = el("button", { class: "text-button", type: "button", onclick: () => showDay(shownDayKey) }, "Back to browsing by day");
    if (searchResults.length === 0) {
      resultsSummary.textContent = "";
      replaceChildren(results, note(`Nothing in the log matches “${searchText}”. Try the artist's name alone, or part of the title.`), el("p", {}, backToDay));
      announce("No matching plays.");
      return;
    }
    resultsSummary.textContent = isShowingAll
      ? `${searchResults.length} plays so far, loading older ones…`
      : olderCursor
        ? `${searchResults.length} plays so far, newest first.`
        : `All ${searchResults.length} plays, newest first.`;

    let moreControls;
    if (isShowingAll) {
      moreControls = [el("span", { class: "results-buttons" }, el("button", { class: "button-link", type: "button", onclick: () => (stopAsked = true) }, "Stop"))];
    } else if (olderCursor) {
      moreControls = [
        el(
          "span",
          { class: "results-buttons" },
          el("button", { class: "button-link", type: "button", onclick: () => runSearch(searchText, { older: true }) }, "Show more"),
          el("button", { class: "button-link is-strong", type: "button", onclick: showAll }, "Show all"),
        ),
      ];
      if (endedBecause === "limit") moreControls.unshift(el("span", { class: "note note-quiet" }, `Showing the newest ${searchResults.length}. Show all again for older plays.`));
      if (endedBecause === "failed") moreControls.unshift(el("span", { class: "note note-quiet" }, "The log stopped answering. Try again to carry on from here."));
    } else {
      moreControls = [el("span", { class: "note note-quiet" }, "That's as far back as the log goes for this search.")];
    }

    replaceChildren(
      results,
      el("ol", { class: "plain-list song-list is-search" }, searchResults.map((song) => songRow(song, { showDate: true, todayKey }))),
      el("p", { class: "results-more" }, moreControls, backToDay),
    );
  }

  if (searchText.length >= SHORTEST_SEARCH) runSearch(searchText);
  else showDay(shownDayKey);

  return () => {
    isGone = true;
  };
}
