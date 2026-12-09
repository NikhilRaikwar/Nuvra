import * as fs from "node:fs";
import * as path from "node:path";
import { assessDraftGrounding } from "../src/lib/grounding";
import { lintFitDataset } from "../src/lib/fit-dataset";
import { labeledDataset } from "./fit/labeled";
import { scoreDeterministic } from "./fit/deterministic";

type GroundingCase = {
  id: string;
  synthetic: boolean;
  expect: "pass" | "fail";
  profile: string;
  role: string;
  draft: string;
};

const SNAPSHOT_PATH = path.resolve(process.cwd(), "evals/fit/snapshot.json");
const CASES_PATH = path.resolve(process.cwd(), "evals/grounding/cases.json");

export function runGroundingCases(cases: GroundingCase[]) {
  const results = cases.map((testCase) => {
    const report = assessDraftGrounding({
      draft: testCase.draft,
      profile: testCase.profile,
      role: testCase.role,
    });
    const failed = report.violations.length > 0;
    const ok = testCase.expect === "fail" ? failed : !failed;
    return {
      id: testCase.id,
      expect: testCase.expect,
      violations: report.violations.length,
      ok,
      sample: report.violations[0]?.reason || "",
    };
  });
  return {
    cases: results.length,
    passed: results.filter((result) => result.ok).length,
    results,
  };
}

function stable(value: unknown) {
  return JSON.stringify(value, null, 2) + "\n";
}

function main() {
  const dataset = lintFitDataset(labeledDataset);
  const deterministic = scoreDeterministic(dataset);
  const cases = JSON.parse(fs.readFileSync(CASES_PATH, "utf8")) as GroundingCase[];
  if (!cases.every((testCase) => testCase.synthetic)) {
    throw new Error("Grounding cases must be marked synthetic.");
  }
  if (!cases.some((testCase) => testCase.expect === "fail")) {
    throw new Error(
      "The grounding eval has no failing control. It cannot prove the checker works.",
    );
  }
  const grounding = runGroundingCases(cases);
  if (grounding.passed !== grounding.cases) {
    console.error(JSON.stringify(grounding, null, 2));
    throw new Error("Grounding eval failed. A control case did not behave as labeled.");
  }
  if (deterministic.summary.falseApplyNow > 0) {
    console.error(JSON.stringify(deterministic.summary, null, 2));
    throw new Error(
      "Deterministic ranker returned Apply Now for a label-grade 0 pair. That is a product failure, not a metric to publish.",
    );
  }

  const snapshot = {
    dataset: dataset.id,
    synthetic: true,
    labelSource: dataset.labelSource,
    note: "Computed by evals/run.ts. Do not edit. LLM fit is not in this file.",
    deterministic: deterministic.summary,
    profiles: deterministic.profiles,
    grounding: {
      cases: grounding.cases,
      passed: grounding.passed,
      controlsThatMustFail: cases.filter((testCase) => testCase.expect === "fail").length,
    },
    llm: {
      status: "not_measured",
      reason: "This command does not call a model. Run npm run eval:llm with a provider key.",
    },
  };

  const next = stable(snapshot);
  if (process.env.EVAL_UPDATE_SNAPSHOT === "1") {
    fs.writeFileSync(SNAPSHOT_PATH, next);
  } else if (!fs.existsSync(SNAPSHOT_PATH)) {
    throw new Error(
      `Missing ${SNAPSHOT_PATH}. Run with EVAL_UPDATE_SNAPSHOT=1 after reviewing the output.`,
    );
  } else if (fs.readFileSync(SNAPSHOT_PATH, "utf8") !== next) {
    console.error(next);
    throw new Error(
      "Deterministic snapshot drifted. Review the diff, then rerun with EVAL_UPDATE_SNAPSHOT=1.",
    );
  }

  console.log(next);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
