// Requests and notes: how a listener reaches the station about what is on.
//
// The email and phone links at the top are real and go to the station. The
// part inside the frame marked "Sketch" is a working model for the station to
// try. It lives in this page's memory only: a tap or a note there reaches
// nobody and is not kept, and it is gone when the listener leaves the page.
// The one thing in it that leaves the page is the song search, which asks the
// station's own log just as the Songs page does.
import { el, replaceChildren, announce, icon } from "../dom.js";
import { CHANNELS, REQUEST_LINES } from "../config.js";
import { searchSongs } from "../cadence.js";
import { normalizeSongs } from "../songs.js";
import { checkNote, NOTE_LIMIT } from "../requests.js";
import { formatClockExact } from "../time.js";
import { pageHeader, sectionHead, note, loadingNote, problemNote, requestButtons, siteFooter } from "../ui.js";

const REACTIONS = [
  { id: "love", label: "Love this" },
  { id: "new", label: "New to me" },
  { id: "more", label: "More like this" },
];
const SHORTEST_SEARCH = 2;
const MOST_SONGS_OFFERED = 6;

const CHAT_ROOM_RULES = [
  "Listeners write to the station, never to each other. There are no names, no replies and no threads.",
  "Reactions and requests carry no words at all. A request is a song from the station's own log.",
  `A note is ${NOTE_LIMIT} characters at most, with no links, email addresses, phone numbers or @ handles.`,
  "Nobody but the studio sees a note unless someone at the station chooses to show it.",
  "One note every ten minutes from one device, so nobody can flood the studio. The sketch above doesn't hold you to this one.",
];

export function renderRequests(container, { player, nowPlaying }) {
  let isGone = false;

  function whatIsOn() {
    const channel = CHANNELS[player.state.channelKey];
    const current = nowPlaying.current(channel.key);
    return { channelName: channel.name, program: current?.program ?? null, song: current?.song ?? null };
  }

  // ---- What works today: the station's own email and phone ----
  const { emailButton, callButton, refresh: refreshButtons } = requestButtons(whatIsOn);
  const whereItGoes = el("p", { class: "prose" });
  const theAddress = el("p", { class: "note note-quiet" });

  function drawWhereItGoes() {
    const line = refreshButtons();
    whereItGoes.textContent =
      line.goesTo === "show"
        ? `${line.showName} takes ${line.invites} while it's on the air, so your email goes to the show.`
        : "Your email goes to the station's general inbox. A show that takes requests gets them directly while it's on the air.";
    theAddress.textContent = `Both open your own email or phone, and nothing passes through this site. The address is ${line.email}.`;
  }

  // ---- The sketch, part one: reactions ----
  const tappedByMoment = new Map(); // what was playing -> the reactions tapped for it
  const reactingTo = el("p", { class: "sketch-now" });
  const reactionButtons = REACTIONS.map((reaction) =>
    el("button", { class: "chip", type: "button", "aria-pressed": "false", "data-reaction": reaction.id, onclick: () => onReactionTapped(reaction) }, reaction.label),
  );

  /** Names the song or show a tap would be about, or null while nothing is known. */
  function currentMoment() {
    const { program, song } = whatIsOn();
    if (song) return { key: `song ${song.startMs}`, label: `“${song.title}”${song.byline ? ` by ${song.byline}` : ""}` };
    if (program) return { key: `show ${program.startMs}`, label: program.name };
    return null;
  }

  function drawReactions() {
    const moment = currentMoment();
    reactingTo.textContent = moment ? `On now: ${moment.label}.` : "Waiting to hear what's on. Reactions need a song or a show to be about.";
    const tapped = moment ? (tappedByMoment.get(moment.key) ?? new Set()) : new Set();
    for (const button of reactionButtons) {
      button.disabled = !moment;
      button.setAttribute("aria-pressed", String(tapped.has(button.dataset.reaction)));
    }
  }

  function onReactionTapped(reaction) {
    const moment = currentMoment();
    if (!moment) return;
    const tapped = tappedByMoment.get(moment.key) ?? new Set();
    const isNowTapped = !tapped.has(reaction.id);
    if (isNowTapped) tapped.add(reaction.id);
    else tapped.delete(reaction.id);
    tappedByMoment.set(moment.key, tapped);
    drawReactions();
    announce(isNowTapped ? `${reaction.label}: marked. Nothing was sent.` : `${reaction.label}: taken back.`);
  }

  // ---- The sketch, part two: a request picked from the station's own log ----
  let offeredSongs = [];
  let searchedFor = ""; // the words the songs on offer were found with
  let pickedSongs = []; // newest first
  let searchNumber = 0; // answers to superseded searches are dropped
  const songKey = (song) => `${song.title} / ${song.byline}`.toLowerCase();

  const pickInput = el("input", { class: "text-input", type: "search", id: "request-search", placeholder: "Artist or song title", autocomplete: "off", enterkeyhint: "search" });
  const pickForm = el(
    "form",
    { class: "search-form", role: "search", onsubmit: onPickSearch },
    el("label", { class: "field-label", for: "request-search" }, "Search the station's song log"),
    el("div", { class: "search-row" }, pickInput, el("button", { class: "square-button", type: "submit", "aria-label": "Search" }, icon("search"))),
  );
  const offered = el("div", { class: "pick-results" });
  const pickedList = el("ol", { class: "plain-list pick-list" });
  const pickedEmpty = note("Nothing picked yet.");

  function onPickSearch(submitEvent) {
    submitEvent.preventDefault();
    searchTheLog(pickInput.value.trim());
  }

  async function searchTheLog(typed) {
    if (typed.length < SHORTEST_SEARCH) {
      replaceChildren(offered, note("Type at least two letters to search."));
      return;
    }
    const thisSearch = ++searchNumber;
    replaceChildren(offered, loadingNote("Searching the log…"));
    try {
      const playlistPayload = await searchSongs(CHANNELS.main.channelId, typed, null);
      if (isGone || thisSearch !== searchNumber) return;
      // The log lists every play, newest last; a song is offered once however often it has been played.
      const newestPlayOfEach = new Map();
      for (const song of normalizeSongs(playlistPayload).reverse()) {
        if (!newestPlayOfEach.has(songKey(song))) newestPlayOfEach.set(songKey(song), song);
      }
      offeredSongs = [...newestPlayOfEach.values()].slice(0, MOST_SONGS_OFFERED);
      searchedFor = typed;
      drawOffered();
      announce(offeredSongs.length === 0 ? "No matching songs." : `${offeredSongs.length} songs to choose from.`);
    } catch {
      if (isGone || thisSearch !== searchNumber) return;
      replaceChildren(offered, problemNote("The song log can't be reached right now.", { retry: () => searchTheLog(typed) }));
    }
  }

  function drawOffered() {
    if (offeredSongs.length === 0) {
      replaceChildren(offered, note(`Nothing in the log matches “${searchedFor}”. Try the artist's name alone.`));
      return;
    }
    const pickedKeys = new Set(pickedSongs.map((picked) => songKey(picked.song)));
    replaceChildren(
      offered,
      el(
        "ul",
        { class: "plain-list pick-list" },
        offeredSongs.map((song) =>
          el(
            "li",
            { class: "pick-row" },
            songNameAndArtist(song),
            el(
              "button",
              { class: "chip", type: "button", "aria-pressed": String(pickedKeys.has(songKey(song))), "data-pick": songKey(song), "aria-label": `Pick ${song.title}`, onclick: () => onPickToggled(song) },
              "Pick",
            ),
          ),
        ),
      ),
    );
  }

  function songNameAndArtist(song) {
    return el("span", { class: "song-what" }, el("span", { class: "song-title" }, song.title), song.byline && el("span", { class: "song-byline" }, song.byline));
  }

  function onPickToggled(song) {
    const wasPicked = pickedSongs.some((picked) => songKey(picked.song) === songKey(song));
    pickedSongs = wasPicked ? pickedSongs.filter((picked) => songKey(picked.song) !== songKey(song)) : [{ song, askedAtMs: Date.now() }, ...pickedSongs];
    const focusedPick = document.activeElement?.dataset?.pick ?? null;
    drawOffered();
    drawPicked();
    // The list was redrawn; put the keyboard back on the button that was pressed.
    if (focusedPick) [...offered.querySelectorAll("[data-pick]")].find((button) => button.dataset.pick === focusedPick)?.focus({ preventScroll: true });
    announce(wasPicked ? `${song.title}: taken back.` : `${song.title}: picked. The host would now get it. Nothing was sent.`);
  }

  function drawPicked() {
    pickedEmpty.hidden = pickedSongs.length > 0;
    replaceChildren(
      pickedList,
      pickedSongs.map(({ song, askedAtMs }) => el("li", { class: "pick-row" }, songNameAndArtist(song), el("span", { class: "pick-when" }, `Asked for at ${formatClockExact(askedAtMs)}`))),
    );
  }

  // ---- The sketch, part three: a note, held until the studio decides ----
  let heldNotes = []; // waiting for the studio, oldest first
  let shownNotes = []; // the ones the studio chose to show, newest first
  let noteNumber = 0;

  const noteCount = el("p", { class: "note note-quiet field-count", id: "note-count" });
  const noteProblem = el("p", { class: "field-problem", id: "note-problem", role: "status" });
  const noteInput = el("textarea", {
    class: "text-input note-input",
    id: "note-text",
    rows: "3",
    maxlength: String(NOTE_LIMIT),
    "aria-describedby": "note-rules note-count note-problem",
    oninput: drawNoteCount,
  });
  const noteForm = el(
    "form",
    { class: "note-form", onsubmit: onNoteSubmitted },
    el("label", { class: "field-label", for: "note-text" }, "Your note"),
    noteInput,
    noteCount,
    el("p", { class: "note note-quiet", id: "note-rules" }, "No links, email addresses, phone numbers or @ handles."),
    noteProblem,
    // Named for what it does here. "Send" would be untrue: nothing leaves the page.
    el("p", {}, el("button", { class: "button-link", type: "submit" }, "See it as the studio would")),
  );
  const trayHeading = el("h4", { class: "sketch-subhead", tabindex: "-1" }, "What the studio would see");
  const trayList = el("ul", { class: "plain-list held-list" });
  const trayEmpty = note("No notes waiting.");
  const shownList = el("ul", { class: "plain-list held-list" });
  const shownEmpty = note("Nothing yet. A note appears here only after someone at the station chooses to show it.");

  function drawNoteCount() {
    noteCount.textContent = `${[...noteInput.value].length} of ${NOTE_LIMIT} characters`;
  }

  function onNoteSubmitted(submitEvent) {
    submitEvent.preventDefault();
    const checked = checkNote(noteInput.value);
    if (!checked.ok) {
      noteProblem.textContent = checked.problem;
      noteInput.setAttribute("aria-invalid", "true");
      noteInput.focus();
      return;
    }
    noteProblem.textContent = "";
    noteInput.removeAttribute("aria-invalid");
    const { program } = whatIsOn();
    heldNotes = [...heldNotes, { id: ++noteNumber, text: checked.text, during: program?.name ?? null, writtenAtMs: Date.now() }];
    noteInput.value = "";
    drawNoteCount();
    drawNotes();
    announce("Your note is now under What the studio would see. Nothing was sent.");
  }

  function onStudioDecided(heldNote, isShown) {
    heldNotes = heldNotes.filter((held) => held.id !== heldNote.id);
    if (isShown) shownNotes = [heldNote, ...shownNotes];
    drawNotes();
    trayHeading.focus({ preventScroll: true });
    announce(isShown ? "Shown. Listeners would now see this note." : "Kept private. Nobody but the studio ever saw it.");
  }

  function noteContext(heldNote) {
    return [formatClockExact(heldNote.writtenAtMs), heldNote.during && `during ${heldNote.during}`].filter(Boolean).join(", ");
  }

  function drawNotes() {
    trayEmpty.hidden = heldNotes.length > 0;
    replaceChildren(
      trayList,
      heldNotes.map((heldNote) =>
        el(
          "li",
          { class: "held-note" },
          el("p", { class: "held-text" }, heldNote.text),
          el("p", { class: "note note-quiet held-context" }, noteContext(heldNote)),
          el(
            "p",
            { class: "held-actions" },
            el("button", { class: "chip", type: "button", onclick: () => onStudioDecided(heldNote, true) }, "Show it on the site"),
            el("button", { class: "chip", type: "button", onclick: () => onStudioDecided(heldNote, false) }, "Keep it private"),
          ),
        ),
      ),
    );
    shownEmpty.hidden = shownNotes.length > 0;
    replaceChildren(
      shownList,
      shownNotes.map((shownNote) => el("li", { class: "held-note" }, el("p", { class: "held-text" }, shownNote.text), shownNote.during && el("p", { class: "note note-quiet held-context" }, `A listener, during ${shownNote.during}`))),
    );
  }

  // ---- The page ----
  const showsWithLines = Object.values(REQUEST_LINES).length;
  container.append(
    pageHeader({ title: "Requests and notes", lead: "Say something to the station about what's on. There is no public chat here." }),
    el(
      "div",
      { class: "page" },
      el("section", { class: "block is-first" }, sectionHead("What works today"), whereItGoes, el("p", { class: "request-actions" }, emailButton, callButton), theAddress),
      el(
        "section",
        { class: "block sketch", "aria-labelledby": "sketch-heading" },
        el("p", { class: "sketch-tag" }, "Sketch"),
        el("h2", { id: "sketch-heading" }, "What could come next"),
        el(
          "p",
          { class: "prose" },
          "Three ways listeners could reach the studio from this site, built to be tried. Inside this frame your taps and notes reach nobody and are not kept, and they are gone when you leave the page. Only the song search leaves the page, to look in the station's own log. To reach the station for real, use the two buttons above.",
        ),
        el(
          "div",
          { class: "sketch-part" },
          el("h3", {}, "React to what's playing"),
          reactingTo,
          el("div", { class: "chip-row", role: "group", "aria-label": "Reactions" }, reactionButtons),
          note("The host would see a count beside each song. A tap carries no name and no words."),
        ),
        el(
          "div",
          { class: "sketch-part" },
          el("h3", {}, "Request a song the station has played"),
          note("You pick from the station's own log, so a request carries no words for anyone to check."),
          pickForm,
          offered,
          el("h4", { class: "sketch-subhead" }, "What the host would get"),
          pickedEmpty,
          pickedList,
        ),
        el(
          "div",
          { class: "sketch-part" },
          el("h3", {}, "Leave a note for the studio"),
          note("Only the studio would read it. Here you play the studio as well, and decide whether anyone else sees it."),
          noteForm,
          trayHeading,
          trayEmpty,
          trayList,
          el("h4", { class: "sketch-subhead" }, "What listeners would see"),
          shownEmpty,
          shownList,
        ),
      ),
      el(
        "section",
        { class: "block" },
        sectionHead("Why this can't turn into a chat room"),
        el("ul", { class: "rule-list" }, CHAT_ROOM_RULES.map((rule) => el("li", {}, rule))),
      ),
      el(
        "section",
        { class: "block" },
        sectionHead("What it would need from KCBX"),
        el(
          "ul",
          { class: "rule-list" },
          el("li", {}, "Someone who owns the inbox. During a live show that is the host; the rest of the time, whoever the station names."),
          el("li", {}, `The list of shows that take requests. So far ${showsWithLines} are filled in, each from its own page on kcbx.org.`),
          el("li", {}, "A small database and a screen for staff. Neither exists yet."),
          el("li", {}, "A line in the station's privacy notice saying that a note is kept until it has been read."),
        ),
      ),
    ),
    siteFooter(),
  );

  // ---- Wiring ----
  const onChange = () => {
    drawWhereItGoes();
    drawReactions();
  };
  player.addEventListener("statechange", onChange);
  nowPlaying.addEventListener("change", onChange);

  onChange();
  drawPicked();
  drawNoteCount();
  drawNotes();

  return () => {
    isGone = true;
    player.removeEventListener("statechange", onChange);
    nowPlaying.removeEventListener("change", onChange);
  };
}
