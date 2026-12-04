// The station's story, in order, with a source on every entry.
import { el, icon, outboundLink, replaceChildren } from "../dom.js";
import { STATION, DIAL } from "../config.js";
import { formatDuration } from "../time.js";
import { pageHeader, sectionHead, loadingNote, problemNote, siteFooter } from "../ui.js";

function yearsOnAir(nowMs) {
  const signOn = new Date(`${STATION.onAirSince}T12:00:00Z`);
  const now = new Date(nowMs);
  const anniversaryHasPassed = now.getUTCMonth() > signOn.getUTCMonth() || (now.getUTCMonth() === signOn.getUTCMonth() && now.getUTCDate() >= signOn.getUTCDate());
  return now.getUTCFullYear() - signOn.getUTCFullYear() - (anniversaryHasPassed ? 0 : 1);
}

export function renderHistory(container, { player }) {
  let entries = null;
  let isGone = false;
  const timeline = el("div", {}, loadingNote("Opening the archive…"));

  container.append(
    pageHeader({
      title: "On the air since 1975",
      lead: `${yearsOnAir(Date.now())} years of Central Coast radio, from two founders and a corner of a television transmitter building.`,
    }),
    el(
      "div",
      { class: "page" },
      timeline,
      el(
        "section",
        { class: "block" },
        sectionHead("Where the signal goes"),
        el(
          "p",
          { class: "prose" },
          "The main signal comes from Cuesta Peak. Relay transmitters, most paid for with grants and one by Lompoc listeners themselves, carry it into towns the hills would otherwise hide, and KNBX takes it up the Salinas Valley.",
        ),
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
      ),
      el(
        "p",
        { class: "note note-quiet" },
        "Dates come from KCBX's own stories, New Times and public FCC records, linked on each entry. If one is wrong, the station will know: ",
        el("a", { href: `mailto:${STATION.generalEmail}` }, STATION.generalEmail),
        ".",
      ),
    ),
    siteFooter(),
  );

  function draw() {
    if (!entries) return;
    const state = player.state;
    const focusedAudioUrl = timeline.contains(document.activeElement) ? document.activeElement.dataset?.audioUrl ?? null : null;

    replaceChildren(
      timeline,
      el(
        "ol",
        { class: "plain-list timeline" },
        entries.map((entry) => {
          const isThisRecording = entry.listen && state.mode === "episode" && state.episode?.id === entry.listen.audioUrl;
          const isSounding = isThisRecording && (state.status === "playing" || state.status === "connecting");
          return el(
            "li",
            { class: "timeline-entry" },
            el("p", { class: "timeline-when" }, entry.when),
            el("h2", { class: "timeline-title" }, entry.title),
            el("p", { class: "timeline-text" }, entry.text),
            entry.listen &&
              el(
                "button",
                {
                  class: "listen-chip",
                  type: "button",
                  "data-audio-url": entry.listen.audioUrl,
                  onclick: () => (isSounding ? player.pause() : player.playEpisode({ id: entry.listen.audioUrl, ...entry.listen })),
                },
                icon(isSounding ? "pause" : "play"),
                isSounding ? "Pause" : `Hear “${entry.listen.title}”, ${formatDuration(entry.listen.durationSeconds)}`,
              ),
            entry.internalLink && el("p", {}, el("a", { href: entry.internalLink.href }, entry.internalLink.label)),
            entry.sources.length > 0 &&
              el("p", { class: "timeline-sources" }, "Source: ", entry.sources.flatMap((source, position) => [position > 0 && ", ", outboundLink(source.url, source.label)])),
          );
        }),
      ),
    );

    if (focusedAudioUrl) {
      [...timeline.querySelectorAll("[data-audio-url]")].find((button) => button.dataset.audioUrl === focusedAudioUrl)?.focus({ preventScroll: true });
    }
  }

  const onPlayerChange = () => draw();
  player.addEventListener("statechange", onPlayerChange);

  fetch("data/history.json")
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error("history not found"))))
    .then((history) => {
      if (isGone) return;
      entries = history.entries;
      draw();
    })
    .catch(() => {
      if (!isGone) replaceChildren(timeline, problemNote("The timeline didn't load.", { retry: () => window.location.reload() }));
    });

  return () => {
    isGone = true;
    player.removeEventListener("statechange", onPlayerChange);
  };
}
