// The facts about the station that the site is built on. Every value here was
// read from kcbx.org on 3 Dec 2026; see README.md for where each one comes from.

export const STATION = {
  name: "KCBX",
  fullName: "Central Coast Public Radio",
  onAirSince: "1975-07-27",
  officialSite: "https://www.kcbx.org/",
  donateUrl: "https://www.kcbx.org/pledge-your-support",
  address: "4100 Vachell Lane, San Luis Obispo, CA 93401",
  phone: "(805) 549-8855",
  generalEmail: "interact@kcbx.org",
  newsroomEmail: "news@kcbx.org",
};

/** The two streams kcbx.org offers. `channelId` is the station's id in NPR's Cadence scheduling system. */
export const CHANNELS = {
  main: {
    key: "main",
    name: "KCBX 90.1 FM",
    shortName: "KCBX",
    about: "News, and music picked by people who live here",
    streamUrl: "https://kcbx-ice.streamguys1.com/kcbx-hi.mp3",
    channelId: "27ee16d6-183b-4e78-bac2-c896bec6fd64",
  },
  second: {
    key: "second",
    name: "KCBX 2",
    shortName: "KCBX 2",
    about: "More news, talk and classical, on HD2 and online",
    streamUrl: "https://kcbx-ice.streamguys1.com/hd2.mp3",
    channelId: "01b9ad0a-5bee-4389-b1f2-cb2d34781dc9",
  },
};

export const CADENCE_API = "https://cadence.nprstations.org/api/cadence/widget";

/** The station's playlist log starts here; nothing earlier exists in Cadence. */
export const PLAYLIST_LOG_BEGINS = "2013-06-01";

/** Where to tune in, north to south along the coast. From the kcbx.org masthead. */
export const DIAL = [
  { frequency: "91.7", place: "Paso Robles", note: "KNBX, San Ardo. Reaches up the Salinas Valley." },
  { frequency: "91.1", place: "Cayucos", note: "" },
  { frequency: "90.1", place: "San Luis Obispo", note: "The main signal, from Cuesta Peak since 1975.", isHome: true },
  { frequency: "90.9", place: "Avila", note: "" },
  { frequency: "95.1", place: "Lompoc", note: "Paid for by Lompoc listeners." },
];

export const LINKS = {
  fullSchedule: "https://www.kcbx.org/kcbx-radio-schedules",
  allPrograms: "https://www.kcbx.org/programs-showsa-z",
  onDemand: "https://www.kcbx.org/programs-ondemand",
  news: "https://www.kcbx.org/kcbx-news",
  calendar: "https://www.kcbx.org/community-calendar",
  submitEvent: "https://www.kcbx.org/community-calendar-submission-guidelines",
  volunteer: "https://www.kcbx.org/volunteer",
  people: "https://www.kcbx.org/people-at-kcbx",
  contact: "https://www.kcbx.org/how-to-communicate-with-us",
  newsletter: "https://lp.constantcontactpages.com/sl/CWBSEGX/KCBXProgramUpdate",
  liveOak: "https://www.liveoakfest.org/",
  iosApp: "https://apps.apple.com/us/app/kcbx-public-radio/id6760686264",
  androidApp: "https://play.google.com/store/apps/details?id=com.publicmediaapps.kcbx",
  waysToListen: "https://www.kcbx.org/streaming-kcbx",
};

/**
 * Shows whose own page on kcbx.org invites listeners to call or write in while
 * the show is on the air, with the contact that page gives. Read on 4 Dec 2026.
 * Keyed by the last part of the show page's address. A show not listed here
 * goes to the station's general contact above. This is the station's list to
 * keep: all three air live, once, and a repeat would need leaving out.
 */
export const REQUEST_LINES = {
  "morning-cup": {
    invites: "requests and comments",
    email: "neal@kcbx.org",
    phone: "(805) 549-8855",
    source: "https://www.kcbx.org/show/morning-cup",
  },
  "night-train": {
    invites: "requests",
    email: "neal@kcbx.org",
    phone: "(800) 549-8855",
    source: "https://www.kcbx.org/show/night-train",
  },
  "central-coast-voices": {
    invites: "calls and emails",
    email: "voices@kcbx.org",
    phone: "(805) 781-3875",
    source: "https://www.kcbx.org/podcast/central-coast-voices",
  },
};

/** How often to ask what is on the air. Cadence caches its answer for 15 seconds. */
export const NOW_PLAYING_REFRESH_MS = 20_000;
