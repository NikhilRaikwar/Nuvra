import assert from "node:assert/strict";
import test from "node:test";
import { calculateEvidenceFit } from "./evidence-fit";
import type { Job } from "./speedrun.functions";

function job(partial: Partial<Job> & Pick<Job, "id" | "title" | "descriptionText">): Job {
  return {
    company: "Example",
    companySlug: "example",
    companyUrl: "https://example.test",
    canonicalUrl: "https://example.test/jobs/" + partial.id,
    location: "Remote",
    workplaceType: "Remote",
    employmentType: "Full-time",
    function: "Engineering",
    seniority: "Mid",
    remote: true,
    compensation: "Not listed",
    scope: "synthetic",
    publishedAt: "2026-01-15",
    stealth: false,
    status: "open",
    ...partial,
  };
}

const aiRole = job({
  id: "ai",
  title: "Junior AI Application Engineer",
  seniority: "Junior",
  descriptionText:
    "Early AI engineer role integrating LLM and RAG pipelines. The stack is Python, TypeScript, and React.",
});

test("a negated shipped sentence does not count as shipped evidence", () => {
  const negated = calculateEvidenceFit({
    profile: {
      identity: "Support associate",
      resumeText: "I have not built or shipped software. I use Python scripts.",
      targetRoles: ["AI Engineer"],
    },
    facts: ["I have not built or shipped software. I use Python scripts."],
    job: aiRole,
  });
  const shipped = calculateEvidenceFit({
    profile: {
      identity: "Builder",
      resumeText: "I built and shipped Python services.",
      targetRoles: ["AI Engineer"],
    },
    facts: ["I built and shipped Python services."],
    job: aiRole,
  });
  assert.ok(shipped.score > negated.score);
  assert.notEqual(negated.verdict, "Apply Now");
});
