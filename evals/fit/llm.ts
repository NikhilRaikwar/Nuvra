import * as fs from "node:fs";
import * as path from "node:path";
import { generateText, Output } from "ai";
import { createLanguageModel } from "../../src/lib/ai-gateway.server";
import { lintFitDataset } from "../../src/lib/fit-dataset";
import {
  FitJudgmentBatchSchema,
  buildFitJudgePrompt,
  gradesFromJudgments,
} from "../../src/lib/fit-judge";
import { spearman, ndcgAtK, mean, roundMetric } from "../../src/lib/ranking-metrics";
import { readTokenUsage, estimateCostUsd } from "../../src/lib/scan-trace";
import { labeledDataset } from "./labeled";
import { scoreDeterministic } from "./deterministic";

const OUTPUT_PATH = path.resolve(process.cwd(), "evals/fit/live-result.json");

function requireLiveKey() {
  const provider = (process.env.NUVRA_PROVIDER || "openrouter").toLowerCase();
  if (provider === "openai") return Boolean(process.env.OPENAI_API_KEY);
  if (provider === "anthropic") return Boolean(process.env.ANTHROPIC_API_KEY);
  return Boolean(process.env.OPENROUTER_API_KEY);
}

async function main() {
  if (!requireLiveKey()) {
    const message =
      "LLM fit eval was not run. Set OPENROUTER_API_KEY, or NUVRA_PROVIDER=openai|anthropic with that provider's key and NUVRA_MODEL. No score was invented.";
    if (process.env.EVAL_REQUIRE_LLM === "1") {
      console.error(message);
      process.exit(2);
    }
    console.log(JSON.stringify({ status: "not_measured", reason: message }, null, 2));
    return;
  }

  const dataset = lintFitDataset(labeledDataset);
  if (
    dataset.rubric &&
    buildFitJudgePrompt(dataset.profiles[0].profile, dataset.roles).system.includes("Author rubric")
  ) {
    throw new Error("The judge prompt must not include the author rubric.");
  }
  const deterministic = scoreDeterministic(dataset);
  const { model, config } = createLanguageModel();
  const started = performance.now();
  let inputTokens = 0;
  let outputTokens = 0;
  let sawTokens = false;

  const profiles = [];
  for (const profile of dataset.profiles) {
    const prompt = buildFitJudgePrompt(profile.profile, dataset.roles);
    const result = await generateText({
      model,
      output: Output.object({ schema: FitJudgmentBatchSchema }),
      system: prompt.system,
      prompt: prompt.prompt,
      maxOutputTokens: 1_800,
      maxRetries: 1,
      timeout: 45_000,
    });
    const usage = readTokenUsage(result);
    if (usage.inputTokens != null && usage.outputTokens != null) {
      sawTokens = true;
      inputTokens += usage.inputTokens;
      outputTokens += usage.outputTokens;
    }
    const parsed = gradesFromJudgments(
      dataset.roles.map((role) => role.id),
      result.output.judgments,
    );
    const labelGrades = dataset.roles.map(
      (role) => profile.judgments.find((judgment) => judgment.roleId === role.id)?.grade ?? 0,
    );
    const modelGrades = dataset.roles.map((role) => parsed.grades.get(role.id) ?? 0);
    const deterministicScores =
      deterministic.profiles.find((item) => item.id === profile.id)?.ranking || [];
    const scoreById = new Map(deterministicScores.map((item) => [item.id, item.score]));
    const relevance = new Map(
      profile.judgments.map((judgment) => [judgment.roleId, judgment.grade]),
    );
    const ranked = [...parsed.grades.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );
    profiles.push({
      id: profile.id,
      missingJudgments: parsed.missing,
      ndcgAt8: roundMetric(
        ndcgAtK(
          ranked.map(([id]) => id),
          relevance,
          8,
        ),
      ),
      spearmanVsLabels: roundMetric(spearman(labelGrades, modelGrades)),
      spearmanVsDeterministic: roundMetric(
        spearman(
          dataset.roles.map((role) => scoreById.get(role.id) ?? 0),
          modelGrades,
        ),
      ),
      judgments: result.output.judgments,
    });
  }

  const cost = estimateCostUsd(
    config.model,
    sawTokens ? inputTokens : null,
    sawTokens ? outputTokens : null,
  );
  const report = {
    status: "measured",
    synthetic: true,
    labelSource: "author",
    dataset: dataset.id,
    provider: config.provider,
    model: config.model,
    latencyMs: Math.round(performance.now() - started),
    inputTokens: sawTokens ? inputTokens : null,
    outputTokens: sawTokens ? outputTokens : null,
    estimatedCostUsd: cost.usd,
    costBasis: cost.basis,
    ndcgAt8: roundMetric(
      mean(
        profiles
          .map((profile) => profile.ndcgAt8)
          .filter((value): value is number => value != null),
      ),
    ),
    spearmanVsLabels: roundMetric(
      mean(
        profiles
          .map((profile) => profile.spearmanVsLabels)
          .filter((value): value is number => value != null),
      ),
    ),
    spearmanVsDeterministic: roundMetric(
      mean(
        profiles
          .map((profile) => profile.spearmanVsDeterministic)
          .filter((value): value is number => value != null),
      ),
    ),
    profiles,
    limits: [
      "Synthetic author labels, not a live hiring outcome.",
      "The model is not shown the author rubric. Verdicts are mapped to grades only in this harness.",
      "One call per profile. Missing role ids are ranked as grade 0.",
      "Cost is the static list-price table when the model id is known.",
    ],
  };
  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(report, null, 2) + "\n");
  console.log(
    JSON.stringify({ ...report, profiles: undefined, profileCount: profiles.length }, null, 2),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
