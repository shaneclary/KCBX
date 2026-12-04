// The one thing every request this site makes needs: a time limit.

/**
 * A signal that abandons a request after `limitMs`. Browsers from before late
 * 2022 (iOS 15 among them) have no AbortSignal.timeout, so it is built by hand there.
 */
export function timeoutSignal(limitMs) {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(limitMs);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), limitMs);
  return controller.signal;
}
