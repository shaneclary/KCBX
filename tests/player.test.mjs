import test, { afterEach, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import { RadioPlayer } from "../src/player.js";

const CHANNELS = {
  main: { key: "main", name: "KCBX 90.1 FM", streamUrl: "https://stream.example/kcbx.mp3" },
  second: { key: "second", name: "KCBX 2", streamUrl: "https://stream.example/hd2.mp3" },
};

const EPISODE = { id: "ep-1", title: "KCBX 50th Anniversary Special", showTitle: "Issues & Ideas", audioUrl: "https://audio.example/50th.mp3", durationSeconds: 3540 };

const RETRY_DELAYS_MS = [2_000, 5_000, 12_000];

// Every test runs on mock timers. The player sets long ones (a minute before it
// lets go of a paused stream), and a real one would hold the test run open.
beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
afterEach(() => mock.timers.reset());

/** Stands in for the browser's <audio> element. */
class FakeAudio extends EventTarget {
  src = "";
  paused = true;
  ended = false;
  error = null;
  readyState = 0;
  currentTime = 0;
  duration = Number.NaN;
  connectCount = 0; // how many times a stream or file was actually requested
  browserBlocksSound = false;

  load() {
    if (this.src) this.connectCount += 1;
    this.paused = true;
    this.ended = false;
  }

  removeAttribute(attributeName) {
    if (attributeName === "src") this.src = "";
  }

  play() {
    if (this.browserBlocksSound) return Promise.reject(Object.assign(new Error("needs a tap"), { name: "NotAllowedError" }));
    this.paused = false;
    return Promise.resolve();
  }

  pause() {
    if (this.paused) return;
    this.paused = true;
    this.emit("pause");
  }

  emit(eventType) {
    this.dispatchEvent(new Event(eventType));
  }

  startSound() {
    this.readyState = 4;
    this.emit("playing");
  }

  /** The buffer has run dry and nothing more is arriving. */
  runDry() {
    this.readyState = 2;
    this.emit("waiting");
  }
}

function createPlayer() {
  const audio = new FakeAudio();
  const player = new RadioPlayer(audio, CHANNELS);
  return { audio, player };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test("tuning in loads the channel's stream and reports playing once sound arrives", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  assert.equal(audio.src, "https://stream.example/kcbx.mp3");
  assert.equal(player.state.mode, "live");
  assert.equal(player.state.status, "connecting");
  audio.startSound();
  assert.equal(player.state.status, "playing");
});

test("a browser that refuses to start sound on arrival is not treated as an error", async () => {
  const { audio, player } = createPlayer();
  audio.browserBlocksSound = true;
  player.playLive("main", { quiet: true });
  await settle();
  assert.equal(player.state.status, "idle");
  assert.equal(player.state.message, "");

  audio.browserBlocksSound = false;
  player.toggle(); // the listener taps play
  audio.startSound();
  assert.equal(player.state.status, "playing");
});

test("pausing live radio and pressing play again rejoins the live broadcast", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.startSound();
  player.toggle();
  assert.equal(player.state.status, "paused");
  assert.equal(audio.paused, true);

  const loadsBeforeResume = audio.connectCount;
  player.toggle();
  assert.equal(audio.connectCount, loadsBeforeResume + 1, "the stream is reloaded, not resumed from a stale buffer");
  assert.equal(player.state.status, "connecting");
});

test("a pause from outside the page (lock screen, phone call) is reflected", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.startSound();
  audio.pause();
  assert.equal(player.state.status, "paused");
});

test("a pause event while a new stream is still connecting is ignored", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.emit("pause");
  assert.equal(player.state.status, "connecting");
});

test("switching channels loads the other stream", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.startSound();
  player.playLive("second");
  assert.equal(audio.src, "https://stream.example/hd2.mp3");
  assert.equal(player.state.channelKey, "second");
  assert.equal(player.channel.name, "KCBX 2");
});

test("selectChannel changes the channel without starting the radio", () => {
  const { audio, player } = createPlayer();
  player.selectChannel("second");
  assert.equal(player.state.channelKey, "second");
  assert.equal(player.state.status, "idle");
  assert.equal(audio.connectCount, 0);
  player.selectChannel("nowhere");
  assert.equal(player.state.channelKey, "second");
});

test("a dropped live stream reconnects three times, then says what to do", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.startSound();
  const loadsWhilePlaying = audio.connectCount;

  audio.emit("error");
  assert.equal(player.state.status, "connecting");
  assert.equal(player.state.message, "Reconnecting…");
  mock.timers.tick(2_000);
  assert.equal(audio.connectCount, loadsWhilePlaying + 1);

  audio.emit("error");
  mock.timers.tick(5_000);
  audio.emit("error");
  mock.timers.tick(12_000);
  assert.equal(audio.connectCount, loadsWhilePlaying + 3);

  audio.emit("error");
  assert.equal(player.state.status, "error");
  assert.match(player.state.message, /Can't reach the stream/);
});

test("a reconnect that succeeds clears the message", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.startSound();
  audio.emit("error");
  mock.timers.tick(2_000);
  audio.startSound();
  assert.equal(player.state.status, "playing");
  assert.equal(player.state.message, "");
});

test("a stream that dies each time it starts is given up on, not retried for ever", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.startSound();
  const loadsWhilePlaying = audio.connectCount;

  for (const delayMs of RETRY_DELAYS_MS) {
    audio.emit("error");
    mock.timers.tick(delayMs);
    audio.startSound(); // a second of sound, then it dies again
    mock.timers.tick(1_000);
  }
  audio.emit("error");

  assert.equal(player.state.status, "error");
  assert.match(player.state.message, /Can't reach the stream/);
  assert.equal(audio.connectCount, loadsWhilePlaying + 3);
  mock.timers.tick(10 * 60_000);
  assert.equal(audio.connectCount, loadsWhilePlaying + 3, "nothing more is requested until the listener asks");
});

test("once sound has held for half a minute, a later drop gets the full set of retries", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.startSound();
  audio.emit("error");
  mock.timers.tick(2_000);
  audio.emit("error");
  mock.timers.tick(5_000);
  audio.startSound();
  mock.timers.tick(30_000); // a good connection

  const loadsBeforeDrop = audio.connectCount;
  for (const delayMs of RETRY_DELAYS_MS) {
    audio.emit("error");
    assert.equal(player.state.message, "Reconnecting…");
    mock.timers.tick(delayMs);
  }
  assert.equal(audio.connectCount, loadsBeforeDrop + 3);
});

test("time spent stalled does not count as good sound", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.startSound();
  audio.emit("error"); // first retry used
  mock.timers.tick(2_000);
  audio.startSound();
  mock.timers.tick(20_000);
  audio.runDry();
  mock.timers.tick(15_000); // the stall limit: 35 seconds since sound began, only 20 of them sound

  assert.equal(player.state.message, "Reconnecting…");
  const loadsBeforeRetry = audio.connectCount;
  mock.timers.tick(2_000);
  assert.equal(audio.connectCount, loadsBeforeRetry, "this is the second retry, so it waits longer than the first");
  mock.timers.tick(3_000);
  assert.equal(audio.connectCount, loadsBeforeRetry + 1);
});

test("a live stream that never produces sound is treated as dropped after fifteen seconds", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  mock.timers.tick(15_000);
  assert.equal(player.state.message, "Reconnecting…");
  mock.timers.tick(2_000);
  assert.equal(audio.connectCount, 2);
});

test("pausing cancels a pending reconnect", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.startSound();
  audio.emit("error");
  const loadsBeforePause = audio.connectCount;
  player.pause();
  mock.timers.tick(60_000);
  assert.equal(audio.connectCount, loadsBeforePause);
  assert.equal(player.state.status, "paused");
});

test("a short rebuffer shows as connecting and recovers when sound resumes", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.startSound();
  audio.emit("waiting");
  assert.equal(player.state.status, "connecting");
  audio.emit("timeupdate"); // time is advancing again
  assert.equal(player.state.status, "playing");
});

test("an episode plays, reports progress, seeks within bounds and stops at its end", () => {
  const { audio, player } = createPlayer();
  const progressReports = [];
  player.addEventListener("progress", (event) => progressReports.push(event.detail.positionSeconds));

  player.playEpisode(EPISODE);
  assert.equal(audio.src, "https://audio.example/50th.mp3");
  assert.equal(player.state.mode, "episode");
  assert.equal(player.state.durationSeconds, 3540, "the feed's length is shown until the file reports its own");

  audio.duration = 3542;
  audio.startSound();
  audio.currentTime = 100;
  audio.emit("timeupdate");
  assert.equal(player.state.positionSeconds, 100);
  assert.equal(player.state.durationSeconds, 3542);
  assert.deepEqual(progressReports.at(-1), 100);

  player.seekBy(30);
  assert.equal(audio.currentTime, 130);
  player.seekBy(-500);
  assert.equal(audio.currentTime, 0);
  player.seekTo(99_999);
  assert.equal(audio.currentTime, 3542);

  audio.ended = true;
  audio.paused = true;
  audio.emit("ended");
  assert.equal(player.state.status, "paused");
});

test("play after an episode ends starts it over without downloading it again", () => {
  const { audio, player } = createPlayer();
  player.playEpisode(EPISODE);
  audio.duration = 3542;
  audio.startSound();
  audio.currentTime = 3542;
  audio.ended = true;
  audio.paused = true;
  audio.emit("ended");

  const loadsBeforeReplay = audio.connectCount;
  player.play();
  assert.equal(audio.connectCount, loadsBeforeReplay);
  assert.equal(audio.currentTime, 0);
  assert.equal(player.state.mode, "episode");
});

test("an episode that fails to load says so and does not loop on retries", () => {
  const { audio, player } = createPlayer();
  player.playEpisode(EPISODE);
  const loadsBeforeFailure = audio.connectCount;
  audio.emit("error");
  mock.timers.tick(60_000);
  assert.equal(player.state.status, "error");
  assert.match(player.state.message, /Can't load this episode/);
  assert.equal(audio.connectCount, loadsBeforeFailure);
});

test("going back to live radio from an episode drops the episode", () => {
  const { audio, player } = createPlayer();
  player.playEpisode(EPISODE);
  audio.startSound();
  player.playLive("main");
  assert.equal(player.state.mode, "live");
  assert.equal(player.state.episode, null);
  assert.equal(audio.src, "https://stream.example/kcbx.mp3");
});

test("a refused start on arrival lets go of the stream instead of holding a silent connection", async () => {
  const { audio, player } = createPlayer();
  audio.browserBlocksSound = true;
  player.playLive("main", { quiet: true });
  await settle();
  assert.equal(audio.src, "", "no listener, no connection to the station");
  assert.equal(player.state.status, "idle");
});

test("a paused live stream is let go after a minute, and play connects afresh", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.startSound();
  player.pause();
  assert.equal(audio.src, "https://stream.example/kcbx.mp3", "kept briefly so lock-screen play still works");
  mock.timers.tick(60_000);
  assert.equal(audio.src, "");
  assert.equal(player.state.status, "paused");

  player.play();
  assert.equal(audio.src, "https://stream.example/kcbx.mp3");
  assert.equal(player.state.status, "connecting");
});

test("a pause from the lock screen also lets go of the stream after a minute", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.startSound();
  audio.pause();
  mock.timers.tick(60_000);
  assert.equal(audio.src, "");
});

test("resuming within the minute cancels the release", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.startSound();
  player.pause();
  mock.timers.tick(30_000);
  player.play();
  audio.startSound();
  mock.timers.tick(60_000);
  assert.equal(audio.src, "https://stream.example/kcbx.mp3");
  assert.equal(player.state.status, "playing");
});

test("a paused episode keeps its place; only live streams are let go", () => {
  const { audio, player } = createPlayer();
  player.playEpisode(EPISODE);
  audio.startSound();
  player.pause();
  mock.timers.tick(10 * 60_000);
  assert.equal(audio.src, "https://audio.example/50th.mp3");
});

test("giving up on a dead stream lets go of it", () => {
  const { audio, player } = createPlayer();
  player.playLive("main");
  audio.startSound();
  for (const delayMs of RETRY_DELAYS_MS) {
    audio.emit("error");
    mock.timers.tick(delayMs);
  }
  audio.emit("error");
  assert.equal(player.state.status, "error");
  assert.equal(audio.src, "");
});
