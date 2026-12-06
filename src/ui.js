// The pieces several pages share.
import { el, icon, outboundLink, replaceChildren } from "./dom.js";
import { createSkyScene } from "./sky.js";
import { progressThrough } from "./schedule.js";
import { firstSentence } from "./format.js";
import { formatClock, formatClockExact, formatClockRange, formatDuration, formatDayLabel, stationDateKey } from "./time.js";
import { STATION, LINKS, SOCIAL, CHARITY } from "./config.js";
import { requestLineFor, requestEmailLink, phoneLink } from "./requests.js";

const TEN_MINUTES_MS = 10 * 60_000;
const MOST_TICKS = 36;

/** The band of sky and hills at the top of every page except the front one. */
export function pageHeader({ title, lead = null }) {
  return el(
    "header",
    { class: "page-header" },
    createSkyScene(),
    el("div", { class: "page-header-text" }, el("h1", {}, title), lead && el("p", { class: "page-lead" }, lead)),
  );
}

/**
 * A radio-dial scale for a show: start time, a needle where "now" is, end time.
 * Each tick is ten minutes.
 */
export function dialScale({ startMs, endMs, nowMs = Date.now(), label }) {
  const fraction = progressThrough(startMs, endMs, nowMs);
  const tickCount = Math.min(MOST_TICKS, Math.max(1, Math.round((endMs - startMs) / TEN_MINUTES_MS)));
  const minutesLeft = Math.max(0, Math.round((endMs - nowMs) / 60_000));
  // Set through the style object, not a style attribute: the page's content
  // security policy (index.html) allows no inline styles.
  const needle = el("span", { class: "dial-needle" });
  needle.style.left = `${(fraction * 100).toFixed(2)}%`;
  const track = el("span", { class: "dial-track" }, needle);
  track.style.setProperty("--ticks", String(tickCount));
  return el(
    "div",
    {
      class: "dial",
      role: "img",
      "aria-label": `${label}, ${formatClock(startMs)} to ${formatClock(endMs)}. ${minutesLeft} minutes left.`,
    },
    el("span", { class: "dial-end" }, formatClock(startMs)),
    track,
    el("span", { class: "dial-end" }, formatClock(endMs)),
  );
}

/** Heading for a section of a page, with an optional link to the fuller version. */
export function sectionHead(title, moreLink = null) {
  return el("div", { class: "section-head" }, el("h2", {}, title), moreLink);
}

export function note(text, kind = "quiet") {
  return el("p", { class: `note note-${kind}` }, text);
}

/** A problem, said plainly, with a way forward. */
export function problemNote(text, { retry = null, fallbackLink = null } = {}) {
  return el(
    "div",
    { class: "note note-problem", role: "status" },
    el("p", {}, text),
    el(
      "p",
      { class: "note-actions" },
      retry && el("button", { class: "text-button", type: "button", onclick: retry }, "Try again"),
      fallbackLink,
    ),
  );
}

export function loadingNote(text) {
  return el("p", { class: "note note-loading", role: "status" }, text);
}

/** One logged song: when it played, what it was, who played it. */
export function songRow(song, { showDate = false, todayKey = stationDateKey(Date.now()) } = {}) {
  return el(
    "li",
    { class: "song-row" },
    el(
      "span",
      { class: "song-time" },
      showDate && el("span", { class: "song-date" }, formatDayLabel(song.dayKey, todayKey)),
      formatClockExact(song.startMs),
    ),
    el(
      "span",
      { class: "song-what" },
      el("span", { class: "song-title" }, song.title),
      song.byline && el("span", { class: "song-byline" }, song.byline),
      (song.album || song.composer) &&
        el("span", { class: "song-album" }, [song.composer && `Composed by ${song.composer}`, song.album && `From ${song.album}`].filter(Boolean).join(". ")),
      showDate && song.programName && el("span", { class: "song-show" }, `On ${song.programName}`),
    ),
  );
}

/** Shapes an episode from the station's feeds into what the player needs. */
function playableEpisode(show, episode) {
  return {
    id: episode.audioUrl,
    title: episode.title,
    showTitle: show.title,
    audioUrl: episode.audioUrl,
    durationSeconds: episode.durationSeconds,
    link: episode.link,
  };
}

/** A recorded episode with its own play button. */
export function episodeRow(show, episode, { player, todayKey = stationDateKey(Date.now()), showName = true }) {
  const playable = playableEpisode(show, episode);
  const state = player.state;
  const isThisEpisode = state.mode === "episode" && state.episode?.id === playable.id;
  const isSounding = isThisEpisode && (state.status === "playing" || state.status === "connecting");
  const airedOn = formatDayLabel(stationDateKey(Date.parse(episode.publishedAt)), todayKey);

  return el(
    "li",
    { class: `episode-row${isThisEpisode ? " is-current" : ""}`, "data-episode-id": playable.id },
    el(
      "button",
      {
        class: "round-button",
        type: "button",
        "aria-label": isSounding ? `Pause ${episode.title}` : `Play ${episode.title}`,
        onclick: () => (isSounding ? player.pause() : player.playEpisode(playable)),
      },
      icon(isSounding ? "pause" : "play"),
    ),
    el(
      "div",
      { class: "episode-what" },
      showName && el("p", { class: "episode-show" }, show.title),
      el("h3", { class: "episode-title" }, episode.title),
      el("p", { class: "episode-meta" }, [airedOn, formatDuration(episode.durationSeconds), episode.host && `with ${episode.host}`].filter(Boolean).join(", ")),
      episode.summary && el("p", { class: "episode-summary" }, episode.summary),
      el("p", { class: "episode-links" }, outboundLink(episode.link, "Episode page on kcbx.org", { "aria-label": `Episode page on kcbx.org: ${episode.title}` })),
    ),
  );
}

/**
 * Replaces a list of episode rows. Pressing play redraws the list (the button
 * becomes a pause button); this puts keyboard focus back on the row being used.
 */
export function redrawEpisodeRows(list, rows) {
  const focusedEpisodeId = list.contains(document.activeElement) ? document.activeElement.closest("[data-episode-id]")?.dataset.episodeId : null;
  replaceChildren(list, rows);
  if (!focusedEpisodeId) return;
  const sameRow = [...list.querySelectorAll("[data-episode-id]")].find((row) => row.dataset.episodeId === focusedEpisodeId);
  sameRow?.querySelector("button")?.focus({ preventScroll: true });
}

/** A community event, led by its date like a page from a tear-off calendar. */
export function eventRow(event) {
  const [month = "", day = ""] = event.dateLabel.split(" ");
  return el(
    "li",
    { class: "event-row" },
    el("div", { class: "event-date" }, el("span", { class: "event-month" }, month), el("span", { class: "event-day" }, String(Number(day) || day)), el("span", { class: "event-weekday" }, event.weekday.slice(0, 3))),
    el(
      "div",
      { class: "event-what" },
      el("h3", { class: "event-title" }, outboundLink(event.link, event.title)),
      el("p", { class: "event-meta" }, [event.venue, event.price].filter(Boolean).join(", ")),
      event.when && el("p", { class: "event-when" }, event.when),
    ),
  );
}

/** Cards for ways to take part or places to go at kcbx.org: a heading, a line, a link. */
export function linkCards(items) {
  return el(
    "ul",
    { class: "plain-list part-list" },
    items.map((item) => el("li", { class: "part-row" }, el("h3", {}, item.title), el("p", {}, item.text), el("p", {}, outboundLink(item.link, item.linkLabel ?? `${item.title} at kcbx.org`)))),
  );
}

/** A newsroom story: headline, one line, who reported it. */
export function storyRow(story, todayKey = stationDateKey(Date.now())) {
  const filedOn = formatDayLabel(stationDateKey(Date.parse(story.publishedAt)), todayKey);
  return el(
    "li",
    { class: "story-row" },
    el("h3", { class: "story-title" }, outboundLink(story.link, story.title)),
    story.summary && el("p", { class: "story-summary" }, story.summary),
    el("p", { class: "story-meta" }, [story.reporter, filedOn].filter(Boolean).join(", ")),
  );
}

/** One airing in a schedule list. */
export function airingRow(episode, { isOnAir = false, nowMs = Date.now(), onListen = null, showDescription = true } = {}) {
  return el(
    "li",
    { class: `airing-row${isOnAir ? " is-on-air" : ""}` },
    el("span", { class: "airing-time" }, formatClock(episode.startMs)),
    el(
      "div",
      { class: "airing-what" },
      el("h3", { class: "airing-name" }, episode.name, isOnAir && el("span", { class: "on-air-flag" }, "On now")),
      isOnAir && dialScale({ startMs: episode.startMs, endMs: episode.endMs, nowMs, label: episode.name }),
      showDescription && episode.description && el("p", { class: "airing-about" }, isOnAir ? episode.description : firstSentence(episode.description, 190)),
      el(
        "p",
        { class: "airing-links" },
        isOnAir && onListen && el("button", { class: "text-button", type: "button", onclick: onListen }, "Listen live"),
        !isOnAir && el("span", { class: "airing-range" }, formatClockRange(episode.startMs, episode.endMs)),
        episode.link && outboundLink(episode.link, "About the show", { "aria-label": `About the show: ${episode.name}` }),
      ),
    ),
  );
}

/**
 * The two real ways to reach the station about what is on: an email that opens
 * already saying what was playing, and the phone. Both go to the show when its
 * own page invites listeners to write in, otherwise to the station.
 * @param {() => {channelName: string, program: object|null, song: object|null}} readWhatIsOn
 * @returns {{emailButton: HTMLElement, callButton: HTMLElement, refresh: () => object}}
 *   Call `refresh` whenever what is on may have changed; it returns where things now go.
 */
export function requestButtons(readWhatIsOn) {
  const emailButton = el("a", { class: "button-link is-strong" }, "Send an email");
  const callButton = el("a", { class: "button-link" });

  function refresh() {
    const whatIsOn = readWhatIsOn();
    const line = requestLineFor(whatIsOn.program);
    emailButton.setAttribute("href", requestEmailLink({ line, ...whatIsOn, heardAtMs: Date.now() }));
    const callLabel = `Call ${line.phone}`;
    if (callButton.textContent !== callLabel) callButton.textContent = callLabel;
    callButton.setAttribute("href", phoneLink(line.phone));
    return line;
  }

  // The email says when it was written, so it is made afresh at the moment of the tap.
  emailButton.addEventListener("click", refresh);
  return { emailButton, callButton, refresh };
}

/** The foot of every page: what this site is, and how to reach the real station. */
export function siteFooter() {
  return el(
    "footer",
    { class: "site-footer" },
    el(
      "p",
      { class: "footer-concept" },
      "This is a listener-made concept for KCBX, built on the station's own public stream, schedule and feeds. It is not the station's official site. ",
      outboundLink(STATION.officialSite, "The official site is kcbx.org"),
      ".",
    ),
    el(
      "p",
      {},
      `${STATION.name}, ${STATION.fullName}. ${STATION.address}. `,
      el("a", { href: `tel:${STATION.phone.replace(/[^\d]/g, "")}` }, STATION.phone),
      ".",
    ),
    el(
      "p",
      { class: "footer-links" },
      outboundLink(STATION.donateUrl, "Donate"),
      el("a", { href: "#/support" }, "Ways to give"),
      el("a", { href: "#/station" }, "The station"),
      outboundLink(LINKS.contact, "Contact the station"),
      el("a", { href: "#/requests" }, "Requests and notes"),
      el("a", { href: "#/search" }, "Search"),
      el("a", { href: "#/about" }, "About this concept"),
    ),
    el("p", { class: "footer-links footer-social" }, el("span", {}, "Follow KCBX:"), SOCIAL.map((account) => outboundLink(account.link, account.name))),
    el("p", { class: "footer-legal" }, `${STATION.name} is a registered nonprofit, 501(c)(3), tax ID ${CHARITY.taxId}.`),
  );
}
