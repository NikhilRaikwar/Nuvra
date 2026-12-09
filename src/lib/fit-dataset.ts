import { z } from "zod";

const RoleSchema = z.object({
  id: z.string().min(3),
  title: z.string().min(3),
  company: z.string().min(2),
  companySlug: z.string().nullable(),
  companyUrl: z.string().nullable(),
  canonicalUrl: z.string().min(8),
  location: z.string(),
  workplaceType: z.string().nullable(),
  employmentType: z.string().nullable(),
  function: z.string(),
  seniority: z.string().nullable(),
  remote: z.boolean(),
  compensation: z.string(),
  scope: z.string(),
  publishedAt: z.string().nullable(),
  stealth: z.boolean(),
  status: z.enum(["open", "closed"]).optional(),
  descriptionText: z.string().min(20),
});

const JudgmentSchema = z.object({
  roleId: z.string(),
  grade: z.number().int().min(0).max(3),
  verdict: z.enum(["Apply Now", "Build Proof First", "Skip"]),
  note: z.string().min(8),
});

const ProfileSchema = z.object({
  id: z.string().min(3),
  synthetic: z.literal(true),
  note: z.string().min(8),
  profile: z.object({
    identity: z.string().min(3),
    githubUrl: z.string(),
    portfolioUrl: z.string(),
    resumeText: z.string().min(20),
    targetRoles: z.array(z.string()).min(1),
  }),
  judgments: z.array(JudgmentSchema).min(1),
});

export const FitDatasetSchema = z.object({
  id: z.string(),
  synthetic: z.literal(true),
  labelSource: z.literal("author"),
  rubric: z.string().min(40),
  roles: z.array(RoleSchema).min(6),
  profiles: z.array(ProfileSchema).min(6),
});

export type FitDataset = z.infer<typeof FitDatasetSchema>;
export type FitRole = z.infer<typeof RoleSchema>;

function verdictFor(grade: number) {
  if (grade === 3) return "Apply Now";
  if (grade === 0) return "Skip";
  return "Build Proof First";
}

/** Reject a collapsed or unlabeled set before any score is computed. */
export function lintFitDataset(input: unknown): FitDataset {
  const parsed = FitDatasetSchema.parse(input);
  if (!parsed.rubric.toLowerCase().includes("not shown to the model")) {
    throw new Error("The author rubric must say it is not shown to the model.");
  }
  const roleIds = parsed.roles.map((role) => role.id);
  if (new Set(roleIds).size !== roleIds.length) {
    throw new Error("Role ids must be unique.");
  }
  if (
    !parsed.roles.every(
      (role) => role.scope === "synthetic" || role.canonicalUrl.includes("example.test"),
    )
  ) {
    throw new Error("Eval roles must be marked synthetic.");
  }

  const uniqueTops: string[] = [];
  let allZeroProfiles = 0;
  for (const profile of parsed.profiles) {
    const seen = new Set<string>();
    for (const judgment of profile.judgments) {
      if (!roleIds.includes(judgment.roleId)) {
        throw new Error(`${profile.id} judges unknown role ${judgment.roleId}.`);
      }
      if (seen.has(judgment.roleId)) {
        throw new Error(`${profile.id} judges ${judgment.roleId} more than once.`);
      }
      seen.add(judgment.roleId);
      if (judgment.verdict !== verdictFor(judgment.grade)) {
        throw new Error(
          `${profile.id}/${judgment.roleId} grade ${judgment.grade} does not match verdict ${judgment.verdict}.`,
        );
      }
    }
    for (const roleId of roleIds) {
      if (!seen.has(roleId)) throw new Error(`${profile.id} is missing a judgment for ${roleId}.`);
    }
    const maxGrade = Math.max(...profile.judgments.map((judgment) => judgment.grade));
    if (maxGrade === 0) {
      allZeroProfiles += 1;
      continue;
    }
    const tops = profile.judgments.filter((judgment) => judgment.grade === maxGrade);
    if (tops.length === 1) uniqueTops.push(tops[0].roleId);
  }

  const topCounts = new Map<string, number>();
  for (const roleId of uniqueTops) topCounts.set(roleId, (topCounts.get(roleId) || 0) + 1);
  for (const [roleId, count] of topCounts) {
    if (count > 2) {
      throw new Error(
        `${roleId} is the unique top label for ${count} profiles. The set is collapsed.`,
      );
    }
  }
  if (topCounts.size < 4) {
    throw new Error(
      "At least four different roles must be the unique best label for some profile.",
    );
  }
  if (allZeroProfiles < 1) {
    throw new Error(
      "Include at least one profile with no relevant role, so NDCG cannot hide a keyword trap.",
    );
  }
  return parsed;
}
