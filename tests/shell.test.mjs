// index.html repeats three things the code already knows: which modules the
// page loads, what its one inline script contains, and when it is dark at the
// station. These tests fail when the page and the code drift apart, and say
// what to change.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { posix as path } from "node:path";
import vm from "node:vm";
import { skyState, solarTimes } from "../src/sun.js";

const readFromRepo = (repoPath) => readFileSync(new URL(`../${repoPath}`, import.meta.url), "utf8");
const shell = readFromRepo("index.html");

const inlineScripts = [...shell.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(([, scriptText]) => scriptText);
const contentPolicy = shell.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"/)?.[1] ?? "";

/** Every module a browser fetches when it runs `entryPath`, found by following the import statements. */
function modulesReachedFrom(entryPath) {
  const reached = new Set();
  const toRead = [entryPath];
  while (toRead.length > 0) {
    const modulePath = toRead.pop();
    if (reached.has(modulePath)) continue;
    reached.add(modulePath);
    const source = readFromRepo(modulePath);
    for (const [, specifier] of source.matchAll(/^\s*(?:import|export)\s[^"']*?from\s+["']([^"']+)["']/gm)) {
      toRead.push(path.join(path.dirname(modulePath), specifier));
    }
  }
  return [...reached].sort();
}

test("every module the page runs is preloaded, so they arrive side by side instead of one after another", () => {
  const preloaded = [...shell.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map(([, href]) => href).sort();
  const needed = modulesReachedFrom("src/app.js");
  const linkFor = (modulePath) => `<link rel="modulepreload" href="${modulePath}" />`;
  assert.deepEqual(
    preloaded,
    needed,
    `index.html should preload exactly the modules src/app.js reaches.\n` +
      `Add:    ${needed.filter((modulePath) => !preloaded.includes(modulePath)).map(linkFor).join(" ") || "nothing"}\n` +
      `Remove: ${preloaded.filter((modulePath) => !needed.includes(modulePath)).map(linkFor).join(" ") || "nothing"}`,
  );
});

test("the content security policy permits the page's one inline script by its hash, and nothing looser", () => {
  assert.equal(inlineScripts.length, 1, "index.html is expected to hold exactly one inline script (the first-paint sky guess)");
  const scriptHash = `'sha256-${createHash("sha256").update(inlineScripts[0]).digest("base64")}'`;
  assert.ok(
    contentPolicy.includes(scriptHash),
    `The inline script changed. In index.html's Content-Security-Policy, script-src should carry ${scriptHash}`,
  );
  assert.equal(contentPolicy.match(/'sha256-/g).length, 1, "one inline script, one hash");
  assert.doesNotMatch(contentPolicy, /unsafe-inline|unsafe-eval/);
  assert.match(contentPolicy, /default-src 'none'/);
});

test("the page shell has nothing the policy would refuse: no style attributes, no inline handlers", () => {
  assert.doesNotMatch(shell, /<[^>]+\sstyle=/, "use a class in styles/main.css instead of a style attribute");
  assert.doesNotMatch(shell, /<[^>]+\son[a-z]+=/, "attach handlers in src/, not in the markup");
  assert.doesNotMatch(shell, /<style[\s>]/);
});

test("the first-paint guess at light or dark matches the real sky, give or take half an hour", () => {
  const clock = { nowMs: 0 };
  const dataset = {};
  class StoppedDate extends Date {
    constructor(...dateParts) {
      if (dateParts.length > 0) super(...dateParts);
      else super(clock.nowMs);
    }
  }
  const page = vm.createContext({ document: { documentElement: { dataset } }, Date: StoppedDate });
  const firstPaintGuess = new vm.Script(inlineScripts[0]);
  const guessIsDark = (instantMs) => {
    clock.nowMs = instantMs;
    dataset.sky = "day";
    dataset.theme = "light";
    firstPaintGuess.runInContext(page);
    assert.equal(dataset.sky === "night", dataset.theme === "dark", "the sky and the theme are set together");
    return dataset.theme === "dark";
  };

  const HALF_AN_HOUR_MS = 30 * 60_000;
  const FIRST_LIGHT_BEFORE_SUNRISE_MS = 45 * 60_000; // as in src/sun.js
  const DAY_MS = 86_400_000;
  const msFromNearestChangeover = (instantMs) =>
    Math.min(
      ...[-DAY_MS, 0, DAY_MS].flatMap((dayShift) => {
        const { sunriseMs, sunsetMs } = solarTimes(instantMs + dayShift);
        return [Math.abs(instantMs - (sunriseMs - FIRST_LIGHT_BEFORE_SUNRISE_MS)), Math.abs(instantMs - sunsetMs)];
      }),
    );

  let agreed = 0;
  let checked = 0;
  for (let month = 0; month < 12; month += 1) {
    for (const dayOfMonth of [1, 11, 21]) {
      for (let minuteOfDay = 0; minuteOfDay < 1440; minuteOfDay += 10) {
        const instantMs = Date.UTC(2027, month, dayOfMonth, 0, minuteOfDay);
        checked += 1;
        if (guessIsDark(instantMs) === skyState(instantMs).isDark) {
          agreed += 1;
          continue;
        }
        const minutesOff = Math.round(msFromNearestChangeover(instantMs) / 60_000);
        assert.ok(
          msFromNearestChangeover(instantMs) <= HALF_AN_HOUR_MS,
          `at ${new Date(instantMs).toISOString()} the guess is wrong ${minutesOff} minutes from the nearest sunset or first light`,
        );
      }
    }
  }
  assert.ok(agreed / checked > 0.98, `the guess agreed with the real sky ${agreed} times in ${checked}`);
});
