import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  APPLICATION_KINDS,
  fallbackDraft,
  findGroundingIssue,
  roleGroundingSource,
} from "./application-draft";
import { assessDraftGrounding } from "./grounding";

const cases = JSON.parse(fs.readFileSync("evals/grounding/cases.json", "utf8")) as Array<{
  id: string;
  expect: "pass" | "fail";
  profile: string;
  role: string;
  draft: string;
}>;

test("labeled grounding controls pass and fail for the stated reason", () => {
  assert.ok(cases.some((testCase) => testCase.expect === "fail"));
  for (const testCase of cases) {
    const report = assessDraftGrounding(testCase);
    const failed = report.violations.length > 0;
    assert.equal(
      failed,
      testCase.expect === "fail",
      `${testCase.id}: ${report.violations[0]?.reason || "no violation"}`,
    );
  }
});

test("fallback drafts stay inside the same grounding check", () => {
  const job = {
    title: "Junior AI Application Engineer",
    company: "Prompt Ferry",
    stealth: false,
    descriptionText: "The stack is Python, TypeScript, React, and prompt evaluation.",
  };
  const facts = [
    "Built and deployed a TypeScript agent demo and a Python RAG evaluation notebook.",
    "Shipped a React Postgres course project with prompt checks.",
    "Implemented a small TypeScript evaluation harness.",
  ];
  const roleFacts = ["The stack is Python, TypeScript, React, and prompt evaluation."];
  const profile = facts.join("\n");
  const role = roleGroundingSource(job, roleFacts);
  for (const kind of APPLICATION_KINDS) {
    const draft = fallbackDraft(kind, job, facts, roleFacts);
    assert.ok(draft, kind);
    const issue = findGroundingIssue(draft, profile, role, kind);
    assert.equal(issue, null, `${kind}: ${issue}`);
  }
});
