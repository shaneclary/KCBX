# KCBX on the air

A listener-made concept for [KCBX 90.1 FM](https://www.kcbx.org/), Central Coast Public Radio in San Luis Obispo.
It asks one question: what if the station's site were a radio first?

**This is not the station's site and is not affiliated with KCBX.** It is a gift, built to be shown to the station.
Every page says so, and every "Donate" button goes to kcbx.org.

## What it does

- **Plays the radio, and keeps playing.** One player sits outside the pages, so moving between sections never
  interrupts it. Lock the phone or switch apps and it carries on, with the song and a pause button on the lock
  screen. Both streams: KCBX and KCBX 2.
- **Shows what is on right now.** The front page headline is the song playing this minute, the show it is part
  of, how far through the show we are, and what comes next. Read live from the station's own log.
- **Schedule.** The full week for both channels, live, with the current show marked.
- **What was that song?** Every song KCBX has logged since June 2013: browse any day, jump back one, five or
  ten years, or search by artist or title.
- **Local shows on demand.** The newest episodes of six KCBX productions, played in the same player, with
  skip-back, skip-forward and a seek bar.
- **Community.** Upcoming events from the station's community calendar, and the ways to take part.
- **Since 1975.** A sourced timeline of the station's history, with two recordings to listen to.
- **The sky.** Colours follow the real sun over the transmitter on Cuesta Peak: fog at first light, blue at
  midday, amber before sunset, stars at night. Add `?at=16:15` to the address to preview another hour.

## Run it

No build step and no dependencies. Any static file server works.

```sh
npm run serve        # python3 -m http.server 8080, then open http://localhost:8080
npm test             # 80 tests, Node 22+
npm run sync         # refresh data/feeds.json from kcbx.org
```

## Where everything comes from

Read from kcbx.org on 3 December 2026.

| What | Source | How |
| --- | --- | --- |
| Live audio | `kcbx-ice.streamguys1.com/kcbx-hi.mp3` and `/hd2.mp3` | The same streams kcbx.org's player uses. Plain `<audio>`. |
| On now, schedule, song log | `cadence.nprstations.org/api/cadence/widget/…` | The station's NPR Cadence system, the one behind kcbx.org's own playlist widget. Public, allows any origin, caches 15 seconds. Called from the listener's browser; nothing is stored. |
| News, episodes | kcbx.org RSS feeds | Not readable from a browser on another address, so `npm run sync` copies headlines, one-line summaries and links into `data/feeds.json`. |
| Events | kcbx.org/community-calendar | No feed exists; the sync reads the page. If the page's markup changes, the sync keeps the old snapshot and exits 1. Past events are hidden by the page itself. |
| History | New Times, KCBX's own stories, Wikipedia | `data/history.json`, a source link on every entry. |

## What was checked, and how

- `npm test`: 80 tests pass. They cover the player's states (tune in, pause, reconnect after a dropped
  stream, give up after three tries, episodes, seeking), schedule and song-log handling, sunrise and sunset
  times, lock-screen text, and the feed and calendar readers.
- In headless Chrome at phone size, against the real station services: tapping **Listen live** starts the real
  stream; the sound keeps running across five sections; switching to KCBX 2, playing an episode, skipping 30
  seconds and returning to live all work; the lock-screen details are set.
- Every page fits at 320, 360 and 390 px wide with nothing overflowing.
- With the station's services blocked, every page says what is wrong and offers a way forward, and recovers
  when they return.

## What is not done

- **Not tested on a real phone.** Background play and lock-screen controls use standard browser features
  and the code sets them, but only an iPhone and an Android phone in hand can confirm them.
- **Sound cannot start by itself on most phones.** Browsers require one tap first. The site asks the browser
  quietly; if the answer is no, it shows what is playing and waits for the tap.
- **The snapshot does not refresh itself.** Someone, or a scheduled job, has to run `npm run sync` and
  publish the result. Until then news and episodes go stale (events hide themselves once past).
- **The history needs the station's review.** Two entries ("Late 1970s", "Early 1980s") have no exact year
  in their sources.
- **No offline mode**, and no listener accounts, comments or requests. Those need a server and moderation.
- **No licence chosen** for the code. Fonts are under the SIL Open Font License (see `fonts/`).

## Putting it online

It is a folder of static files with relative paths, so it runs from any address or sub-folder: GitHub Pages
(Settings, Pages, deploy from the `main` branch root), Vercel or Netlify with no framework and no build
command. Ask KCBX before pointing listeners at it: it plays their stream and reads their schedule service.

## For KCBX: three things on the current site worth a look

Found while reading kcbx.org on 3 December 2026.

1. Support menu, "Central Coast Sessions" links to `/2026-central-coast-sessions`, which returns "not found".
2. On the Podcasts and RSS page, the "Central Coast News" feed link (`/central-coast-news.rss`) returns "not found".
3. The YouTube and LinkedIn links in the footer are malformed: each has a full address pasted inside another
   (`youtube.com/channel/https://www.youtube.com/@kcbxfm`).

## Layout

```
index.html            the shell: top bar, player dock, section keys, sheets
styles/main.css       everything visual; colours keyed to the sky
src/app.js            starts the player, the sky and the pages
src/player.js         the one audio element and its states
src/store.js          polls "what is on now"
src/mediasession.js   lock screen and headphone buttons
src/cadence.js        calls to the station's schedule service
src/schedule.js, songs.js, nowplaying.js, feeds.js, time.js, sun.js, format.js
                      plain functions, all tested
src/sky.js, dock.js, ui.js, dom.js, prefs.js, autostart.js
src/views/            one file per page
scripts/sync-feeds.mjs, scripts/lib/parse.mjs
data/feeds.json       snapshot (generated)   data/history.json  timeline (hand-written)
tests/                node --test
```
