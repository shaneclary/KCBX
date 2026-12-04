import test from "node:test";
import assert from "node:assert/strict";
import { solarTimes, skyState, CUESTA_PEAK } from "../src/sun.js";

const TEN_MINUTES = 10 * 60 * 1000;

function assertWithin(actualMs, expectedIso, toleranceMs, label) {
  const expectedMs = Date.parse(expectedIso);
  const offBy = Math.abs(actualMs - expectedMs);
  assert.ok(
    offBy <= toleranceMs,
    `${label}: got ${new Date(actualMs).toISOString()}, expected about ${expectedIso} (off by ${Math.round(offBy / 60000)} min)`,
  );
}

test("early December sun over San Luis Obispo rises near 6:55 AM and sets near 4:50 PM PST", () => {
  const { sunriseMs, sunsetMs } = solarTimes(Date.parse("2026-12-04T04:10:00Z"), CUESTA_PEAK);
  assertWithin(sunriseMs, "2026-12-03T14:55:00Z", TEN_MINUTES, "sunrise");
  assertWithin(sunsetMs, "2026-12-04T00:50:00Z", TEN_MINUTES, "sunset");
});

test("summer solstice sun rises near 5:50 AM and sets near 8:22 PM PDT", () => {
  const { sunriseMs, sunsetMs } = solarTimes(Date.parse("2026-06-21T19:00:00Z"), CUESTA_PEAK);
  assertWithin(sunriseMs, "2026-06-21T12:50:00Z", TEN_MINUTES, "sunrise");
  assertWithin(sunsetMs, "2026-06-22T03:22:00Z", TEN_MINUTES, "sunset");
});

test("solarTimes answers for the station's calendar day even late in the evening", () => {
  // 11 PM PST Dec 3 is Dec 4 in UTC; the answer must still be Dec 3's sun.
  const { sunsetMs } = solarTimes(Date.parse("2026-12-04T07:00:00Z"), CUESTA_PEAK);
  assertWithin(sunsetMs, "2026-12-04T00:50:00Z", TEN_MINUTES, "sunset");
});

test("skyState walks through the day in order", () => {
  const phaseAt = (isoUtc) => skyState(Date.parse(isoUtc), CUESTA_PEAK).phase;
  assert.equal(phaseAt("2026-12-03T11:00:00Z"), "night"); // 3:00 AM PST
  assert.equal(phaseAt("2026-12-03T14:40:00Z"), "dawn"); // 6:40 AM PST
  assert.equal(phaseAt("2026-12-03T20:00:00Z"), "day"); // noon PST
  assert.equal(phaseAt("2026-12-04T00:20:00Z"), "golden"); // 4:20 PM PST
  assert.equal(phaseAt("2026-12-04T01:05:00Z"), "dusk"); // 5:05 PM PST
  assert.equal(phaseAt("2026-12-04T04:10:00Z"), "night"); // 8:10 PM PST
});

test("skyState is dark after sunset and light from first light", () => {
  assert.equal(skyState(Date.parse("2026-12-04T04:10:00Z"), CUESTA_PEAK).isDark, true);
  assert.equal(skyState(Date.parse("2026-12-04T01:05:00Z"), CUESTA_PEAK).isDark, true);
  assert.equal(skyState(Date.parse("2026-12-03T14:40:00Z"), CUESTA_PEAK).isDark, false);
  assert.equal(skyState(Date.parse("2026-12-03T20:00:00Z"), CUESTA_PEAK).isDark, false);
});

test("skyState places the sun along its arc by day and the moon by night", () => {
  const noon = skyState(Date.parse("2026-12-03T19:52:00Z"), CUESTA_PEAK); // near solar noon
  assert.ok(noon.sunProgress > 0.45 && noon.sunProgress < 0.55, `sunProgress near solar noon was ${noon.sunProgress}`);
  assert.equal(noon.nightProgress, null);

  const lateEvening = skyState(Date.parse("2026-12-04T04:10:00Z"), CUESTA_PEAK); // 8:10 PM PST
  assert.equal(lateEvening.sunProgress, null);
  assert.ok(lateEvening.nightProgress > 0.15 && lateEvening.nightProgress < 0.35, `nightProgress was ${lateEvening.nightProgress}`);

  const beforeSunrise = skyState(Date.parse("2026-12-03T11:00:00Z"), CUESTA_PEAK); // 3:00 AM PST
  assert.ok(beforeSunrise.nightProgress > 0.6 && beforeSunrise.nightProgress < 0.85, `nightProgress was ${beforeSunrise.nightProgress}`);
});
