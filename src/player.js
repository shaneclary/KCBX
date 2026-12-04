// One audio element for the whole site. It lives in the page shell, outside the
// part that changes when you move between sections, so the radio never stops.
//
// The audio is deliberately a plain <audio> element. Routing it through the
// Web Audio API (for a visualiser, say) would let iOS suspend the sound when
// the phone locks, and playing with the screen off is the point.

const RECONNECT_DELAYS_MS = [2_000, 5_000, 12_000];
const STALL_LIMIT_MS = 15_000;
// A connection counts as good once sound has held this long. Until then each
// drop uses up one of the retries above, so a stream that starts and dies
// straight away is given up on instead of being retried for ever.
const STEADY_SOUND_MS = 30_000;
// A paused live stream is kept for a minute so the lock-screen play button still
// works, then dropped: a silent connection costs the listener data and counts
// as a listener in the station's statistics.
const RELEASE_PAUSED_STREAM_AFTER_MS = 60_000;
const HAVE_FUTURE_DATA = 3; // HTMLMediaElement.HAVE_FUTURE_DATA

const INITIAL_STATE = {
  mode: null, // "live" | "episode" | null
  channelKey: "main",
  episode: null,
  status: "idle", // "idle" | "connecting" | "playing" | "paused" | "error"
  message: "",
  positionSeconds: 0,
  durationSeconds: 0,
};

export class RadioPlayer extends EventTarget {
  #audio;
  #channels;
  #state = { ...INITIAL_STATE };
  #listenerWantsSound = false;
  #reconnectAttempt = 0;
  #reconnectTimer = null;
  #stallTimer = null;
  #steadyTimer = null;
  #releaseTimer = null;
  #resumeWhenBackOnline = false;

  constructor(audioElement, channels, startingChannelKey = INITIAL_STATE.channelKey) {
    super();
    this.#audio = audioElement;
    this.#channels = channels;
    if (channels[startingChannelKey]) this.#state.channelKey = startingChannelKey;

    audioElement.addEventListener("playing", () => this.#onSoundFlowing());
    audioElement.addEventListener("waiting", () => this.#onBuffering());
    audioElement.addEventListener("pause", () => {
      // Our own pause() has already recorded itself. This catches the pauses we
      // did not ask for: the lock-screen button, a phone call, headphones pulled out.
      if (this.#state.status !== "playing" || this.#audio.ended) return;
      this.#listenerWantsSound = false;
      this.#clearStallTimer();
      this.#update({ status: "paused" });
      this.#releaseStreamSoon();
    });
    audioElement.addEventListener("ended", () => this.#onEnded());
    audioElement.addEventListener("error", () => this.#onFailure());
    audioElement.addEventListener("timeupdate", () => this.#onProgress());
    audioElement.addEventListener("durationchange", () => this.#onProgress());

    // Driving out of a dead zone: pick the stream back up without being asked.
    globalThis.addEventListener?.("online", () => {
      if (!this.#resumeWhenBackOnline) return;
      this.#resumeWhenBackOnline = false;
      this.playLive(this.#state.channelKey, { quiet: true });
    });
  }

  /** A copy of the current state; safe to keep. */
  get state() {
    return { ...this.#state };
  }

  get channel() {
    return this.#channels[this.#state.channelKey];
  }

  /**
   * Tune in. Always reconnects, so "play" after a pause returns to what is on
   * the air now rather than to where the listener left off.
   * `quiet` marks an attempt the listener did not ask for (starting on arrival);
   * a browser that refuses it is not an error.
   */
  playLive(channelKey = this.#state.channelKey, { quiet = false } = {}) {
    const channel = this.#channels[channelKey];
    if (!channel) return;
    this.#cancelReconnect();
    this.#clearStallTimer();
    this.#resumeWhenBackOnline = false;
    this.#listenerWantsSound = true;
    this.#update({ mode: "live", channelKey, episode: null, status: "connecting", message: "", positionSeconds: 0, durationSeconds: 0 });
    this.#load(channel.streamUrl, { quiet });
    this.#armStallTimer();
  }

  /** Choose a channel without starting it. Used by the switch when the radio is off. */
  selectChannel(channelKey) {
    if (!this.#channels[channelKey] || channelKey === this.#state.channelKey) return;
    this.#update({ channelKey });
  }

  /** Play a recorded episode: { id, title, showTitle, audioUrl, durationSeconds, link }. */
  playEpisode(episode) {
    const isSameEpisode = this.#state.mode === "episode" && this.#state.episode?.id === episode.id;
    this.#cancelReconnect();
    this.#clearStallTimer();
    this.#resumeWhenBackOnline = false;
    this.#listenerWantsSound = true;
    if (isSameEpisode && this.#audio.src && !this.#audio.error) {
      if (this.#audio.ended) this.#audio.currentTime = 0;
      this.#update({ status: "connecting", message: "" });
      this.#start({ quiet: false });
      return;
    }
    clearTimeout(this.#releaseTimer);
    this.#releaseTimer = null;
    this.#update({
      mode: "episode",
      episode,
      status: "connecting",
      message: "",
      positionSeconds: 0,
      durationSeconds: episode.durationSeconds || 0,
    });
    this.#load(episode.audioUrl, { quiet: false });
  }

  /** Start or continue whatever was last chosen; live radio if nothing was. */
  play() {
    if (this.#state.mode === "episode" && this.#state.episode) this.playEpisode(this.#state.episode);
    else this.playLive(this.#state.channelKey);
  }

  pause() {
    this.#listenerWantsSound = false;
    this.#cancelReconnect();
    this.#clearStallTimer();
    this.#resumeWhenBackOnline = false;
    this.#audio.pause();
    if (this.#state.status === "playing" || this.#state.status === "connecting") this.#update({ status: "paused", message: "" });
    this.#releaseStreamSoon();
  }

  toggle() {
    if (this.#state.status === "playing" || this.#state.status === "connecting") this.pause();
    else this.play();
  }

  seekTo(positionSeconds) {
    if (this.#state.mode !== "episode" || !Number.isFinite(this.#audio.duration)) return;
    this.#audio.currentTime = Math.min(Math.max(0, positionSeconds), this.#audio.duration);
    this.#onProgress();
  }

  seekBy(offsetSeconds) {
    this.seekTo(this.#audio.currentTime + offsetSeconds);
  }

  #load(sourceUrl, { quiet }) {
    clearTimeout(this.#releaseTimer);
    this.#releaseTimer = null;
    this.#audio.src = sourceUrl;
    this.#audio.load();
    this.#start({ quiet });
  }

  #start({ quiet }) {
    const playAttempt = this.#audio.play();
    if (!playAttempt || typeof playAttempt.catch !== "function") return;
    playAttempt.catch((playError) => {
      if (playError.name === "AbortError") return; // a newer request, or a pause, replaced this one
      if (playError.name === "NotAllowedError") {
        // The browser wants a tap before any sound. Normal on phones.
        this.#listenerWantsSound = false;
        this.#clearStallTimer();
        this.#update({ status: "idle", message: quiet ? "" : "Tap play to start listening." });
        this.#releaseStream();
        return;
      }
      this.#onFailure();
    });
  }

  #onSoundFlowing() {
    this.#clearStallTimer();
    if (this.#state.status !== "playing" || this.#state.message) this.#update({ status: "playing", message: "" });
    this.#steadyTimer ??= setTimeout(() => {
      this.#steadyTimer = null;
      this.#reconnectAttempt = 0;
    }, STEADY_SOUND_MS);
  }

  #onBuffering() {
    if (!this.#listenerWantsSound) return;
    if (this.#state.status === "playing") this.#update({ status: "connecting" });
    if (this.#state.mode === "live") this.#armStallTimer();
  }

  /** A live stream that stays silent this long has dropped; reconnect rather than wait forever. */
  #armStallTimer() {
    if (this.#stallTimer) return;
    this.#stallTimer = setTimeout(() => {
      this.#stallTimer = null;
      if (!this.#listenerWantsSound || this.#state.status === "playing") return;
      const soundIsFlowing = !this.#audio.paused && this.#audio.readyState >= HAVE_FUTURE_DATA;
      if (soundIsFlowing) this.#onSoundFlowing();
      else this.#onFailure();
    }, STALL_LIMIT_MS);
  }

  #onEnded() {
    if (this.#state.mode === "live") {
      // A live stream should never end; the connection dropped.
      this.#onFailure();
      return;
    }
    this.#listenerWantsSound = false;
    this.#update({ status: "paused" });
  }

  #onFailure() {
    this.#clearStallTimer();
    if (!this.#listenerWantsSound || this.#reconnectTimer) return;

    if (this.#state.mode === "live" && this.#reconnectAttempt < RECONNECT_DELAYS_MS.length) {
      const delayMs = RECONNECT_DELAYS_MS[this.#reconnectAttempt];
      this.#reconnectAttempt += 1;
      this.#update({ status: "connecting", message: "Reconnecting…" });
      this.#reconnectTimer = setTimeout(() => {
        this.#reconnectTimer = null;
        if (!this.#listenerWantsSound) return;
        this.#load(this.channel.streamUrl, { quiet: true });
        this.#armStallTimer();
      }, delayMs);
      return;
    }

    this.#listenerWantsSound = false;
    this.#reconnectAttempt = 0;
    if (this.#state.mode === "live") {
      this.#resumeWhenBackOnline = true;
      this.#update({ status: "error", message: "Can't reach the stream. Check your connection, then tap play." });
      this.#releaseStream();
    } else {
      this.#update({ status: "error", message: "Can't load this episode. Tap play to try again." });
    }
  }

  #onProgress() {
    // Sound that is advancing is sound that is playing, whatever earlier events suggested.
    if (this.#state.status === "connecting" && this.#listenerWantsSound && !this.#audio.paused && this.#audio.readyState >= HAVE_FUTURE_DATA) {
      this.#onSoundFlowing();
    }
    if (this.#state.mode !== "episode") return;
    const durationSeconds = Number.isFinite(this.#audio.duration) ? this.#audio.duration : this.#state.durationSeconds;
    this.#state = { ...this.#state, positionSeconds: this.#audio.currentTime, durationSeconds };
    this.dispatchEvent(new CustomEvent("progress", { detail: this.state }));
  }

  /** Close the connection to a live stream nobody is listening to. Episodes keep their place. */
  #releaseStream() {
    clearTimeout(this.#releaseTimer);
    this.#releaseTimer = null;
    if (this.#state.mode !== "live" || this.#listenerWantsSound) return;
    this.#audio.removeAttribute("src");
    this.#audio.load();
  }

  #releaseStreamSoon() {
    clearTimeout(this.#releaseTimer);
    this.#releaseTimer = null;
    if (this.#state.mode !== "live") return;
    this.#releaseTimer = setTimeout(() => this.#releaseStream(), RELEASE_PAUSED_STREAM_AFTER_MS);
  }

  #cancelReconnect() {
    clearTimeout(this.#reconnectTimer);
    this.#reconnectTimer = null;
    this.#reconnectAttempt = 0;
  }

  #clearStallTimer() {
    clearTimeout(this.#stallTimer);
    this.#stallTimer = null;
  }

  #update(changes) {
    this.#state = { ...this.#state, ...changes };
    if (this.#state.status !== "playing") {
      // Sound has stopped, so the count towards a steady connection starts over.
      clearTimeout(this.#steadyTimer);
      this.#steadyTimer = null;
    }
    this.dispatchEvent(new CustomEvent("statechange", { detail: this.state }));
  }
}
