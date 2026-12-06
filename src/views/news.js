// The news: every local headline the station's newsroom feed carries, and the
// national headlines from the station's NPR feed. Each story is read at kcbx.org.
import { el, outboundLink, replaceChildren } from "../dom.js";
import { LINKS, STATION } from "../config.js";
import { stationDateKey, formatDayLabel } from "../time.js";
import { pageHeader, sectionHead, storyRow, loadingNote, problemNote, siteFooter } from "../ui.js";

export function renderNews(container, { loadFeeds }) {
  let isGone = false;
  const local = el("section", { class: "block is-first" }, sectionHead("Central Coast", outboundLink(LINKS.news, "All local news")), loadingNote("Getting the news…"));
  const national = el("section", { class: "block" });
  const freshness = el("p", { class: "note note-quiet" });

  container.append(
    pageHeader({ title: "News", lead: "From the KCBX newsroom in San Luis Obispo, and the top stories from NPR." }),
    el(
      "div",
      { class: "page" },
      local,
      national,
      el(
        "section",
        { class: "block" },
        sectionHead("Tell the newsroom"),
        el("p", { class: "prose" }, "A story the Central Coast should hear about, or a correction: ", el("a", { href: `mailto:${STATION.newsroomEmail}` }, STATION.newsroomEmail), "."),
      ),
      freshness,
    ),
    siteFooter(),
  );

  loadFeeds().then((feeds) => {
    if (isGone) return;
    if (!feeds) {
      replaceChildren(local, sectionHead("Central Coast"), problemNote("The news didn't load.", { fallbackLink: outboundLink(LINKS.news, "Read the news at kcbx.org") }));
      return;
    }
    const todayKey = stationDateKey(Date.now());
    replaceChildren(
      local,
      sectionHead("Central Coast", outboundLink(LINKS.news, "All local news")),
      feeds.news.length > 0
        ? el("ul", { class: "plain-list story-list" }, feeds.news.map((story) => storyRow(story, todayKey)))
        : problemNote("No local stories to show right now.", { fallbackLink: outboundLink(LINKS.news, "Read the news at kcbx.org") }),
    );
    const nprStories = feeds.npr ?? [];
    national.hidden = nprStories.length === 0;
    replaceChildren(
      national,
      sectionHead("From NPR", outboundLink(LINKS.nprNews, "All NPR stories")),
      el("ul", { class: "plain-list story-list" }, nprStories.map((story) => storyRow(story, todayKey))),
    );
    freshness.textContent = `Headlines last refreshed ${formatDayLabel(stationDateKey(Date.parse(feeds.syncedAt)), todayKey).toLowerCase()}. Each story, and its audio, opens at kcbx.org.`;
  });

  return () => {
    isGone = true;
  };
}
