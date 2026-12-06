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
  nprNews: "https://www.kcbx.org/npr-top-news",
  highlights: "https://www.kcbx.org/weekly-program-highlights",
  newsTalkPrograms: "https://www.kcbx.org/programs-newsandtalk",
  musicPrograms: "https://www.kcbx.org/programs-music",
  podcasts: "https://www.kcbx.org/programs-podcasts",
  podcastsAndRss: "https://www.kcbx.org/podcasts-and-rss-links",
  stationSearch: "https://www.kcbx.org/search",
};

/** A KCBX-made show's podcast feed, for any podcast app. */
export function podcastFeedUrl(slug) {
  return `https://www.kcbx.org/podcast/${encodeURIComponent(slug)}/rss.xml`;
}

/**
 * Every way to give that kcbx.org offers, read from its Support menu and the
 * pages it links to on 5 Dec 2026. Each one is done on the station's own pages.
 */
export const WAYS_TO_GIVE = [
  {
    title: "Become a member",
    text: "Give once, or every month as a sustaining member. Members' gifts pay for most of what you hear.",
    link: "https://www.kcbx.org/pledge-your-support",
    linkLabel: "Donate at kcbx.org",
  },
  {
    title: "Change your monthly gift",
    text: "Already a sustaining member? Update your card or the amount you give.",
    link: "https://afg.secureallegiance.com/kcbx/WebModule/Donate.aspx?P=SUSTUPDATE&PAGETYPE=PLG&CHECK=VDBfMHiGnW44k2hH3sJuGL1YhDw50SikSh2nq0qouhg%3D",
    linkLabel: "Update your sustaining gift",
  },
  {
    title: "Donate a vehicle",
    text: "Cars, trucks, boats, RVs and motorcycles, running or not. It's towed for free, the gift is tax-deductible, and it makes you a member.",
    link: "https://www.kcbx.org/vehicle-donations",
    linkLabel: "Vehicle donations",
  },
  {
    title: "Leave a legacy",
    text: "Gifts in a will or estate plan, and the other ways to give that outlast a pledge drive.",
    link: "https://kcbxlegacy.org/",
    linkLabel: "kcbxlegacy.org",
  },
  {
    title: "The endowment fund",
    text: "A fund that keeps the station on the air as government support for public radio rises and falls.",
    link: "https://www.kcbx.org/endowment-fund",
    linkLabel: "About the endowment",
  },
  {
    title: "Sponsor the programs",
    text: "Local businesses and foundations underwrite the programs on the air. See who does, and how your business can.",
    link: "https://www.kcbx.org/business-sponsors-and-foundation-support",
    linkLabel: "Sponsors and underwriting",
  },
  {
    title: "Tell others why you listen",
    text: "Record a testimonial by phone or in the studio. The station uses them on the air, in print and online.",
    link: "https://www.kcbx.org/inspire-others-with-a-testimonial",
    linkLabel: "Leave a testimonial",
  },
];

/** The station's own record of itself: who runs it, the files the FCC requires, jobs. From kcbx.org on 5 Dec 2026. */
export const STATION_RECORDS = [
  { title: "People at KCBX", text: "Staff, hosts and producers.", link: "https://www.kcbx.org/people-at-kcbx" },
  { title: "Contact the station", text: "Phone, email and the studio's address.", link: "https://www.kcbx.org/how-to-communicate-with-us" },
  { title: "Governance", text: "The mission, the board of directors, the community advisory council, and when they meet in public.", link: "https://www.kcbx.org/governance" },
  { title: "Public files", text: "The FCC public inspection files for KCBX and KNBX.", link: "https://www.kcbx.org/governance" },
  { title: "EEO report", text: "The station's equal employment opportunity program.", link: "https://www.kcbx.org/governance#eeo-program" },
  { title: "Financial statements", text: "Yearly financial statements and the Form 990.", link: "https://www.kcbx.org/governance" },
  { title: "Jobs and internships", text: "Open positions at the station, and internships for students.", link: "https://www.kcbx.org/employment-opportunities" },
  { title: "Privacy policy", text: "How kcbx.org handles what it collects.", link: "https://www.kcbx.org/privacy-policy" },
];

export const CHARITY = {
  rating: "Four stars from Charity Navigator",
  link: "https://www.charitynavigator.org/ein/237292203",
  taxId: "23-7292203",
};

/** The station's accounts. kcbx.org's own YouTube and LinkedIn links are malformed; these are the intended addresses. */
export const SOCIAL = [
  { name: "Instagram", link: "https://www.instagram.com/kcbxfm/" },
  { name: "Facebook", link: "https://www.facebook.com/KCBXFM" },
  { name: "YouTube", link: "https://www.youtube.com/@kcbxfm" },
  { name: "LinkedIn", link: "https://www.linkedin.com/company/kcbxfm/" },
];

/** Where the national programs come from. */
export const PARTNERS = [
  { name: "NPR", link: "https://www.npr.org/" },
  { name: "PRX", link: "https://prx.org/" },
  { name: "American Public Media", link: "https://www.americanpublicmedia.org/" },
];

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
