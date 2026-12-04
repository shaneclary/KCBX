// The week's schedule, read live from the station's own scheduling system.
import { el, outboundLink, replaceChildren } from "../dom.js";
import { CHANNELS, LINKS } from "../config.js";
import { fetchSchedule } from "../cadence.js";
import { normalizeEpisodes, groupByStationDay, findOnAir } from "../schedule.js";
import { stationDateKey, weekRangeFor, shiftDateKey, formatWeekdayName, dayOfMonth, formatLongDate } from "../time.js";
import { pageHeader, airingRow, loadingNote, problemNote, siteFooter } from "../ui.js";

const ON_AIR_CHECK_EVERY_MS = 30_000;

export function renderSchedule(container, { player }) {
  const todayKey = stationDateKey(Date.now());
  const week = weekRangeFor(todayKey);
  const weekDayKeys = Array.from({ length: 7 }, (_, dayOffset) => shiftDateKey(week.startKey, dayOffset));

  let channelKey = player.state.channelKey;
  let shownDayKey = todayKey;
  let weekByDay = null; // Map of dayKey -> airings, once loaded
  let allAirings = [];
  let isGone = false;

  const channelButtons = Object.values(CHANNELS).map((channel) =>
    el("button", { class: "band-option", type: "button", "data-channel": channel.key, onclick: () => chooseChannel(channel.key) }, channel.shortName),
  );
  // Each button is named by what it shows ("Thu 4"), so asking for it by voice
  // works; choosing one moves to the heading below, which gives the date in full.
  const dayButtons = weekDayKeys.map((dayKey) =>
    el(
      "button",
      { class: "day-tab", type: "button", "data-day": dayKey, onclick: () => chooseDay(dayKey) },
      el("span", { class: "day-tab-name" }, dayKey === todayKey ? "Today" : formatWeekdayName(dayKey)),
      " ",
      el("span", { class: "day-tab-date" }, String(dayOfMonth(dayKey))),
    ),
  );
  const dayHeading = el("h2", { class: "day-heading", tabindex: "-1" });
  const channelAbout = el("p", { class: "channel-about" });
  const listing = el("div", { class: "schedule-listing" });

  container.append(
    pageHeader({ title: "Schedule", lead: "This week on KCBX, straight from the station's own program log." }),
    el(
      "div",
      { class: "page" },
      el("div", { class: "schedule-controls" }, el("div", { class: "band-switch", role: "group", "aria-label": "Channel" }, channelButtons), channelAbout),
      el("div", { class: "day-tabs", role: "group", "aria-label": "Day of the week" }, dayButtons),
      dayHeading,
      listing,
      el("p", { class: "aside-link" }, outboundLink(LINKS.fullSchedule, "Printable program grids at kcbx.org")),
    ),
    siteFooter(),
  );

  function chooseChannel(nextChannelKey) {
    if (nextChannelKey === channelKey) return;
    channelKey = nextChannelKey;
    loadWeek();
  }

  function chooseDay(dayKey) {
    shownDayKey = dayKey;
    drawDay();
    dayHeading.focus({ preventScroll: true });
  }

  function drawControls() {
    for (const button of channelButtons) button.setAttribute("aria-pressed", String(button.dataset.channel === channelKey));
    for (const button of dayButtons) button.setAttribute("aria-pressed", String(button.dataset.day === shownDayKey));
    channelAbout.textContent = CHANNELS[channelKey].about;
  }

  function drawDay() {
    drawControls();
    dayHeading.textContent = formatLongDate(shownDayKey);
    if (!weekByDay) return;

    const airings = weekByDay.get(shownDayKey) ?? [];
    if (airings.length === 0) {
      replaceChildren(listing, problemNote("Nothing is listed for this day yet.", { fallbackLink: outboundLink(LINKS.fullSchedule, "See the printed grid") }));
      return;
    }
    const nowMs = Date.now();
    const onAir = findOnAir(allAirings, nowMs);
    replaceChildren(
      listing,
      el(
        "ol",
        { class: "plain-list airing-list is-full" },
        airings.map((airing) =>
          airingRow(airing, {
            isOnAir: onAir?.id === airing.id,
            nowMs,
            onListen: () => player.playLive(channelKey),
          }),
        ),
      ),
    );
  }

  async function loadWeek() {
    weekByDay = null;
    drawControls();
    replaceChildren(listing, loadingNote("Getting the schedule…"));
    const requestedChannelKey = channelKey;
    try {
      const schedulePayload = await fetchSchedule(CHANNELS[requestedChannelKey].channelId, week.startKey, week.endKey);
      if (isGone || requestedChannelKey !== channelKey) return;
      allAirings = normalizeEpisodes(schedulePayload);
      weekByDay = groupByStationDay(allAirings);
      drawDay();
    } catch {
      if (isGone || requestedChannelKey !== channelKey) return;
      replaceChildren(
        listing,
        problemNote("The schedule can't be reached right now.", { retry: loadWeek, fallbackLink: outboundLink(LINKS.fullSchedule, "See the printed grid at kcbx.org") }),
      );
    }
  }

  // Move the "On now" marker when one show hands over to the next.
  let lastOnAirId = null;
  const onAirTimer = setInterval(() => {
    if (!weekByDay) return;
    const onAirId = findOnAir(allAirings, Date.now())?.id ?? null;
    const focusIsInListing = listing.contains(document.activeElement);
    if (onAirId !== lastOnAirId && !focusIsInListing) {
      lastOnAirId = onAirId;
      drawDay();
    }
  }, ON_AIR_CHECK_EVERY_MS);

  drawDay();
  loadWeek();

  return () => {
    isGone = true;
    clearInterval(onAirTimer);
  };
}
