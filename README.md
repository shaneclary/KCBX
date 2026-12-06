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
- **Programs.** Every program on KCBX and KCBX 2 and when it airs ("Weekdays 5 – 9 AM on KCBX"), worked
  out from this week's schedule and searchable; the station's weekly program highlights, day by day; and the
  podcast feed of every show made here.
- **News.** Every headline in the newsroom's feed, and the top stories from the station's NPR feed. Each
  story opens at kcbx.org.
- **Search.** One box for programs, news, local episodes, events, the history and the station's own pages,
  with a hand-off to the song log and to kcbx.org's search.
- **Support KCBX and The station.** Every way to give on kcbx.org (membership, changing a monthly gift,
  vehicles, legacy, the endowment, underwriting, testimonials), the Charity Navigator rating, and the
  station's people, governance, FCC public files, EEO report, financial statements, jobs, privacy policy,
  social accounts and program partners. All of it links to the station's own pages.
- **Community.** Upcoming events from the station's community calendar, and the ways to take part.
- **Requests and notes.** Under the radio, two buttons reach the station: an email that opens already saying
  what was on and when, and the phone. While a show whose own page invites listeners to write in is on the
  air, both go to that show. There is no public chat and no way for listeners to write to each other. A page
  marked as a sketch shows what could follow (see "Requests and notes: what is real" below).
- **Since 1975.** A sourced timeline of the station's history, with two recordings to listen to.
- **The sky.** Colours follow the real sun over the transmitter on Cuesta Peak: fog at first light, blue at
  midday, amber before sunset, stars at night. Add `?at=16:15` to the address to preview another hour.

## Run it

No build step and no dependencies. Any static file server works.

```sh
npm run serve        # python3 -m http.server 8080, then open http://localhost:8080
npm test             # 131 tests in about a second, Node 22+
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
| NPR headlines, program highlights | `kcbx.org/npr-top-news.rss` and kcbx.org/weekly-program-highlights | Read with the news, by the same two readers. The highlights page has no feed, so its paragraphs are parsed; if its markup changes, the last good copy is kept. |
| Program directory | The station's NPR Cadence schedule | This week, both channels, read in the listener's browser and grouped by program. |
| Ways to give, station records, social accounts | kcbx.org menus and pages, read 5 December 2026 | `WAYS_TO_GIVE`, `STATION_RECORDS`, `SOCIAL` and `PARTNERS` in `src/config.js`. |
| Events | kcbx.org/community-calendar | No feed exists; the same two readers parse the page. If its markup changes they keep the last good copy (the sync also exits 1) rather than publish nonsense. Past events are hidden by the page itself. |
| History | New Times, KCBX's own stories, Wikipedia | `data/history.json`, a source link on every entry. |
| Where a request goes | kcbx.org's contact page and three show pages, read 4 December 2026 | `STATION` and `REQUEST_LINES` in `src/config.js`. The Morning Cup, Night Train and Central Coast Voices each invite calls or email on their own pages, so they get them while they are on; everything else goes to the general address. Plain `mailto:` and `tel:` links: the listener's own email and phone do the sending, and nothing passes through this site. |

## What was checked, and how

- `npm test`: 131 tests pass. They cover the player's states (tune in, pause, reconnect after a dropped
  stream, give up after three tries even when each try plays for a moment, episodes, seeking), schedule and
  song-log handling, sunrise and sunset times, lock-screen text, the feed and calendar readers, the fallback
  from fresh feeds to the snapshot, where a request goes and what its email says, the rules a note must pass,
  and three things `index.html` must keep in step with the code: its list of preloaded modules, the hash of
  its one inline script, and its first-paint guess at day or night. One test reads the code for nine features
  that the oldest browsers named above lack.
- In headless Chrome at phone size, against the real station services: tapping **Listen live** starts the real
  stream; the sound keeps running across six sections; switching to KCBX 2, playing an episode, skipping 30
  seconds and returning to live all work; the lock-screen details are set; the content security policy refuses
  nothing on any page.
- In WebKit (the engine behind Safari): the same arrival, tap, playback and page checks pass.
- Requests and notes, in headless Chrome with a stand-in for what is on the air, so each case could be put on
  at will: 65 checks pass. The email goes to the general address during a show with no line of its own and
  to the show's published address during the three that have one; it says the show, the time and the song,
  and its time is the moment of the tap. In the sketch, reactions start afresh with each song; a search of
  the real song log offers up to six different songs; a note with a link, an email address, an @ handle or a
  phone number is refused; a note that passes is seen only in the studio's list until it is shown. While all
  of that was done the page made no request but its usual one for what is on and the song search, nothing
  was left in the browser's storage, and coming back to the page found it empty. With the schedule service
  unreachable the email and call buttons still work, the sketch says what it is waiting for, and all of it
  recovers without a reload. A shorter run of the same things passes in WebKit and in Firefox (13 checks
  each).
- The axe accessibility engine, on every page in all five skies with both sheets open, and on the Requests
  page with its lists filled in: no violations.
- Every page fits at 320, 360 and 390 px wide with nothing overflowing.
- The front page holds still while it loads. With the schedule service's answers held back 700 ms, so the
  page is drawn before they arrive, the layout shift measured between 0.00 and 0.06 at 412x823, 375x553,
  768x1024 and 1440x900, depending on the song (0.1 is the most that counts as good; before room was kept
  for what arrives, it measured 0.54 to 0.70 at the three smaller sizes). Room is kept for a two-line title and one line each of
  artist and credit, so the Listen button stays put from song to song; a song that needs more than that
  still moves it by a line. The Requests strip under the radio keeps two lines for saying where an email
  goes, and holds the same height at 320, 360, 390, 768 and 1280 px whichever show is on.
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
- **Requests reach the station by email and phone only.** The reactions, picked requests and notes are a
  sketch: nothing in them reaches anyone. Making them real is the station's call (see below).
- **The email and call buttons were checked by reading the links they carry, not by sending.** No email was
  sent to the station and no call was made in testing.
- **The list of shows that take requests is three entries read by hand** from kcbx.org. It is the station's
  to keep. A show goes by its page, so a repeat of one of the three would be treated as live.
- **On wide screens the two columns of the front page do not start level.** The left one begins 26 px lower
  (measured at 1024 to 1920 px wide).
- **News audio stays at kcbx.org.** The newsroom's feed carries no audio, so the clips on kcbx.org's home
  page play on each story's own page, not in this site's player.
- **The program directory covers this week.** A program off the air this week (a holiday special, a
  pledge-drive break) is missing until it returns. kcbx.org's own A–Z, news-and-talk and music lists are linked.
- **Search covers what this site holds**: the newest headlines and episodes, upcoming events, this week's
  programs. Older stories are found through the link to kcbx.org's search.
- **No offline mode**, and no listener accounts or comments. Those need a server and moderation.
- **No licence chosen** for the code. Fonts are under the SIL Open Font License (see `fonts/`).

## Requests and notes: what is real

The aim is a way to talk to the station without building a chat room. Listeners write to the station, never
to each other.

**Real today.** The two buttons under the radio and on the Requests page. They open the listener's own email
and phone. The email arrives addressed, with a subject naming the show and a last line saying what was
playing and when; the listener writes above it.

**A sketch, inside a dashed frame marked "Sketch".** It is there for the station to try, and it lives in the
page's memory only. A tap or a note reaches nobody, is not counted, is not kept, and is gone when the listener
leaves the page. No button in it says "send". The one thing in it that leaves the page is the song search,
which asks the station's own log as the Songs page does.

- *React to what's playing*: three taps (Love this, New to me, More like this) tied to the song or show.
- *Request a song the station has played*: picked from the station's log, so a request carries no words.
- *Leave a note for the studio*: 200 characters at most, with no links, email addresses, @ handles or phone
  numbers. Only the studio sees it unless someone there chooses to show it, and then it carries no name.

The rules in `src/requests.js` are a first filter and easy to get round ("kcbx dot org"). The gate that
matters is the person who decides what is shown.

**What making it real would need from KCBX.** Someone who owns the inbox (the host during a live show,
whoever the station names the rest of the time); the list of shows that take requests; a small database and
a screen for staff, neither of which exists; the rules run again where the notes are kept, with a limit of
one note per device every ten minutes; and a line in the station's privacy notice.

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
src/schedule.js, songs.js, nowplaying.js, feeds.js, requests.js, programs.js, search.js, time.js, sun.js, format.js, net.js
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
