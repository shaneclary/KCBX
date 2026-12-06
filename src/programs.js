// Every program on the air, worked out from a week of the station's schedule:
// what it is called, where its page is, and when it airs on which channel.
import { formatClockRange, formatClock } from "./time.js";

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];

/** 0 for Sunday through 6 for Saturday, for a "2026-12-05" date key. */
export function weekdayOf(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** "Every day", "Weekdays", "Weekends", "Mon – Thu", or "Mon, Wed, Fri". */
export function describeWeekdays(weekdays) {
  const days = MONDAY_FIRST.filter((weekday) => weekdays.includes(weekday));
  if (days.length === 7) return "Every day";
  if (days.length === 5 && days.every((weekday) => weekday >= 1 && weekday <= 5)) return "Weekdays";
  if (days.length === 2 && days.includes(0) && days.includes(6)) return "Weekends";
  const positions = days.map((weekday) => MONDAY_FIRST.indexOf(weekday));
  const isOneRun = positions.every((position, index) => index === 0 || position === positions[index - 1] + 1);
  if (days.length >= 3 && isOneRun) return `${WEEKDAY_NAMES[days[0]]} – ${WEEKDAY_NAMES[days.at(-1)]}`;
  return days.map((weekday) => WEEKDAY_NAMES[weekday]).join(", ");
}

/**
 * @param {Array<{channelKey: string, channelName: string, airings: Array<object>}>} channels
 *   airings as made by normalizeEpisodes in schedule.js
 * @returns {Array<{key: string, name: string, link: string|null, description: string, channelNames: string[],
 *   times: Array<{days: string, clock: string, channelName: string, sortKey: number}>}>} sorted by name
 */
export function programDirectory(channels) {
  const programs = new Map();

  for (const { channelKey, channelName, airings } of channels) {
    for (const airing of airings) {
      const key = (airing.name || "").trim().toLowerCase();
      if (!key) continue;
      if (!programs.has(key)) programs.set(key, { key, name: airing.name.trim(), link: null, description: "", channelNames: [], slots: new Map() });
      const program = programs.get(key);
      program.link ??= airing.link ?? null;
      if (!program.description && airing.description) program.description = airing.description;
      if (!program.channelNames.includes(channelName)) program.channelNames.push(channelName);

      const clock = formatClockRange(airing.startMs, airing.endMs);
      const slotKey = `${channelKey}|${clock}`;
      if (!program.slots.has(slotKey)) program.slots.set(slotKey, { channelName, clock, weekdays: new Set(), firstStartMs: airing.startMs });
      program.slots.get(slotKey).weekdays.add(weekdayOf(airing.dayKey));
    }
  }

  return [...programs.values()]
    .map(({ slots, ...program }) => ({
      ...program,
      times: [...slots.values()]
        .map((slot) => ({
          days: describeWeekdays([...slot.weekdays]),
          clock: slot.clock,
          channelName: slot.channelName,
          // Monday-first, then by time of day, so "Weekdays 6 AM" reads before "Sat 9 AM".
          sortKey: Math.min(...[...slot.weekdays].map((weekday) => MONDAY_FIRST.indexOf(weekday))) * 1440 + minutesIntoDay(slot.firstStartMs),
        }))
        .sort((first, second) => first.sortKey - second.sortKey),
    }))
    .sort((first, second) => first.name.localeCompare(second.name, "en", { sensitivity: "base" }));
}

function minutesIntoDay(instantMs) {
  const clock = formatClock(instantMs); // "6:30 AM"
  const match = clock.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/);
  if (!match) return 0;
  const hour = (Number(match[1]) % 12) + (match[3] === "PM" ? 12 : 0);
  return hour * 60 + Number(match[2] ?? 0);
}

/** Programs whose name or description contains every word typed, names first. */
export function filterPrograms(programs, text) {
  const words = foldForSearch(text).split(" ").filter(Boolean);
  if (words.length === 0) return programs;
  const scored = [];
  for (const program of programs) {
    const name = foldForSearch(program.name);
    const all = `${name} ${foldForSearch(program.description)}`;
    if (!words.every((word) => all.includes(word))) continue;
    scored.push({ program, inName: words.every((word) => name.includes(word)) });
  }
  return [...scored.filter((entry) => entry.inName), ...scored.filter((entry) => !entry.inName)].map((entry) => entry.program);
}

/** Lower case, no accents, punctuation as spaces: "Café Society!" becomes "cafe society". */
export function foldForSearch(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
