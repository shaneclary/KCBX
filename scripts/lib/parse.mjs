// Readers for the two things kcbx.org publishes without an API: RSS feeds and
// the community calendar page. No dependencies; tolerant of gaps; never guesses.
import { safeHttpUrl } from "../../src/format.js";

const NAMED_ENTITIES = { lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const SUMMARY_LIMIT = 300;

function decodeEntities(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number(decimal)))
    .replace(/&(lt|gt|quot|apos|nbsp);/g, (_, name) => NAMED_ENTITIES[name])
    .replace(/&amp;/g, "&"); // last, so "&amp;lt;" stays a literal "&lt;"
}

/** Text only: unwraps CDATA, removes tags, decodes entities, squeezes whitespace. */
export function plainText(markup) {
  if (typeof markup !== "string") return "";
  const withoutCdata = markup.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  const withoutTags = withoutCdata.replace(/<[^>]*>/g, " ");
  return decodeEntities(withoutTags).replace(/\s+/g, " ").trim();
}

function capLength(text, limit) {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 0 ? lastSpace : limit)}…`;
}

/** "host@example.org (Kris Kington-Barker)" becomes "Kris Kington-Barker". An address alone becomes "". */
export function personName(rawAuthor) {
  const author = plainText(rawAuthor);
  const nameInParentheses = author.match(/\(([^)]+)\)\s*$/);
  if (nameInParentheses) return nameInParentheses[1].trim();
  return author.includes("@") ? "" : author;
}

/** Seconds from "3535", "58:55" or "1:02:03". Zero when unreadable. */
export function parseDurationSeconds(rawDuration) {
  const duration = plainText(rawDuration);
  if (/^\d+$/.test(duration)) return Number(duration);
  if (!/^\d+(:\d{1,2}){1,2}$/.test(duration)) return 0;
  return duration.split(":").reduce((totalSeconds, part) => totalSeconds * 60 + Number(part), 0);
}

function innerOfTag(xml, tagName) {
  const match = xml.match(new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)</${tagName}>`));
  return match ? match[1] : "";
}

function toIsoDate(rawDate) {
  const instantMs = Date.parse(plainText(rawDate));
  return Number.isNaN(instantMs) ? null : new Date(instantMs).toISOString();
}

/** Title and description of the feed itself. */
export function parseRssChannel(xml) {
  const beforeFirstItem = xml.split(/<item\b/)[0];
  return {
    title: plainText(innerOfTag(beforeFirstItem, "title")),
    link: safeHttpUrl(plainText(innerOfTag(beforeFirstItem, "link"))),
    about: plainText(innerOfTag(beforeFirstItem, "description")),
  };
}

/** Every <item> in an RSS feed as plain strings. Shaping is left to toEpisode / toStory. */
export function parseRssItems(xml) {
  const items = [];
  for (const [, itemXml] of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/g)) {
    const enclosure = itemXml.match(/<enclosure\b[^>]*\burl="([^"]*)"/);
    items.push({
      title: plainText(innerOfTag(itemXml, "title")),
      link: plainText(innerOfTag(itemXml, "link")),
      description: plainText(innerOfTag(itemXml, "description")),
      pubDate: plainText(innerOfTag(itemXml, "pubDate")),
      enclosureUrl: enclosure ? decodeEntities(enclosure[1]) : "",
      author: innerOfTag(itemXml, "itunes:author") || innerOfTag(itemXml, "author") || innerOfTag(itemXml, "dc:creator"),
      duration: innerOfTag(itemXml, "itunes:duration"),
    });
  }
  return items;
}

/** A playable episode, or null when the item has no secure audio, link, title or date. */
export function toEpisode(item) {
  const link = safeHttpUrl(item.link);
  const audioUrl = safeHttpUrl(item.enclosureUrl);
  const publishedAt = toIsoDate(item.pubDate);
  if (!item.title || !link || !audioUrl?.startsWith("https://") || !publishedAt) return null;
  return {
    title: item.title,
    link,
    publishedAt,
    durationSeconds: parseDurationSeconds(item.duration),
    audioUrl,
    summary: capLength(item.description ?? "", SUMMARY_LIMIT),
    host: personName(item.author),
  };
}

/** A news story, or null when the item has no usable link, title or date. */
export function toStory(item) {
  const link = safeHttpUrl(item.link);
  const publishedAt = toIsoDate(item.pubDate);
  if (!item.title || !link || !publishedAt) return null;
  return {
    title: item.title,
    link,
    publishedAt,
    summary: capLength(item.description ?? "", SUMMARY_LIMIT),
    reporter: personName(item.author),
  };
}

const MONTH_NUMBERS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const LISTING_MAY_LAG_BY_DAYS = 60;

/**
 * The calendar prints "Dec 03" with no year. This works out the full date,
 * given the day the listing was read: a date well behind that day belongs to next year.
 * Returns "" when the label is not a month and a day.
 */
export function eventDateKey(dateLabel, readOnDateKey) {
  const match = dateLabel.match(/^([A-Z][a-z]{2})\s+(\d{1,2})$/);
  const month = match ? MONTH_NUMBERS[match[1]] : undefined;
  if (!month) return "";
  const day = Number(match[2]);
  const [readYear, readMonth, readDay] = readOnDateKey.split("-").map(Number);
  const readOnMs = Date.UTC(readYear, readMonth - 1, readDay);
  const sameYearMs = Date.UTC(readYear, month - 1, day);
  const daysBehind = (readOnMs - sameYearMs) / 86_400_000;
  const eventMs = daysBehind > LISTING_MAY_LAG_BY_DAYS ? Date.UTC(readYear + 1, month - 1, day) : sameYearMs;
  return new Date(eventMs).toISOString().slice(0, 10);
}

function textOfClass(blockHtml, className) {
  const match = blockHtml.match(new RegExp(`class="${className}[^"]*"[^>]*>([\\s\\S]*?)</div>`));
  return match ? plainText(match[1]) : "";
}

/**
 * Events from one page of kcbx.org/community-calendar. The page has no feed,
 * so this reads its markup; if that markup changes, this returns [] and the
 * sync keeps the previous snapshot instead of publishing nonsense.
 * `readOnDateKey` is the day the page was fetched, used to give each event a year.
 */
export function parseCalendarEvents(html, readOnDateKey = new Date().toISOString().slice(0, 10)) {
  const events = [];
  const eventBlocks = html.split(/<ps-promo\s+class="PromoEvent"/).slice(1);

  for (const blockHtml of eventBlocks) {
    const titleLink = blockHtml.match(/<h3 class="PromoEvent-title">\s*<a[^>]*\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    const link = safeHttpUrl(titleLink ? decodeEntities(titleLink[1]) : "");
    const title = titleLink ? plainText(titleLink[2]) : "";
    if (!title || !link) continue;

    const dateLabel = blockHtml.match(/<p class="PromoEvent-date-date">([\s\S]*?)<span/);
    const weekday = blockHtml.match(/<span class="PromoEvent-date-day">([\s\S]*?)<\/span>/);
    const categories = [...blockHtml.matchAll(/<li class="PromoEvent-categories-item">\s*<a[^>]*>([\s\S]*?)<\/a>/g)].map(([, label]) => plainText(label));

    const dateText = dateLabel ? plainText(dateLabel[1]) : "";
    events.push({
      title,
      link,
      dateKey: eventDateKey(dateText, readOnDateKey),
      dateLabel: dateText,
      weekday: weekday ? plainText(weekday[1]) : "",
      venue: textOfClass(blockHtml, "PromoEvent-venue"),
      price: textOfClass(blockHtml, "PromoEvent-price"),
      when: textOfClass(blockHtml, "PromoEvent-time"),
      categories,
      summary: capLength(textOfClass(blockHtml, "PromoEvent-description"), SUMMARY_LIMIT),
    });
  }
  return events;
}

const HIGHLIGHT_TEXT_LIMIT = 420;
const WEEKDAY_HEADING = /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/;

/**
 * The station's Weekly Program Highlights page: a run of paragraphs, a day name
 * on its own ("Friday 12/4"), then one paragraph per show ("NOON – 1:00 PM<br>
 * <b>Fresh Air… </b>This week…"). Returns the days that have at least one show.
 * If the page's markup changes, this returns [] and the previous copy is kept.
 */
export function parseProgramHighlights(html) {
  const body = html.match(/class="OneOffPage-mainContent"[\s\S]*?<div class="RichTextModule-items[^"]*">([\s\S]*?)<\/div>/);
  if (!body) return [];
  const days = [];
  for (const [, paragraphHtml] of body[1].matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)) {
    const wholeText = plainText(paragraphHtml);
    if (!wholeText) continue;
    const [timeHtml, ...restHtml] = paragraphHtml.split(/<br\s*\/?>/i);
    if (restHtml.length === 0) {
      if (WEEKDAY_HEADING.test(wholeText)) days.push({ day: wholeText, items: [] });
      continue;
    }
    const current = days.at(-1);
    if (!current) continue;
    const afterTime = restHtml.join(" ");
    const boldShow = afterTime.match(/<b>([\s\S]*?)<\/b>/);
    const show = plainText(boldShow ? boldShow[1] : "").replace(/(…|\.\.\.)\s*$/, "").trim();
    // Italics mark titles mid-sentence; dropping them as spaces would leave "Show! , the".
    const inlineTags = /<\/?(?:i|em|strong|span|a)\b[^>]*>/g;
    const text = plainText((boldShow ? afterTime.replace(boldShow[0], " ") : afterTime).replace(inlineTags, ""));
    if (!show) continue;
    current.items.push({ time: plainText(timeHtml), show, text: capLength(text, HIGHLIGHT_TEXT_LIMIT) });
  }
  return days.filter((day) => day.items.length > 0);
}
