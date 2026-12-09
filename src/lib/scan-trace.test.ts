import assert from "node:assert/strict";
import test from "node:test";
import { estimateCostUsd, formatScanTrace, readTokenUsage, type ScanTrace } from "./scan-trace";

test("token usage reads the AI SDK shape and the legacy shape", () => {
  assert.deepEqual(readTokenUsage({ totalUsage: { inputTokens: 10, outputTokens: 4 } }), {
    inputTokens: 10,
    outputTokens: 4,
  });
  assert.deepEqual(readTokenUsage({ usage: { promptTokens: 3, completionTokens: 2 } }), {
    inputTokens: 3,
    outputTokens: 2,
  });
});

test("known models get a static estimate and unknown models stay unpriced", () => {
  const priced = estimateCostUsd("gpt-4o-mini", 1_000_000, 1_000_000);
  assert.equal(priced.usd, 0.75);
  assert.match(priced.basis, /not a provider invoice/i);
  const unknown = estimateCostUsd("some-new-model", 100, 100);
  assert.equal(unknown.usd, null);
  assert.match(unknown.basis, /No list price/);
});

test("format keeps the deterministic fallback visible", () => {
  const trace: ScanTrace = {
    source: "deterministic",
    provider: "openrouter",
    model: "openai/gpt-4o-mini",
    totalLatencyMs: 1200,
    retrievalLatencyMs: 400,
    modelLatencyMs: 800,
    toolCalls: 0,
    modelSteps: 0,
    inputTokens: null,
    outputTokens: null,
    estimatedCostUsd: null,
    costBasis: "No completed model call.",
    degradedReason: "OPENROUTER_API_KEY is not set.",
  };
  assert.match(formatScanTrace(trace), /deterministic fallback/);
  assert.match(formatScanTrace(trace), /1200 ms/);
});
