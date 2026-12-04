// The player that stays at the bottom of every page, and the full-screen
// version it opens into.
import { CHANNELS } from "./config.js";
import { el, icon, outboundLink, replaceChildren } from "./dom.js";
import { firstSentence } from "./format.js";
import { formatClock, formatTimecode } from "./time.js";
import { dialScale } from "./ui.js";
import { wantsAutostart, setAutostart } from "./prefs.js";

const SKIP_BACK_SECONDS = 15;
const SKIP_FORWARD_SECONDS = 30;

function isSounding(state) {
  return state.status === "playing" || state.status === "connecting";
}

export function startDock({ player, nowPlaying }) {
  const dock = document.querySelector(".dock");
  const toggleButton = dock.querySelector("[data-toggle-play]");
  const kicker = dock.querySelector("[data-dock-kicker]");
  const title = dock.querySelector("[data-dock-title]");
  const subtitle = dock.querySelector("[data-dock-subtitle]");
  const progress = dock.querySelector("[data-dock-progress]");
  const progressFill = progress.querySelector("span");
  const playerSheet = document.querySelector("[data-player-sheet]");
  const sheetBody = document.querySelector("[data-player-sheet-body]");
  const menuSheet = document.querySelector("[data-menu-sheet]");

  toggleButton.addEventListener("click", () => player.toggle());
  for (const opener of document.querySelectorAll("[data-open-player]")) opener.addEventListener("click", openPlayerSheet);
  document.querySelector("[data-open-menu]").addEventListener("click", () => menuSheet.showModal());
  for (const closer of document.querySelectorAll("[data-close-sheet]")) closer.addEventListener("click", () => closer.closest("dialog").close());
  for (const sheet of [playerSheet, menuSheet]) {
    sheet.addEventListener("click", (clickEvent) => {
      // A tap on the dimmed area outside the sheet closes it. So does a link to
      // one of this site's pages: going to another page closes every sheet
      // anyway, but a link to the page already showing would leave it open.
      if (clickEvent.target === sheet || clickEvent.target.closest('a[href^="#/"]')) sheet.close();
    });
  }

  // ---- The dock ----
  function drawDock() {
    const state = player.state;
    const channel = CHANNELS[state.channelKey];
    const current = nowPlaying.current(state.channelKey);
    const sounding = isSounding(state);
    dock.dataset.status = state.status;

    if (state.mode === "episode" && state.episode) {
      kicker.textContent = state.episode.showTitle;
      title.textContent = state.episode.title;
      subtitle.textContent = state.message;
      toggleButton.setAttribute("aria-label", sounding ? "Pause" : `Play ${state.episode.title}`);
    } else {
      kicker.textContent = sounding ? `Live on ${channel.name}` : `On ${channel.name} now`;
      title.textContent = current?.song?.title ?? current?.program.name ?? "Listen live";
      subtitle.textContent = state.message || current?.song?.byline || (current ? `Until ${formatClock(current.program.endMs)}` : "");
      toggleButton.setAttribute("aria-label", sounding ? "Pause" : "Listen live");
    }
    subtitle.hidden = subtitle.textContent === "";
    drawDockProgress(state);
  }

  function drawDockProgress(state) {
    const hasLength = state.mode === "episode" && state.durationSeconds > 0;
    progress.hidden = !hasLength;
    if (hasLength) progressFill.style.width = `${Math.min(100, (state.positionSeconds / state.durationSeconds) * 100).toFixed(2)}%`;
  }

  // ---- The full player ----
  let drawnSignature = "";
  let isDraggingSeek = false;
  let seekSlider = null;
  let elapsedText = null;
  let remainingText = null;

  function openPlayerSheet() {
    drawnSignature = "";
    drawSheet({ isOpening: true });
    playerSheet.showModal();
  }

  function drawSheet({ isOpening = false } = {}) {
    if (!isOpening && !playerSheet.open) return;
    const state = player.state;
    const channel = CHANNELS[state.channelKey];
    const current = nowPlaying.current(state.channelKey);
    const showsEpisode = state.mode === "episode" && state.episode;

    // Redraw only when something a listener can see has changed.
    const signature = JSON.stringify(
      showsEpisode
        ? ["episode", state.episode.id, state.status, state.message]
        : ["live", channel.key, state.mode, state.status, state.message, current?.program.name, current?.program.endMs, current?.song?.startMs, current?.upNext?.name, Math.floor(Date.now() / 60_000)],
    );
    if (signature === drawnSignature) return;
    drawnSignature = signature;

    const focusKey = sheetBody.contains(document.activeElement) ? document.activeElement.dataset.focusKey : null;
    replaceChildren(sheetBody, showsEpisode ? episodeSheet(state) : liveSheet(state, channel, current));
    if (focusKey) sheetBody.querySelector(`[data-focus-key="${focusKey}"]`)?.focus({ preventScroll: true });
  }

  function sheetHead(label) {
    return el(
      "div",
      { class: "sheet-head" },
      el("p", { class: "sheet-label" }, label),
      el("button", { class: "icon-button", type: "button", "aria-label": "Close player", "data-focus-key": "close", onclick: () => playerSheet.close() }, icon("down")),
    );
  }

  function bigToggle(state, idleLabel) {
    const sounding = isSounding(state);
    return el(
      "button",
      { class: `listen-button is-large${sounding ? " is-sounding" : ""}`, type: "button", "data-focus-key": "toggle", onclick: () => player.toggle() },
      el("span", { class: "listen-icon" }, icon(sounding ? "pause" : "play")),
      el("span", {}, sounding ? (state.status === "connecting" ? "Connecting…" : "Pause") : idleLabel),
    );
  }

  function liveSheet(state, channel, current) {
    const liveIsSounding = state.mode === "live" && isSounding(state);
    const autostartBox = el("input", { type: "checkbox", id: "sheet-autostart", "data-focus-key": "autostart", checked: wantsAutostart(), onchange: () => setAutostart(autostartBox.checked) });

    return [
      sheetHead(liveIsSounding ? "Listening live" : "Live radio"),
      el(
        "div",
        { class: "band-switch", role: "group", "aria-label": "Channel" },
        Object.values(CHANNELS).map((option) =>
          el(
            "button",
            {
              class: "band-option",
              type: "button",
              "aria-pressed": String(option.key === channel.key),
              "data-focus-key": `channel-${option.key}`,
              onclick: () => (liveIsSounding ? player.playLive(option.key) : player.selectChannel(option.key)),
            },
            option.shortName,
          ),
        ),
      ),
      el("p", { class: "sheet-channel-about" }, channel.about),
      el("h2", { class: "sheet-title" }, current?.song?.title ?? current?.program.name ?? channel.name),
      current?.song?.byline && el("p", { class: "sheet-byline" }, current.song.byline),
      current?.song &&
        (current.song.composer || current.song.album) &&
        el("p", { class: "sheet-credit" }, [current.song.composer && `Composed by ${current.song.composer}`, current.song.album && `From ${current.song.album}`].filter(Boolean).join(". ")),
      current &&
        el(
          "div",
          { class: "sheet-show" },
          current.song && el("p", { class: "sheet-show-name" }, current.program.name),
          dialScale({ startMs: current.program.startMs, endMs: current.program.endMs, label: current.program.name }),
          current.program.description && el("p", { class: "sheet-about" }, firstSentence(current.program.description, 220)),
          current.program.link && el("p", {}, outboundLink(current.program.link, "About the show", { "data-focus-key": "show-link", "aria-label": `About the show: ${current.program.name}` })),
        ),
      el("div", { class: "sheet-controls" }, bigToggle(state, "Listen live")),
      state.mode === "live" && state.message && el("p", { class: "sheet-message", role: "status" }, state.message),
      current?.upNext &&
        el("p", { class: "sheet-next" }, el("span", { class: "sheet-next-label" }, `Up next at ${formatClock(current.upNext.startMs)}`), current.upNext.name),
      el(
        "p",
        { class: "sheet-links" },
        el("a", { href: "#/schedule", "data-focus-key": "schedule" }, "Schedule"),
        el("a", { href: "#/songs", "data-focus-key": "songs" }, "What was that song?"),
        el("a", { href: "#/requests", "data-focus-key": "requests" }, "Send a request"),
      ),
      el("div", { class: "setting" }, autostartBox, el("label", { for: "sheet-autostart" }, "Start the radio when I open this site")),
    ];
  }

  function episodeSheet(state) {
    const episode = state.episode;
    seekSlider = el("input", {
      class: "seek-slider",
      type: "range",
      min: "0",
      max: String(Math.max(1, Math.round(state.durationSeconds))),
      step: "1",
      value: String(Math.round(state.positionSeconds)),
      "aria-label": "Position in the episode",
      "data-focus-key": "seek",
      onpointerdown: () => (isDraggingSeek = true),
      oninput: () => {
        isDraggingSeek = true;
        elapsedText.textContent = formatTimecode(Number(seekSlider.value));
      },
      onchange: () => {
        isDraggingSeek = false;
        player.seekTo(Number(seekSlider.value));
      },
    });
    elapsedText = el("span", {}, formatTimecode(state.positionSeconds));
    remainingText = el("span", {}, `-${formatTimecode(Math.max(0, state.durationSeconds - state.positionSeconds))}`);

    return [
      sheetHead("On demand"),
      el("p", { class: "sheet-show-name" }, episode.showTitle),
      el("h2", { class: "sheet-title" }, episode.title),
      el("div", { class: "seek" }, seekSlider, el("div", { class: "seek-times" }, elapsedText, remainingText)),
      el(
        "div",
        { class: "sheet-controls" },
        el("button", { class: "skip-button", type: "button", "aria-label": `Back ${SKIP_BACK_SECONDS} seconds`, "data-focus-key": "back", onclick: () => player.seekBy(-SKIP_BACK_SECONDS) }, icon("back"), el("span", {}, String(SKIP_BACK_SECONDS))),
        bigToggle(state, "Play"),
        el("button", { class: "skip-button", type: "button", "aria-label": `Forward ${SKIP_FORWARD_SECONDS} seconds`, "data-focus-key": "forward", onclick: () => player.seekBy(SKIP_FORWARD_SECONDS) }, icon("forward"), el("span", {}, String(SKIP_FORWARD_SECONDS))),
      ),
      state.message && el("p", { class: "sheet-message", role: "status" }, state.message),
      el(
        "p",
        { class: "sheet-links" },
        el("button", { class: "button-link", type: "button", "data-focus-key": "live", onclick: () => player.playLive(state.channelKey) }, "Back to live radio"),
        episode.link && outboundLink(episode.link, "Episode page on kcbx.org", { "data-focus-key": "episode-link", "aria-label": `Episode page on kcbx.org: ${episode.title}` }),
      ),
    ];
  }

  function drawSeek(state) {
    if (!playerSheet.open || state.mode !== "episode" || !seekSlider?.isConnected) return;
    seekSlider.max = String(Math.max(1, Math.round(state.durationSeconds)));
    if (isDraggingSeek) return;
    seekSlider.value = String(Math.round(state.positionSeconds));
    elapsedText.textContent = formatTimecode(state.positionSeconds);
    remainingText.textContent = `-${formatTimecode(Math.max(0, state.durationSeconds - state.positionSeconds))}`;
  }

  // ---- Wiring ----
  player.addEventListener("statechange", () => {
    drawDock();
    drawSheet();
  });
  player.addEventListener("progress", (progressEvent) => {
    drawDockProgress(progressEvent.detail);
    drawSeek(progressEvent.detail);
  });
  nowPlaying.addEventListener("change", () => {
    drawDock();
    drawSheet();
  });
  drawDock();
}

