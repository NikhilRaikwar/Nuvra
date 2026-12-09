import { z } from "zod";

/** Product verdicts. Grades are an eval mapping, not a field the model is asked to emit. */
export const VERDICT_GRADE = {
  Strong: 3,
  "Worth a look": 2,
  Stretch: 1,
  Skip: 0,
} as const;

export type ModelVerdict = keyof typeof VERDICT_GRADE;

export const FitJudgmentSchema = z.object({
  roleId: z.string(),
  verdict: z.enum(["Strong", "Worth a look", "Stretch", "Skip"]),
  reason: z.string().max(400),
  profileSpan: z.string().max(300),
  roleSpan: z.string().max(300),
});

export const FitJudgmentBatchSchema = z.object({
  judgments: z.array(FitJudgmentSchema).min(1).max(16),
});

export type FitJudgment = z.infer<typeof FitJudgmentSchema>;

type JudgeProfile = {
  identity: string;
  resumeText: string;
  targetRoles: string[];
};

type JudgeRole = {
  id: string;
  title: string;
  company: string;
  seniority: string | null;
  descriptionText?: string | null;
};

export function buildFitJudgePrompt(profile: JudgeProfile, roles: readonly JudgeRole[]) {
  const system = [
    "You judge fit between one builder and the supplied roles.",
    "Use only the profile text and the role text.",
    "A selected target track is not experience.",
    "Return one judgment for every role id.",
    "Verdicts are Strong, Worth a look, Stretch, or Skip.",
    "Strong requires shipped evidence for the role's core work and seniority the profile actually supports.",
    "Skip when the function differs or the overlap is only a keyword.",
    "profileSpan and roleSpan must be copied verbatim from the input, or be empty.",
    "Never invent employers, years, metrics, or credentials.",
  ].join(" ");

  const prompt = `BUILDER
Identity: ${profile.identity}
Selected tracks: ${profile.targetRoles.join(", ") || "(none)"}
Resume:
${profile.resumeText}

ROLES
${roles
  .map(
    (role) =>
      `id: ${role.id}\ntitle: ${role.title}\ncompany: ${role.company}\nseniority: ${role.seniority || "Not listed"}\ndescription: ${role.descriptionText || ""}`,
  )
  .join("\n\n")}`;

  return { system, prompt };
}

export function gradesFromJudgments(roleIds: readonly string[], judgments: readonly FitJudgment[]) {
  const grades = new Map<string, number>();
  const missing: string[] = [];
  const byId = new Map(judgments.map((judgment) => [judgment.roleId, judgment]));
  for (const roleId of roleIds) {
    const judgment = byId.get(roleId);
    if (!judgment) {
      missing.push(roleId);
      continue;
    }
    grades.set(roleId, VERDICT_GRADE[judgment.verdict]);
  }
  return { grades, missing };
}
