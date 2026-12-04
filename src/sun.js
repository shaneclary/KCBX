// Where the sun is over the transmitter. The page takes its light from this,
// so the site looks like the Central Coast does at the moment you tune in.
import { stationDateKey } from "./time.js";

/** KCBX has transmitted from Cuesta Peak since 1975. Coordinates are approximate. */
export const CUESTA_PEAK = { latitude: 35.36, longitude: -120.656 };

const MS_PER_DAY = 86_400_000;
const MINUTE = 60_000;
const JULIAN_DAY_OF_UNIX_EPOCH = 2440587.5;
const JULIAN_DAY_OF_J2000 = 2451545.0;
const EARTH_TILT_DEGREES = 23.4397;
const SUN_ALTITUDE_AT_HORIZON_DEGREES = -0.833; // refraction plus the sun's own radius

const FIRST_LIGHT_BEFORE_SUNRISE = 45 * MINUTE;
const MORNING_HAZE_AFTER_SUNRISE = 45 * MINUTE;
const GOLDEN_HOUR_BEFORE_SUNSET = 75 * MINUTE;
const AFTERGLOW_AFTER_SUNSET = 40 * MINUTE;

const toRadians = (degrees) => (degrees * Math.PI) / 180;
const toDegrees = (radians) => (radians * 180) / Math.PI;
const sinDegrees = (degrees) => Math.sin(toRadians(degrees));
const cosDegrees = (degrees) => Math.cos(toRadians(degrees));
const wrapDegrees = (degrees) => ((degrees % 360) + 360) % 360;
const julianDayToMs = (julianDay) => (julianDay - JULIAN_DAY_OF_UNIX_EPOCH) * MS_PER_DAY;

/**
 * Sunrise, solar noon and sunset for the station's calendar day containing `instant`.
 * Standard sunrise equation; good to a couple of minutes at this latitude.
 */
export function solarTimes(instant, site = CUESTA_PEAK) {
  const [year, month, day] = stationDateKey(instant).split("-").map(Number);
  const noonUtcMs = Date.UTC(year, month - 1, day, 12);
  const daysSinceJ2000 = Math.round(noonUtcMs / MS_PER_DAY + JULIAN_DAY_OF_UNIX_EPOCH - JULIAN_DAY_OF_J2000);

  const meanSolarDay = daysSinceJ2000 - site.longitude / 360;
  const meanAnomaly = wrapDegrees(357.5291 + 0.98560028 * meanSolarDay);
  const equationOfCenter = 1.9148 * sinDegrees(meanAnomaly) + 0.02 * sinDegrees(2 * meanAnomaly) + 0.0003 * sinDegrees(3 * meanAnomaly);
  const eclipticLongitude = wrapDegrees(meanAnomaly + equationOfCenter + 180 + 102.9372);
  const solarNoonJulian = JULIAN_DAY_OF_J2000 + meanSolarDay + 0.0053 * sinDegrees(meanAnomaly) - 0.0069 * sinDegrees(2 * eclipticLongitude);

  const sinDeclination = sinDegrees(eclipticLongitude) * sinDegrees(EARTH_TILT_DEGREES);
  const cosDeclination = Math.cos(Math.asin(sinDeclination));
  const cosHourAngle =
    (sinDegrees(SUN_ALTITUDE_AT_HORIZON_DEGREES) - sinDegrees(site.latitude) * sinDeclination) / (cosDegrees(site.latitude) * cosDeclination);
  const hourAngleDegrees = toDegrees(Math.acos(Math.min(1, Math.max(-1, cosHourAngle))));

  return {
    sunriseMs: julianDayToMs(solarNoonJulian - hourAngleDegrees / 360),
    solarNoonMs: julianDayToMs(solarNoonJulian),
    sunsetMs: julianDayToMs(solarNoonJulian + hourAngleDegrees / 360),
  };
}

function phaseFor(nowMs, sunriseMs, sunsetMs) {
  if (nowMs < sunriseMs - FIRST_LIGHT_BEFORE_SUNRISE) return "night";
  if (nowMs < sunriseMs + MORNING_HAZE_AFTER_SUNRISE) return "dawn";
  if (nowMs < sunsetMs - GOLDEN_HOUR_BEFORE_SUNSET) return "day";
  if (nowMs < sunsetMs) return "golden";
  if (nowMs < sunsetMs + AFTERGLOW_AFTER_SUNSET) return "dusk";
  return "night";
}

/**
 * What the sky is doing right now.
 * - phase: "night" | "dawn" | "day" | "golden" | "dusk"
 * - isDark: true once the sun is down, until first light
 * - sunProgress: 0 at sunrise to 1 at sunset, null when the sun is down
 * - nightProgress: 0 at sunset to 1 at the next sunrise, null while the sun is up
 */
export function skyState(nowMs, site = CUESTA_PEAK) {
  const today = solarTimes(nowMs, site);
  const phase = phaseFor(nowMs, today.sunriseMs, today.sunsetMs);
  const sunIsUp = nowMs >= today.sunriseMs && nowMs < today.sunsetMs;

  if (sunIsUp) {
    return {
      phase,
      isDark: false,
      sunProgress: (nowMs - today.sunriseMs) / (today.sunsetMs - today.sunriseMs),
      nightProgress: null,
    };
  }

  const beforeSunrise = nowMs < today.sunriseMs;
  const nightStartMs = beforeSunrise ? solarTimes(nowMs - MS_PER_DAY, site).sunsetMs : today.sunsetMs;
  const nightEndMs = beforeSunrise ? today.sunriseMs : solarTimes(nowMs + MS_PER_DAY, site).sunriseMs;
  return {
    phase,
    isDark: phase !== "dawn",
    sunProgress: null,
    nightProgress: (nowMs - nightStartMs) / (nightEndMs - nightStartMs),
  };
}
