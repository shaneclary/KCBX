import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { timeoutSignal } from "../src/net.js";

test("timeoutSignal gives up once the limit has passed", async () => {
  const signal = timeoutSignal(15);
  assert.equal(signal.aborted, false);
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(signal.aborted, true);
});

test("timeoutSignal still works in a browser without AbortSignal.timeout (iOS 15)", () => {
  const nativeTimeout = AbortSignal.timeout;
  AbortSignal.timeout = undefined;
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const signal = timeoutSignal(12_000);
    mock.timers.tick(11_999);
    assert.equal(signal.aborted, false);
    mock.timers.tick(1);
    assert.equal(signal.aborted, true);
  } finally {
    mock.timers.reset();
    AbortSignal.timeout = nativeTimeout;
  }
});
