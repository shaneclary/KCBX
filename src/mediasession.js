// Puts the radio on the phone's lock screen, notification shade, car display
// and headphone buttons, the way a music app does. The browser keeps a plain
// <audio> element playing after the listener leaves the page or locks the
// phone; this tells the system what to show and wires up its buttons.
import { lockScreenText } from "./nowplaying.js";

const ARTWORK_SIZES = [96, 192, 512];
const SKIP_BACK_SECONDS = 15;
const SKIP_FORWARD_SECONDS = 30;

export function bindMediaSession({ player, nowPlayingStore }) {
  if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
  const session = navigator.mediaSession;

  const artwork = ARTWORK_SIZES.map((size) => ({
    src: new URL(`icons/artwork-${size}.png`, document.baseURI).href,
    sizes: `${size}x${size}`,
    type: "image/png",
  }));

  const setHandler = (action, handler) => {
    try {
      session.setActionHandler(action, handler);
    } catch {
      // This browser does not offer that button.
    }
  };

  setHandler("play", () => player.play());
  setHandler("pause", () => player.pause());
  setHandler("stop", () => player.pause());

  let shownText = "";
  let seekButtonsAreShown = null;

  function refresh() {
    const state = player.state;
    if (!state.mode) return;

    const text = lockScreenText({
      mode: state.mode,
      channelName: player.channel.name,
      nowPlaying: nowPlayingStore.current(state.channelKey),
      episode: state.episode,
    });
    const textKey = JSON.stringify(text);
    if (textKey !== shownText) {
      shownText = textKey;
      session.metadata = new MediaMetadata({ ...text, artwork });
    }

    session.playbackState = state.status === "playing" || state.status === "connecting" ? "playing" : "paused";

    // Live radio cannot be skipped through; an episode can.
    const wantsSeekButtons = state.mode === "episode";
    if (wantsSeekButtons !== seekButtonsAreShown) {
      seekButtonsAreShown = wantsSeekButtons;
      setHandler("seekbackward", wantsSeekButtons ? (details) => player.seekBy(-(details.seekOffset || SKIP_BACK_SECONDS)) : null);
      setHandler("seekforward", wantsSeekButtons ? (details) => player.seekBy(details.seekOffset || SKIP_FORWARD_SECONDS) : null);
      setHandler("seekto", wantsSeekButtons ? (details) => player.seekTo(details.seekTime) : null);
    }
  }

  function refreshPosition(event) {
    const { mode, positionSeconds, durationSeconds } = event.detail;
    if (mode !== "episode" || !Number.isFinite(durationSeconds) || durationSeconds <= 0 || !session.setPositionState) return;
    try {
      session.setPositionState({ duration: durationSeconds, position: Math.min(positionSeconds, durationSeconds), playbackRate: 1 });
    } catch {
      // Some browsers reject a position reported before the duration is known.
    }
  }

  player.addEventListener("statechange", refresh);
  player.addEventListener("progress", refreshPosition);
  nowPlayingStore.addEventListener("change", refresh);
}
