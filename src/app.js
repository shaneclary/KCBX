// Starts the radio, the sky and the pages. The player and its dock live here,
// outside the part of the page that changes, so moving around never stops the sound.
import { CHANNELS, NOW_PLAYING_REFRESH_MS } from "./config.js";
import { fetchNowPlaying, fetchSchedule } from "./cadence.js";
import { normalizeEpisodes } from "./schedule.js";
import { programDirectory } from "./programs.js";
import { stationDateKey, weekRangeFor } from "./time.js";
import { RadioPlayer } from "./player.js";
import { NowPlayingStore } from "./store.js";
import { bindMediaSession } from "./mediasession.js";
import { startSky } from "./sky.js";
import { startDock } from "./dock.js";
import { browserAllowsSoundOnArrival } from "./autostart.js";
import { wantsAutostart, lastChannelKey, rememberChannelKey } from "./prefs.js";
import { announce } from "./dom.js";
import { readFeeds } from "./feeds.js";
import { timeoutSignal } from "./net.js";
import { renderHome } from "./views/home.js";
import { renderSchedule } from "./views/schedule.js";
import { renderSongs } from "./views/songs.js";
import { renderEpisodes } from "./views/episodes.js";
import { renderCommunity } from "./views/community.js";
import { renderRequests } from "./views/requests.js";
import { renderHistory } from "./views/history.js";
import { renderListen } from "./views/listen.js";
import { renderAbout } from "./views/about.js";
import { renderNews } from "./views/news.js";
import { renderPrograms } from "./views/programs.js";
import { renderSupport } from "./views/support.js";
import { renderStation } from "./views/station.js";
import { renderSearch } from "./views/search.js";

const PAGES = {
  "/": { render: renderHome, title: "On the air" },
  "/schedule": { render: renderSchedule, title: "Schedule" },
  "/songs": { render: renderSongs, title: "What was that song?" },
  "/programs": { render: renderPrograms, title: "Programs" },
  "/episodes": { render: renderEpisodes, title: "Local shows, on demand" },
  "/news": { render: renderNews, title: "News" },
  "/community": { render: renderCommunity, title: "Community" },
  "/requests": { render: renderRequests, title: "Requests and notes" },
  "/history": { render: renderHistory, title: "On the air since 1975" },
  "/listen": { render: renderListen, title: "Ways to listen" },
  "/support": { render: renderSupport, title: "Support KCBX" },
  "/station": { render: renderStation, title: "The station" },
  "/search": { render: renderSearch, title: "Search" },
  "/about": { render: renderAbout, title: "About this concept" },
};
const SITE_TITLE = "KCBX 90.1 FM (listener-made concept)";

const view = document.querySelector("#view");
const startingChannelKey = CHANNELS[lastChannelKey("main")] ? lastChannelKey("main") : "main";
const player = new RadioPlayer(document.querySelector("[data-audio]"), CHANNELS, startingChannelKey);
const nowPlaying = new NowPlayingStore({
  channels: CHANNELS,
  fetchNowPlaying,
  refreshMs: NOW_PLAYING_REFRESH_MS,
  // Keep the lock screen's song title current while the radio plays in a pocket.
  keepsRefreshingInBackground: () => player.state.mode === "live" && player.state.status === "playing",
});

// News, episodes and events (see feeds.js for where they come from). Read once
// and shared between pages. Long enough for the host to fetch them afresh from
// the station; after that the saved copy is shown instead.
const FEEDS_TIME_LIMIT_MS = 8_000;

async function readJson(path) {
  try {
    const response = await fetch(path, { signal: timeoutSignal(FEEDS_TIME_LIMIT_MS) });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

let feedsRequest = null;
function loadFeeds() {
  feedsRequest ??= readFeeds(readJson);
  return feedsRequest;
}

// Every program on both channels this week, worked out from the schedule.
// Shared by the Programs and Search pages; a failed read is tried again next time.
let programsRequest = null;
function loadPrograms() {
  programsRequest ??= (async () => {
    const week = weekRangeFor(stationDateKey(Date.now()));
    const channels = await Promise.all(
      Object.values(CHANNELS).map(async (channel) => ({
        channelKey: channel.key,
        channelName: channel.shortName,
        airings: normalizeEpisodes(await fetchSchedule(channel.channelId, week.startKey, week.endKey)),
      })),
    );
    return programDirectory(channels);
  })().catch((error) => {
    programsRequest = null;
    throw error;
  });
  return programsRequest;
}

// ---- Pages ----
let leavePage = null;
let isFirstPage = true;

function currentRoute() {
  const [path, search = ""] = window.location.hash.replace(/^#/, "").split("?");
  return { path: PAGES[path] ? path : "/", query: new URLSearchParams(search) };
}

function showPage() {
  const { path, query } = currentRoute();
  const page = PAGES[path];

  leavePage?.();
  view.replaceChildren();
  leavePage = page.render(view, { player, nowPlaying, loadFeeds, loadPrograms, query }) ?? null;

  document.title = path === "/" ? SITE_TITLE : `${page.title} | ${SITE_TITLE}`;
  for (const link of document.querySelectorAll("[data-route]")) {
    if (link.dataset.route === path) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());

  if (!isFirstPage) {
    window.scrollTo(0, 0);
    view.focus({ preventScroll: true });
    announce(page.title);
  }
  isFirstPage = false;
}

window.addEventListener("hashchange", showPage);

// ---- The radio ----
player.addEventListener("statechange", () => {
  const state = player.state;
  nowPlaying.setActive(state.channelKey);
  rememberChannelKey(state.channelKey);
  document.documentElement.classList.toggle("is-on-air", state.mode === "live" && state.status === "playing");
});

startSky();
startDock({ player, nowPlaying });
bindMediaSession({ player, nowPlayingStore: nowPlaying });
nowPlaying.start(startingChannelKey);
showPage();

// Tune in on arrival if the listener has not said otherwise and the browser
// permits it. Most phones want one tap first; then the page simply waits for it.
if (wantsAutostart() && (await browserAllowsSoundOnArrival())) player.playLive(startingChannelKey, { quiet: true });
