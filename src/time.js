// Everything on this site keeps the station's clock, wherever the listener is.
const STATION_TIME_ZONE = "America/Los_Angeles";

const MS_PER_DAY = 86_400_000;

/**
 * A formatter takes a few milliseconds to build, which a phone notices when
 * every one is built as the page starts. Each is built on first use and kept.
 */
function builtOnFirstUse(buildFormat) {
  let format = null;
  return () => (format ??= buildFormat());
}

const dateKeyFormat = builtOnFirstUse(() => new Intl.DateTimeFormat("en-CA", { timeZone: STATION_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }));
const clockFormat = builtOnFirstUse(() => new Intl.DateTimeFormat("en-US", { timeZone: STATION_TIME_ZONE, hour: "numeric", minute: "2-digit", hour12: true }));
// Date keys are formatted in UTC because a key names a calendar day, not an instant.
const shortDayFormat = builtOnFirstUse(() => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }));
const otherYearDayFormat = builtOnFirstUse(() => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }));
const longDayFormat = builtOnFirstUse(() => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" }));
const weekdayNameFormat = builtOnFirstUse(() => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short" }));

/** "2026-12-03" for the calendar day at the station at this instant. */
export function stationDateKey(instant) {
  return dateKeyFormat().format(new Date(instant));
}

function dateKeyToUtcMs(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

function utcMsToDateKey(utcMs) {
  return new Date(utcMs).toISOString().slice(0, 10);
}

export function shiftDateKey(dateKey, dayCount) {
  return utcMsToDateKey(dateKeyToUtcMs(dateKey) + dayCount * MS_PER_DAY);
}

/** The Sunday-to-Saturday week containing this day, the way the station prints its grid. */
export function weekRangeFor(dateKey) {
  const daysSinceSunday = new Date(dateKeyToUtcMs(dateKey)).getUTCDay();
  const startKey = shiftDateKey(dateKey, -daysSinceSunday);
  return { startKey, endKey: shiftDateKey(startKey, 6) };
}

export function dateKeyYearsAgo(dateKey, yearCount) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const targetYear = year - yearCount;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
  return utcMsToDateKey(Date.UTC(targetYear, month - 1, Math.min(day, lastDayOfTargetMonth)));
}

const wallClockFormat = builtOnFirstUse(
  () =>
    new Intl.DateTimeFormat("en-US", {
      timeZone: STATION_TIME_ZONE,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
);

/** The instant at which the station's clock reads this date and time. */
export function instantAtStationTime(dateKey, hour, minute) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const asIfUtcMs = Date.UTC(year, month - 1, day, hour, minute);
  // Ask what the station clock shows at that instant; the difference is the zone offset.
  const shown = Object.fromEntries(wallClockFormat().formatToParts(new Date(asIfUtcMs)).map((part) => [part.type, Number(part.value)]));
  const shownAsUtcMs = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute, shown.second);
  return asIfUtcMs - (shownAsUtcMs - asIfUtcMs);
}

/** "2026-12-03T20:03:39": the station's wall-clock reading at an instant, with no zone suffix. */
export function stationLocalIso(instant) {
  const shown = Object.fromEntries(wallClockFormat().formatToParts(new Date(instant)).map((part) => [part.type, part.value]));
  return `${shown.year}-${shown.month}-${shown.day}T${shown.hour}:${shown.minute}:${shown.second}`;
}

function clockParts(instant) {
  const parts = Object.fromEntries(clockFormat().formatToParts(new Date(instant)).map((part) => [part.type, part.value]));
  return { hour: parts.hour, minute: parts.minute, meridiem: parts.dayPeriod };
}

function clockWithoutMeridiem({ hour, minute }) {
  return minute === "00" ? hour : `${hour}:${minute}`;
}

/** "8 PM" or "6:30 PM", in station time. */
export function formatClock(instant) {
  const parts = clockParts(instant);
  return `${clockWithoutMeridiem(parts)} ${parts.meridiem}`;
}

/** "8:03 PM": always with minutes, for things logged to the minute. */
export function formatClockExact(instant) {
  const { hour, minute, meridiem } = clockParts(instant);
  return `${hour}:${minute} ${meridiem}`;
}

/** "8 – 10 PM" or "11:30 AM – 1 PM". */
export function formatClockRange(startInstant, endInstant) {
  const start = clockParts(startInstant);
  const end = clockParts(endInstant);
  const startText = start.meridiem === end.meridiem ? clockWithoutMeridiem(start) : `${clockWithoutMeridiem(start)} ${start.meridiem}`;
  return `${startText} – ${clockWithoutMeridiem(end)} ${end.meridiem}`;
}

export function formatDayLabel(dateKey, todayKey) {
  if (dateKey === todayKey) return "Today";
  if (dateKey === shiftDateKey(todayKey, 1)) return "Tomorrow";
  if (dateKey === shiftDateKey(todayKey, -1)) return "Yesterday";
  const isThisYear = dateKey.slice(0, 4) === todayKey.slice(0, 4);
  return (isThisYear ? shortDayFormat : otherYearDayFormat)().format(dateKeyToUtcMs(dateKey));
}

export function formatLongDate(dateKey) {
  return longDayFormat().format(dateKeyToUtcMs(dateKey));
}

/** "Thu" for a date key. */
export function formatWeekdayName(dateKey) {
  return weekdayNameFormat().format(dateKeyToUtcMs(dateKey));
}

/** Day of the month for a date key, as a number. */
export function dayOfMonth(dateKey) {
  return Number(dateKey.slice(8, 10));
}

/** "23 min", "1 hr 30 min". Empty when the length is unknown. */
export function formatDuration(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return "";
  if (totalSeconds < 45) return `${Math.round(totalSeconds)} sec`;
  const totalMinutes = Math.round(totalSeconds / 60);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours} hr` : `${hours} hr ${minutes} min`;
}

/** "3:07" or "1:02:03" for a playback position. */
export function formatTimecode(totalSeconds) {
  const wholeSeconds = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;
  const hours = Math.floor(wholeSeconds / 3600);
  const minutes = Math.floor((wholeSeconds % 3600) / 60);
  const seconds = String(wholeSeconds % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}
