import assert from "node:assert/strict";
import test from "node:test";
import { shouldRetryStatus } from "./http";

test("retries are limited to rate limits and server errors", () => {
  assert.equal(shouldRetryStatus(429), true);
  assert.equal(shouldRetryStatus(503), true);
  assert.equal(shouldRetryStatus(404), false);
  assert.equal(shouldRetryStatus(200), false);
  assert.equal(shouldRetryStatus(400), false);
});
