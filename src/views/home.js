// The front page is the radio: what is on the air right now, one tap from sound.
import { el, icon, outboundLink, replaceChildren } from "../dom.js";
import { createSkyScene } from "../sky.js";
import { CHANNELS, DIAL, LINKS, STATION, PLAYLIST_LOG_BEGINS } from "../config.js";
import { fetchSchedule, fetchSongsFrom } from "../cadence.js";
import { normalizeEpisodes } from "../schedule.js";
import { normalizeSongs } from "../songs.js";
import { firstSentence } from "../format.js";
import { formatClock, shiftDateKey, stationDateKey, stationLocalIso } from "../time.js";
import { dialScale, sectionHead, songRow, episodeRow, redrawEpisodeRows, eventRow, storyRow, siteFooter, note, requestButtons } from "../ui.js";
import { upcomingEvents, newestEpisodes } from "../feeds.js";

const NEEDLE_MOVES_EVERY_MS = 15_000;
const HALF_AN_HOUR_MS = 30 * 60_000;
const JUST_PLAYED_COUNT = 5;
const COMING_UP_COUNT = 5;
// A page left open (a kitchen tablet, say) outlives the schedule it loaded, so
// the schedule is asked for again each new day, and after a failed attempt, but
// never more often than this.
const SCHEDULE_ASKED_AT_MOST_EVERY_MS = 10 * 60_000;
// Songs kept for "Just played". More than the list shows, so one can drop out
// (the song now playing) and the list stays full.
const RECENT_SONGS_KEPT = 20;

export function renderHome(container, { player, nowPlaying, loadFeeds }) {
  // ---- The hero: built once, then updated in place so focus is never lost ----
  const statusText = el("span", {});
  const title = el("h1", { class: "onair-title" });
  const byline = el("p", { class: "onair-byline" });
  const credit = el("p", { class: "onair-credit" });
  // The show's name under a song: a link when the station gives the show a page,
  // plain text when it does not. Both are kept and one is hidden, so a link that
  // has keyboard focus is never thrown away and rebuilt under the listener.
  const showLink = outboundLink(STATION.officialSite, "");
  const showPlainName = el("span", {});
  const showName = el("p", { class: "onair-show-name" }, showLink, showPlainName);
  const dialHolder = el("div", {});
  const showLine = el("div", { class: "onair-show" }, showName, dialHolder);
  // What is playing arrives a moment after the page and changes length with
  // every song. Its box keeps room for the usual case (see .onair-now in the
  // stylesheet) so the play button below it stays where the listener's thumb is.
  const nowBlock = el("div", { class: "onair-now" }, title, byline, credit, showLine);
  const listenLabel = el("span", {});
  const listenIcon = el("span", { class: "listen-icon" });
  const listenButton = el("button", { class: "listen-button", type: "button", onclick: onListenPressed }, listenIcon, listenLabel);
  const channelButtons = Object.values(CHANNELS).map((channel) =>
    el("button", { class: "band-option", type: "button", "data-channel": channel.key, onclick: () => onChannelChosen(channel.key) }, channel.shortName),
  );
  const bandSwitch = el("div", { class: "band-switch", role: "group", "aria-label": "Channel" }, channelButtons);
  const heroMessage = el("p", { class: "onair-message", role: "status" });

  const hero = el(
    "section",
    { class: "onair", "aria-label": "On the air now" },
    createSkyScene(),
    el(
      "div",
      { class: "onair-body" },
      el("p", { class: "onair-status" }, el("span", { class: "live-dot", "aria-hidden": "true" }), statusText),
      nowBlock,
      el("div", { class: "onair-actions" }, listenButton, bandSwitch),
      heroMessage,
    ),
  );

  // ---- Sections under the hero ----
  // Requests and notes: the station's own email and phone, with what is on
  // filled in. Its size never depends on what is playing, so nothing under it moves.
  const { emailButton: requestEmail, callButton: requestCall, refresh: refreshRequestButtons } = requestButtons(() => {
    const channel = selectedChannel();
    const current = nowPlaying.current(channel.key);
    return { channelName: channel.name, program: current?.program ?? null, song: current?.song ?? null };
  });
  const requestGoesTo = el("p", { class: "note note-quiet request-goes-to" });
  const requests = el(
    "section",
    { class: "block" },
    sectionHead("Requests and notes", el("a", { href: "#/requests" }, "How it works")),
    el("p", { class: "prose" }, "Have a request, or something to say about what's on? It goes to the station by email or phone. There is no public chat."),
    el("p", { class: "request-actions" }, requestEmail, requestCall),
    requestGoesTo,
  );

  // On the page from the start, holding the room its list will need, so the
  // sections under it are not pushed down the screen when the schedule arrives.
  const comingUpList = el("ol", { class: "plain-list airing-list" });
  const comingUpWaiting = note("Getting the schedule…");
  const comingUp = el(
    "section",
    { class: "block coming-up" },
    sectionHead("Coming up", el("a", { href: "#/schedule" }, "Full schedule")),
    comingUpWaiting,
    comingUpList,
  );

  const justPlayedList = el("ol", { class: "plain-list song-list" });
  const justPlayed = el(
    "section",
    { class: "block", hidden: true },
    sectionHead("Just played", el("a", { href: "#/songs" }, `Every song since ${PLAYLIST_LOG_BEGINS.slice(0, 4)}`)),
    justPlayedList,
  );

  const newsroom = el("section", { class: "block", hidden: true });
  const episodes = el("section", { class: "block", hidden: true });
  const episodesList = el("ul", { class: "plain-list episode-list is-brief" });
  const thisWeek = el("section", { class: "block", hidden: true });

  container.append(hero, el("div", { class: "page is-columns" }, requests, comingUp, justPlayed, newsroom, episodes, thisWeek, dialSection(), sinceSection()), siteFooter());

  // ---- State this page keeps ----
  let shownChannelKey = null;
  let recentSongs = []; // newest first
  let upcomingAirings = [];
  let scheduleDayKey = null; // the station day the listed schedule was loaded for
  let scheduleIsOnItsWay = false;
  let scheduleAskedAtMs = 0;
  let latestFeeds = null;
  let isGone = false;

  function selectedChannel() {
    return CHANNELS[player.state.channelKey];
  }

  function isLiveSounding() {
    const state = player.state;
    return state.mode === "live" && (state.status === "playing" || state.status === "connecting");
  }

  function onListenPressed() {
    if (isLiveSounding()) player.pause();
    else player.playLive(player.state.channelKey);
  }

  function onChannelChosen(channelKey) {
    if (isLiveSounding()) player.playLive(channelKey);
    else player.selectChannel(channelKey);
  }

  function drawHero() {
    const state = player.state;
    const channel = selectedChannel();
    const current = nowPlaying.current(channel.key);
    const answerStatus = nowPlaying.status(channel.key);
    const sounding = isLiveSounding();

    statusText.textContent = channel.key === "main" ? "On the air now" : `On ${channel.name} now`;

    if (current?.song) {
      title.textContent = current.song.title;
      byline.textContent = current.song.byline;
      credit.textContent = [current.song.composer && `Composed by ${current.song.composer}`, current.song.album && current.song.album !== current.song.title && `From ${current.song.album}`]
        .filter(Boolean)
        .join(". ");
    } else if (current) {
      title.textContent = current.program.name;
      byline.textContent = firstSentence(current.program.description, 150);
      credit.textContent = "";
    } else {
      title.textContent = channel.name;
      byline.textContent = answerStatus === "loading" ? "Finding out what's on…" : STATION.fullName;
      credit.textContent = answerStatus === "unavailable" ? "The schedule can't be reached right now. The radio still plays." : "";
    }
    title.classList.toggle("is-long", title.textContent.length > 34);
    title.classList.toggle("is-very-long", title.textContent.length > 70);
    byline.hidden = byline.textContent === "";
    credit.hidden = credit.textContent === "";

    showLine.hidden = !current;
    // While a song is the headline, the show is named under it; otherwise the show is the headline.
    showName.hidden = !current?.song;
    if (current) {
      const programLink = current.program.link;
      showLink.hidden = !programLink;
      showPlainName.hidden = Boolean(programLink);
      // The address was checked where it was read (nowplaying.js); only a changed one is written.
      if (programLink && showLink.getAttribute("href") !== programLink) showLink.setAttribute("href", programLink);
      const shownName = programLink ? showLink : showPlainName;
      if (shownName.textContent !== current.program.name) shownName.textContent = current.program.name;
      replaceChildren(dialHolder, dialScale({ startMs: current.program.startMs, endMs: current.program.endMs, label: current.program.name }));
    }

    listenLabel.textContent = sounding ? (state.status === "connecting" ? "Connecting…" : "Pause") : "Listen live";
    replaceChildren(listenIcon, icon(sounding ? "pause" : "play"));
    listenButton.classList.toggle("is-sounding", sounding);
    for (const button of channelButtons) button.setAttribute("aria-pressed", String(button.dataset.channel === channel.key));

    heroMessage.textContent = state.mode === "live" && state.status !== "playing" ? state.message : "";
    heroMessage.hidden = heroMessage.textContent === "";

    const requestLine = refreshRequestButtons();
    const goesTo = requestLine.goesTo === "show" ? `${requestLine.showName} takes ${requestLine.invites} while it's on the air.` : "During most shows your email goes to the station's general inbox.";
    if (requestGoesTo.textContent !== goesTo) requestGoesTo.textContent = goesTo;

    if (channel.key !== shownChannelKey) {
      shownChannelKey = channel.key;
      loadComingUp(channel);
      loadJustPlayed(channel);
    } else {
      noteSongChange(current);
      if (scheduleNeedsAsking()) loadComingUp(channel, { keepWhatIsShown: true });
      drawComingUp();
    }
  }

  // ---- Coming up ----
  /** `keepWhatIsShown` is for refreshing the same channel's list; a change of channel starts empty. */
  async function loadComingUp(channel, { keepWhatIsShown = false } = {}) {
    if (!keepWhatIsShown) {
      upcomingAirings = [];
      scheduleDayKey = null;
      scheduleIsOnItsWay = true;
      drawComingUp();
    }
    scheduleAskedAtMs = Date.now();
    const todayKey = stationDateKey(scheduleAskedAtMs);
    try {
      const schedulePayload = await fetchSchedule(channel.channelId, todayKey, shiftDateKey(todayKey, 1));
      if (isGone || channel.key !== shownChannelKey) return;
      upcomingAirings = normalizeEpisodes(schedulePayload);
      scheduleDayKey = todayKey;
    } catch {
      // Whatever is already listed stays, and scheduleNeedsAsking() tries again later.
      if (isGone || channel.key !== shownChannelKey) return;
    }
    scheduleIsOnItsWay = false;
    drawComingUp();
  }

  /** True when the listed schedule was loaded for an earlier day, or never arrived. */
  function scheduleNeedsAsking() {
    const nowMs = Date.now();
    return nowMs - scheduleAskedAtMs >= SCHEDULE_ASKED_AT_MOST_EVERY_MS && stationDateKey(nowMs) !== scheduleDayKey;
  }

  function drawComingUp() {
    const nowMs = Date.now();
    let nextAirings = upcomingAirings.filter((airing) => airing.startMs > nowMs).slice(0, COMING_UP_COUNT);
    if (nextAirings.length === 0) {
      // The schedule did not load; the now-playing answer still names the next show.
      const upNext = nowPlaying.current(selectedChannel().key)?.upNext;
      nextAirings = upNext && upNext.startMs > nowMs ? [upNext] : [];
    }
    comingUp.hidden = nextAirings.length === 0 && !scheduleIsOnItsWay;
    comingUp.classList.toggle("is-waiting", scheduleIsOnItsWay);
    comingUpWaiting.hidden = nextAirings.length > 0;
    replaceChildren(
      comingUpList,
      nextAirings.map((airing, position) =>
        el(
          "li",
          { class: `airing-row${position === 0 ? " is-next" : ""}` },
          el("span", { class: "airing-time" }, formatClock(airing.startMs)),
          el(
            "div",
            { class: "airing-what" },
            el("h3", { class: "airing-name" }, airing.name),
            position === 0 && airing.description && el("p", { class: "airing-about" }, firstSentence(airing.description, 170)),
          ),
        ),
      ),
    );
  }

  // ---- Just played ----
  async function loadJustPlayed(channel) {
    recentSongs = [];
    drawJustPlayed();
    try {
      const playlistPayload = await fetchSongsFrom(channel.channelId, stationLocalIso(Date.now() - HALF_AN_HOUR_MS));
      if (isGone || channel.key !== shownChannelKey) return;
      recentSongs = normalizeSongs(playlistPayload).reverse().slice(0, RECENT_SONGS_KEPT);
    } catch {
      recentSongs = [];
    }
    drawJustPlayed();
  }

  /** When a new song starts, add it to the top of the list without asking the station again. */
  function noteSongChange(current) {
    const latest = current?.lastSong;
    if (!latest || recentSongs.some((song) => song.startMs === latest.startMs)) return;
    const newestSong = { ...latest, dayKey: stationDateKey(latest.startMs), programName: current.program.name, programLink: current.program.link };
    recentSongs = [newestSong, ...recentSongs].slice(0, RECENT_SONGS_KEPT);
    drawJustPlayed();
  }

  function drawJustPlayed() {
    const playingNowStartMs = nowPlaying.current(selectedChannel().key)?.song?.startMs ?? null;
    const finishedSongs = recentSongs.filter((song) => song.startMs !== playingNowStartMs).slice(0, JUST_PLAYED_COUNT);
    justPlayed.hidden = finishedSongs.length === 0;
    replaceChildren(justPlayedList, finishedSongs.map((song) => songRow(song)));
  }

  // ---- Newsroom, episodes and events, from kcbx.org's feeds (see feeds.js) ----
  function drawFeeds() {
    if (!latestFeeds) return;
    const stories = latestFeeds.news.slice(0, 4);
    newsroom.hidden = stories.length === 0;
    replaceChildren(
      newsroom,
      sectionHead("From the newsroom", outboundLink(LINKS.news, "All local news")),
      el("ul", { class: "plain-list story-list" }, stories.map((story) => storyRow(story))),
    );

    drawEpisodes();

    const nextEvents = upcomingEvents(latestFeeds.events, stationDateKey(Date.now())).slice(0, 4);
    thisWeek.hidden = nextEvents.length === 0;
    replaceChildren(
      thisWeek,
      sectionHead("Around the Central Coast", el("a", { href: "#/community" }, "More events")),
      el("ul", { class: "plain-list event-list" }, nextEvents.map((event) => eventRow(event))),
    );
  }

  /** Redrawn whenever the player changes, so the row that is playing shows a pause button. */
  function drawEpisodes() {
    if (!latestFeeds) return;
    // One-minute newscasts would crowd out everything else here; they are on the Episodes page.
    const picked = newestEpisodes(latestFeeds.shows, { count: 4, withoutSlugs: ["kcbx-news"] });
    episodes.hidden = picked.length === 0;
    if (episodesList.parentNode !== episodes) {
      replaceChildren(episodes, sectionHead("Local shows, whenever you like", el("a", { href: "#/episodes" }, "All episodes")), episodesList);
    }
    redrawEpisodeRows(episodesList, picked.map(({ show, episode }) => episodeRow(show, episode, { player })));
  }

  // ---- Wiring ----
  const onPlayerChange = () => {
    drawHero();
    drawEpisodes();
  };
  const onNowPlayingChange = () => drawHero();
  player.addEventListener("statechange", onPlayerChange);
  nowPlaying.addEventListener("change", onNowPlayingChange);
  const needleTimer = setInterval(drawHero, NEEDLE_MOVES_EVERY_MS);

  drawHero();
  loadFeeds().then((feeds) => {
    if (isGone || !feeds) return;
    latestFeeds = feeds;
    drawFeeds();
  });

  return () => {
    isGone = true;
    clearInterval(needleTimer);
    player.removeEventListener("statechange", onPlayerChange);
    nowPlaying.removeEventListener("change", onNowPlayingChange);
  };
}

/** Where to find the station on an actual radio, drawn as the road down the coast. */
function dialSection() {
  return el(
    "section",
    { class: "block" },
    sectionHead("On your radio", el("a", { href: "#/listen" }, "Every way to listen")),
    el(
      "ol",
      { class: "plain-list coast-dial", "aria-label": "Frequencies, north to south" },
      DIAL.map((stop) =>
        el(
          "li",
          { class: `coast-stop${stop.isHome ? " is-home" : ""}` },
          el("span", { class: "coast-frequency" }, stop.frequency),
          el("span", { class: "coast-place" }, stop.place, stop.note && el("span", { class: "coast-note" }, stop.note)),
        ),
      ),
    ),
  );
}

function sinceSection() {
  return el(
    "section",
    { class: "block since-block" },
    sectionHead("On the air since 1975"),
    el(
      "p",
      { class: "since-text" },
      "Steve Urbani and Steve Burrell signed KCBX on from a room above Higuera Street on July 27, 1975, with second-hand tube gear and a transmitter on Cuesta Peak. The transmitter is still there.",
    ),
    el("p", {}, el("a", { class: "button-link", href: "#/history" }, "Read the station's story")),
    note(`${STATION.name} is listener-supported.`, "quiet"),
    el("p", {}, outboundLink(STATION.donateUrl, "Donate at kcbx.org", { class: "button-link is-strong" })),
  );
}
