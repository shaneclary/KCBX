# KCBX on the air

A listener-made concept for [KCBX 90.1 FM](https://www.kcbx.org/), Central Coast Public Radio in San Luis Obispo.
It asks one question: what if the station's site were a radio first?

**This is not the station's site and is not affiliated with KCBX.** It is a gift, built to be shown to the station.
Every page says so, every "Donate" button goes to kcbx.org, and search engines are told not to list it, so it
never turns up beside the real site.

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
npm test             # 97 tests in under a second, Node 22+
npm run sync         # refresh data/feeds.json from kcbx.org
```

Served this way the browser console shows one 404, for `api/feeds`: a files-only server cannot run that
endpoint, and the page falls back to `data/feeds.json` as designed.

Going by the features it relies on (`<dialog>`, `Array.prototype.at`, top-level `await`), it needs Safari or
iOS 15.4, Firefox 98, or Chrome or Edge 92, all from spring 2022 or earlier. It has only been run in current
Chrome, WebKit and Firefox.

## Where everything comes from

Read from kcbx.org on 3 December 2026.

| What | Source | How |
| --- | --- | --- |
| Live audio | `kcbx-ice.streamguys1.com/kcbx-hi.mp3` and `/hd2.mp3` | The same streams kcbx.org's player uses. Plain `<audio>`. |
| On now, schedule, song log | `cadence.nprstations.org/api/cadence/widget/…` | The station's NPR Cadence system, the one behind kcbx.org's own playlist widget. Public, allows any origin, caches 15 seconds. Called from the listener's browser; nothing is stored. |
| News, episodes | kcbx.org RSS feeds | Not readable from a browser on another address. Where the host can run `api/feeds.js` (Vercel does), that reads them fresh and the answer is kept for 15 minutes, so the station sees at most one round of requests per quarter hour. Everywhere else, and for anything the fresh read misses, the page shows `data/feeds.json`, which `npm run sync` writes. Headlines, one-line summaries and links only. |
| Events | kcbx.org/community-calendar | No feed exists; the same two readers parse the page. If its markup changes they keep the last good copy (the sync also exits 1) rather than publish nonsense. Past events are hidden by the page itself. |
| History | New Times, KCBX's own stories, Wikipedia | `data/history.json`, a source link on every entry. |

## What was checked, and how

- `npm test`: 97 tests pass. They cover the player's states (tune in, pause, reconnect after a dropped
  stream, give up after three tries even when each try plays for a moment, episodes, seeking), schedule and
  song-log handling, sunrise and sunset times, lock-screen text, the feed and calendar readers, the fallback
  from fresh feeds to the snapshot, and three things `index.html` must keep in step with the code: its list of
  preloaded modules, the hash of its one inline script, and its first-paint guess at day or night.
- In headless Chrome at phone size, against the real station services: tapping **Listen live** starts the real
  stream; the sound keeps running across five sections; switching to KCBX 2, playing an episode, skipping 30
  seconds and returning to live all work; the lock-screen details are set; the content security policy refuses
  nothing on any page.
- In WebKit (the engine behind Safari): the same arrival, tap, playback and page checks pass.
- The axe accessibility engine, on every page in all five skies with both sheets open: no violations.
- Every page fits at 320, 360 and 390 px wide with nothing overflowing.
- The front page holds still while it loads. With the schedule service's answers held back 700 ms, so the
  page is drawn before they arrive, the layout shift measured between 0.00 and 0.06 at 412x823, 375x553,
  768x1024 and 1440x900, depending on the song (0.1 is the most that counts as good; the build before this
  measured 0.54 to 0.70 at the three smaller sizes). Room is kept for a two-line title and one line each of
  artist and credit, so the Listen button stays put from song to song; a song that needs more than that
  still moves it by a line.
- With the station's services blocked, every page says what is wrong and offers a way forward, and recovers
  when they return.
- On a real phone, by the site's author on 3 December 2026, on the live address: with the screen locked the
  sound carried on, and the lock screen showed what was playing with a pause button.

## What is not done

- **Tried on one phone only.** Background play and the lock-screen controls worked on the author's phone
  (see above). The other of iPhone and Android has not been tried.
- **Sound cannot start by itself on most phones.** Browsers require one tap first. The site asks the browser
  quietly; if the answer is no, it shows what is playing and waits for the tap.
- **News, episodes and events are only fresh where `api/feeds.js` runs.** On a files-only host they are as
  old as the last `npm run sync` (events hide themselves once past).
- **The history needs the station's review.** Two entries ("Late 1970s", "Early 1980s") have no exact year
  in their sources, and the sources disagree on the sign-on date: Wikipedia and New Times say July 27, 1975,
  which the timeline uses; the San Luis Obispo Chamber says July 25.
- **No offline mode**, and no listener accounts, comments or requests. Those need a server and moderation.
- **No licence chosen** for the code. Fonts are under the SIL Open Font License (see `fonts/`).

## Putting it online

It is a folder of static files with relative paths, so it runs from any address or sub-folder: GitHub Pages
(Settings, Pages, deploy from the `main` branch root), Vercel or Netlify with no framework and no build
command. Ask KCBX before pointing listeners at it: it plays their stream and reads their schedule service.

On Vercel three more things happen, all optional elsewhere:

- `api/feeds.js` runs as a function at `/api/feeds` and keeps news, episodes and events fresh.
- `vercel.json` sends `/schedule`, `/songs` and the other page names to their `#/` addresses, tells search
  engines not to index anything, and lets browsers keep the fonts for a year and the icons for a day.
  A font that changes should get a new file name.
- `.vercelignore` keeps the tests out of the deployment.

Two things in `index.html` name this deployment and need changing on another address or after an edit:

- The share picture (`og:image`) is a full address, because the apps that show link previews require one.
  It points at `kcbx-psi.vercel.app`.
- The content security policy lists what the page may load and carries the hash of the one inline script.
  Edit that script and `npm test` prints the new hash.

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
src/schedule.js, songs.js, nowplaying.js, feeds.js, time.js, sun.js, format.js, net.js
                      plain functions, all tested
src/sky.js, dock.js, ui.js, dom.js, prefs.js, autostart.js
src/views/            one file per page
api/feeds.js          news, episodes and events read fresh, on hosts that can run it
scripts/sync-feeds.mjs  writes the snapshot    scripts/lib/  the feed readers both of those share
data/feeds.json       snapshot (generated)   data/history.json  timeline (hand-written)
icons/, favicon.ico   drawn from icons/favicon.svg; icons/share-card.png is the link-preview picture
vercel.json, .vercelignore
tests/                node --test
```
