import test from "node:test";
import assert from "node:assert/strict";
import { safeHttpUrl, firstSentence } from "../src/format.js";

test("safeHttpUrl passes web links, repairs a missing scheme, and refuses everything else", () => {
  assert.equal(safeHttpUrl("https://www.kcbx.org/show/across-the-tracks"), "https://www.kcbx.org/show/across-the-tracks");
  assert.equal(safeHttpUrl("http://kcbx.org/programs/road-home"), "http://kcbx.org/programs/road-home");
  assert.equal(safeHttpUrl("nytimes.com/thedaily"), "https://nytimes.com/thedaily");
  assert.equal(safeHttpUrl("  https://www.kcbx.org/  "), "https://www.kcbx.org/");
  assert.equal(safeHttpUrl("javascript:alert(1)"), null);
  assert.equal(safeHttpUrl("data:text/html,hello"), null);
  assert.equal(safeHttpUrl("not a link"), null);
  assert.equal(safeHttpUrl(""), null);
  assert.equal(safeHttpUrl(undefined), null);
});

test("firstSentence gives one sentence, or a clean cut when the sentence runs long", () => {
  assert.equal(firstSentence("Fred Friedman shares a wide variety of jazz. Sprinkled with blues."), "Fred Friedman shares a wide variety of jazz.");
  assert.equal(firstSentence("No full stop here"), "No full stop here");
  assert.equal(firstSentence("Hosted by Dr. Consuelo Meux. More follows."), "Hosted by Dr. Consuelo Meux.");
  assert.equal(firstSentence("Music by J.S. Bach and others. More follows."), "Music by J.S. Bach and others.", "initials do not end a sentence");
  assert.equal(
    firstSentence("A weekly magazine program on the Central Coast.Regular segments are produced by contributors."),
    "A weekly magazine program on the Central Coast.",
    "the station's feeds sometimes drop the space after a full stop",
  );
  assert.equal(firstSentence("Visit kcbx.org for more. Thanks."), "Visit kcbx.org for more.");
  assert.equal(firstSentence('A regular segment on "Issues & Ideas." Recorded on location.'), 'A regular segment on "Issues & Ideas."', "a closing quote stays with its sentence");
  const long = firstSentence("word ".repeat(80).trim(), 60);
  assert.ok(long.length <= 61 && long.endsWith("…"), `got "${long}"`);
  assert.equal(firstSentence(""), "");
  assert.equal(firstSentence(null), "");
});
