import assert from "node:assert/strict";
import test from "node:test";
import { labeledDataset } from "../../evals/fit/labeled";
import { buildFitJudgePrompt } from "./fit-judge";
import { lintFitDataset } from "./fit-dataset";

test("the synthetic fit set lints and does not collapse onto one role", () => {
  const dataset = lintFitDataset(labeledDataset);
  assert.equal(dataset.synthetic, true);
  assert.equal(dataset.profiles.length >= 6, true);
  assert.equal(new Set(dataset.roles.map((role) => role.id)).size, dataset.roles.length);
});

test("the judge prompt does not contain the author rubric", () => {
  const dataset = lintFitDataset(labeledDataset);
  const prompt = buildFitJudgePrompt(dataset.profiles[0].profile, dataset.roles);
  const text = `${prompt.system}\n${prompt.prompt}`;
  assert.equal(text.includes("Author rubric"), false);
  assert.equal(text.includes("not shown to the model"), false);
  assert.equal(text.includes(dataset.rubric), false);
});

test("a collapsed label set is rejected", () => {
  const dataset = structuredClone(labeledDataset);
  for (const profile of dataset.profiles) {
    profile.judgments = profile.judgments.map((judgment) => ({
      ...judgment,
      grade: judgment.roleId === "syn-ai-junior" ? 3 : 0,
      verdict: judgment.roleId === "syn-ai-junior" ? "Apply Now" : "Skip",
      note: "Collapsed fixture used only by this negative test.",
    }));
  }
  assert.throws(() => lintFitDataset(dataset), /collapsed|unique top/i);
});
