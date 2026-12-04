// Two small choices remembered on this device. Storage can be unavailable
// (private browsing, embedded previews), so every read and write is guarded.

const AUTOSTART_KEY = "kcbx.autostart";
const CHANNEL_KEY = "kcbx.channel";

function readStored(storageKey) {
  try {
    return window.localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function writeStored(storageKey, storedValue) {
  try {
    window.localStorage.setItem(storageKey, storedValue);
  } catch {
    // The choice simply lasts for this visit.
  }
}

/** Whether to try starting the live stream as soon as the site opens. On unless the listener turned it off. */
export function wantsAutostart() {
  return readStored(AUTOSTART_KEY) !== "off";
}

export function setAutostart(isEnabled) {
  writeStored(AUTOSTART_KEY, isEnabled ? "on" : "off");
}

export function lastChannelKey(fallbackKey) {
  return readStored(CHANNEL_KEY) ?? fallbackKey;
}

export function rememberChannelKey(channelKey) {
  writeStored(CHANNEL_KEY, channelKey);
}
