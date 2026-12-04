// The site takes its light from the sky over the transmitter: fog-grey at
// dawn, blue by day, amber before sunset, dark with stars at night. This file
// works out which, tells the stylesheet, and draws the hills.
import { skyState } from "./sun.js";
import { stationDateKey, instantAtStationTime } from "./time.js";
import { el } from "./dom.js";

const RECHECK_EVERY_MS = 60_000;

// The colour at the top of each sky, so the browser's own toolbar blends into it.
const TOOLBAR_COLOUR = { night: "#0b1230", dusk: "#27295f", golden: "#6fa9cf", day: "#86bfe8", dawn: "#a9b4c1" };

/**
 * Now, unless the address carries `?at=16:30` or `?at=2026-06-21T19:30`
 * (station time). That freezes the sky at that moment so each look can be
 * previewed; it does not change what the schedule says is on the air.
 */
function skyClock() {
  const requested = new URLSearchParams(window.location.search).get("at");
  const match = requested?.match(/^(?:(\d{4}-\d{2}-\d{2})T)?(\d{1,2}):(\d{2})$/);
  if (!match) return Date.now();
  const [, dateKey, hour, minute] = match;
  return instantAtStationTime(dateKey ?? stationDateKey(Date.now()), Number(hour), Number(minute));
}

function applySky() {
  const sky = skyState(skyClock());
  const root = document.documentElement;
  root.dataset.sky = sky.phase;
  root.dataset.theme = sky.isDark ? "dark" : "light";

  root.dataset.sun = sky.sunProgress === null ? "down" : "up";
  if (sky.sunProgress !== null) {
    // Left to right, highest at solar noon. The sun keeps to the strip above the
    // hills so it never sits behind the words; near sunrise and sunset the ridge hides part of it.
    root.style.setProperty("--sun-x", (10 + 80 * sky.sunProgress).toFixed(1));
    root.style.setProperty("--sun-y", (60 - 50 * Math.sin(Math.PI * sky.sunProgress)).toFixed(1));
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", TOOLBAR_COLOUR[sky.phase]);
}

export function startSky() {
  applySky();
  setInterval(applySky, RECHECK_EVERY_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") applySky();
  });
}

// The Santa Lucia ridge with the transmitter on Cuesta Peak, the chain of
// morros running down to the rock at the water, and an oak-dotted hill up close.
// Drawn for this site; a sketch of the place, not a survey. On a phone the whole
// scene shows. On a wide screen the box is shallower than the drawing, so it is
// anchored at the top: the ridge and tower stay, the foreground falls below the fold.
const LAND_MARKUP = `
<svg xmlns="http://www.w3.org/2000/svg" class="sky-land" viewBox="0 0 1200 400" preserveAspectRatio="xMinYMin slice" focusable="false">
  <path class="land-far" d="M0 262 C80 250 150 244 230 236 S360 214 420 190 S500 136 540 122 S572 112 584 118 S660 158 740 176 S900 206 1000 198 S1130 180 1200 186 L1200 400 L0 400 Z"/>
  <g class="tower">
    <path d="M556 117 L562 50 L568 117 M558.4 100 H565.6 M559.6 84 H564.4 M560.6 68 H563.4"/>
    <circle class="signal-ring" cx="562" cy="48" r="10"/>
    <circle class="signal-ring" cx="562" cy="48" r="10"/>
    <circle class="signal-ring" cx="562" cy="48" r="10"/>
    <circle class="beacon" cx="562" cy="47" r="3.2"/>
  </g>
  <rect class="land-sea" x="0" y="304" width="260" height="96"/>
  <path class="land-mid" d="M0 322 L84 322 C98 284 118 258 142 256 S182 284 202 314 C226 292 246 250 270 246 S312 274 334 300 C358 270 376 222 398 216 C406 214 412 221 420 217 S452 256 472 290 C500 284 540 280 580 282 S640 262 668 244 C684 234 700 230 716 236 S770 268 810 280 S960 290 1060 284 S1150 290 1200 286 L1200 400 L0 400 Z"/>
  <path class="land-near" d="M0 374 C110 354 230 346 360 354 S600 382 740 368 S1000 334 1200 346 L1200 400 L0 400 Z"/>
  <g class="land-oak">
    <ellipse cx="118" cy="347" rx="21" ry="12"/><ellipse cx="136" cy="351" rx="14" ry="9"/><rect x="117" y="352" width="3" height="12"/>
    <ellipse cx="396" cy="345" rx="24" ry="13"/><ellipse cx="376" cy="350" rx="13" ry="8"/><rect x="395" y="352" width="3" height="12"/>
    <ellipse cx="690" cy="360" rx="19" ry="11"/><rect x="689" y="364" width="3" height="11"/>
    <ellipse cx="958" cy="333" rx="23" ry="12"/><ellipse cx="978" cy="337" rx="13" ry="8"/><rect x="957" y="338" width="3" height="12"/>
    <ellipse cx="1096" cy="336" rx="17" ry="10"/><rect x="1095" y="340" width="3" height="11"/>
  </g>
</svg>`;

const STAR_COUNT = 54;

/** The same stars every night: a fixed scatter, not a random one. */
function starsMarkup() {
  let seed = 1975;
  const nextFraction = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  let circles = "";
  for (let starIndex = 0; starIndex < STAR_COUNT; starIndex += 1) {
    const x = (nextFraction() * 800).toFixed(1);
    const y = (nextFraction() * nextFraction() * 300).toFixed(1); // denser toward the top
    const radius = (0.6 + nextFraction() * 1.1).toFixed(2);
    const opacity = (0.35 + nextFraction() * 0.6).toFixed(2);
    circles += `<circle cx="${x}" cy="${y}" r="${radius}" opacity="${opacity}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" class="sky-stars" viewBox="0 0 800 400" preserveAspectRatio="xMidYMin slice" focusable="false">${circles}</svg>`;
}

function svgFromMarkup(markup) {
  const parsed = new DOMParser().parseFromString(markup, "image/svg+xml");
  return document.importNode(parsed.documentElement, true);
}

/** The decorative sky and hills. Purely visual, hidden from assistive technology. */
export function createSkyScene() {
  return el(
    "div",
    { class: "sky", "aria-hidden": "true" },
    svgFromMarkup(starsMarkup()),
    el("div", { class: "sky-landbox" }, el("div", { class: "sky-sun" }), svgFromMarkup(LAND_MARKUP), el("div", { class: "sky-fog" })),
  );
}
