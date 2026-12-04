// Keeps asking the station what is on the air, for each channel, and tells the
// page when the answer changes.
import { buildNowPlaying } from "./nowplaying.js";

// An answer older than this is not shown as "now"; better to say nothing than
// to name a song that ended minutes ago.
const ANSWER_GOES_STALE_AFTER_MS = 3 * 60_000;
// The channel nobody is listening to is checked less often.
const OTHER_CHANNEL_EVERY_NTH_ROUND = 3;

export class NowPlayingStore extends EventTarget {
  #channels;
  #fetchNowPlaying;
  #refreshMs;
  #keepsRefreshingInBackground;
  #answers = new Map(); // channelKey -> { payload, receivedAtMs }
  #failedChannels = new Set();
  #activeChannelKey;
  #roundCount = 0;
  #timer = null;

  /**
   * @param {{channels: object, fetchNowPlaying: (channelId: string) => Promise<object>, refreshMs: number,
   *   keepsRefreshingInBackground?: () => boolean}} options
   */
  constructor({ channels, fetchNowPlaying, refreshMs, keepsRefreshingInBackground = () => false }) {
    super();
    this.#channels = channels;
    this.#fetchNowPlaying = fetchNowPlaying;
    this.#refreshMs = refreshMs;
    this.#keepsRefreshingInBackground = keepsRefreshingInBackground;
  }

  start(activeChannelKey) {
    this.#activeChannelKey = activeChannelKey;
    for (const channelKey of Object.keys(this.#channels)) this.refresh(channelKey);
    this.#timer = setInterval(() => this.#round(), this.#refreshMs);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") this.refresh(this.#activeChannelKey);
    });
  }

  /** The channel the listener cares about gets the frequent checks. */
  setActive(channelKey) {
    if (channelKey === this.#activeChannelKey) return;
    this.#activeChannelKey = channelKey;
    this.refresh(channelKey);
  }

  /** What is on a channel right now, or null if the station has not told us recently. */
  current(channelKey) {
    const answer = this.#answers.get(channelKey);
    if (!answer || Date.now() - answer.receivedAtMs > ANSWER_GOES_STALE_AFTER_MS) return null;
    return buildNowPlaying(answer.payload, Date.now());
  }

  /** "loading" before the first answer, "unavailable" if the station cannot be reached, otherwise "ready". */
  status(channelKey) {
    if (this.current(channelKey)) return "ready";
    return this.#failedChannels.has(channelKey) ? "unavailable" : "loading";
  }

  async refresh(channelKey) {
    const channel = this.#channels[channelKey];
    if (!channel) return;
    try {
      const payload = await this.#fetchNowPlaying(channel.channelId);
      this.#answers.set(channelKey, { payload, receivedAtMs: Date.now() });
      this.#failedChannels.delete(channelKey);
    } catch {
      this.#failedChannels.add(channelKey);
    }
    this.dispatchEvent(new CustomEvent("change", { detail: { channelKey } }));
  }

  #round() {
    const pageIsHidden = document.visibilityState === "hidden";
    if (pageIsHidden && !this.#keepsRefreshingInBackground()) return;
    this.#roundCount += 1;
    this.refresh(this.#activeChannelKey);
    if (this.#roundCount % OTHER_CHANNEL_EVERY_NTH_ROUND !== 0 || pageIsHidden) return;
    for (const channelKey of Object.keys(this.#channels)) {
      if (channelKey !== this.#activeChannelKey) this.refresh(channelKey);
    }
  }
}
