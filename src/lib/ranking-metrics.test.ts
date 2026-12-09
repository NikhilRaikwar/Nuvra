import assert from "node:assert/strict";
import test from "node:test";
import { ndcgAtK, spearman, summarizeRanker } from "./ranking-metrics";

test("perfect ranking has NDCG 1 and a reversed ranking is worse", () => {
  const relevance = new Map([
    ["a", 3],
    ["b", 2],
    ["c", 0],
  ]);
  const perfect = ndcgAtK(["a", "b", "c"], relevance, 3);
  const reversed = ndcgAtK(["c", "b", "a"], relevance, 3);
  assert.equal(perfect, 1);
  assert.ok(reversed < 0.8);
  assert.ok(reversed > 0);
});

test("all-zero relevance is NDCG 1 because nothing is relevant", () => {
  const relevance = new Map([
    ["a", 0],
    ["b", 0],
  ]);
  assert.equal(ndcgAtK(["b", "a"], relevance, 2), 1);
});

test("spearman is 1, -1, and null on a constant vector", () => {
  assert.equal(spearman([1, 2, 3], [2, 4, 6]), 1);
  assert.equal(spearman([1, 2, 3], [3, 2, 1]), -1);
  assert.equal(spearman([1, 1, 1], [1, 2, 3]), null);
});

test("false Apply Now is counted and does not change NDCG math", () => {
  const summary = summarizeRanker([
    {
      pairs: [
        { id: "good", labelGrade: 3, labelVerdict: "Apply Now", score: 10, verdict: "Skip" },
        { id: "bad", labelGrade: 0, labelVerdict: "Skip", score: 90, verdict: "Apply Now" },
      ],
    },
  ]);
  assert.equal(summary.falseApplyNow, 1);
  assert.ok((summary.ndcgAt8 ?? 1) < 1);
});
