// Every way to hear the station, including how this site behaves on a phone.
import { el, outboundLink } from "../dom.js";
import { CHANNELS, DIAL, LINKS } from "../config.js";
import { wantsAutostart, setAutostart } from "../prefs.js";
import { pageHeader, sectionHead, siteFooter } from "../ui.js";

export function renderListen(container, { player }) {
  const autostartBox = el("input", { type: "checkbox", id: "autostart", checked: wantsAutostart(), onchange: () => setAutostart(autostartBox.checked) });

  container.append(
    pageHeader({ title: "Ways to listen", lead: "On this site, on your phone's lock screen, on the radio, on a speaker." }),
    el(
      "div",
      { class: "page" },
      el(
        "section",
        { class: "block is-first" },
        sectionHead("Right here"),
        el(
          "p",
          { class: "prose" },
          "Press play once and the radio stays on while you move around the site. Lock your phone or switch to another app and it keeps playing, with the song and a pause button on your lock screen.",
        ),
        el("p", {}, el("button", { class: "button-link is-strong", type: "button", onclick: () => player.playLive(player.state.channelKey) }, "Listen live now")),
        el(
          "div",
          { class: "setting" },
          autostartBox,
          el(
            "label",
            { for: "autostart" },
            "Start the radio when I open this site",
            el("span", { class: "setting-note" }, "Most phones still ask for one tap before any sound. That is the phone's rule, not ours."),
          ),
        ),
      ),
      el(
        "section",
        { class: "block" },
        sectionHead("Keep it on your home screen"),
        el(
          "dl",
          { class: "steps-list" },
          el("dt", {}, "iPhone or iPad"),
          el("dd", {}, "In Safari, tap Share, then Add to Home Screen."),
          el("dt", {}, "Android"),
          el("dd", {}, "In Chrome, open the menu, then tap Add to Home screen or Install app."),
        ),
        el("p", { class: "prose" }, "It opens full screen, like an app, straight to what's on the air."),
      ),
      el(
        "section",
        { class: "block" },
        sectionHead("On the radio"),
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
        "section",
        { class: "block" },
        sectionHead("Elsewhere"),
        el(
          "dl",
          { class: "steps-list" },
          el("dt", {}, "The station's own app"),
          el("dd", {}, outboundLink(LINKS.iosApp, "For iPhone"), " and ", outboundLink(LINKS.androidApp, "for Android"), ". Works with CarPlay and Android Auto."),
          el("dt", {}, "A smart speaker"),
          el("dd", {}, "Say “Play KCBX” to Alexa or Google Home."),
          el("dt", {}, "An internet radio or another player"),
          el(
            "dd",
            {},
            "Use the stream addresses directly: ",
            Object.values(CHANNELS).flatMap((channel, position) => [position > 0 && " or ", outboundLink(channel.streamUrl, channel.name)]),
            ".",
          ),
        ),
        el("p", { class: "aside-link" }, outboundLink(LINKS.waysToListen, "The station's full list at kcbx.org")),
      ),
    ),
    siteFooter(),
  );

  return () => {};
}
