import { calculateEvidenceFit } from "../../src/lib/evidence-fit";
import type { FitDataset } from "../../src/lib/fit-dataset";
import { summarizeRanker, type PairScore } from "../../src/lib/ranking-metrics";

export function scoreDeterministic(dataset: FitDataset) {
  const profiles = dataset.profiles.map((profile) => {
    const pairs: PairScore[] = dataset.roles.map((role) => {
      const judgment = profile.judgments.find((item) => item.roleId === role.id);
      if (!judgment) throw new Error(`${profile.id} has no judgment for ${role.id}.`);
      const fit = calculateEvidenceFit({
        profile: profile.profile,
        facts: [profile.profile.identity, profile.profile.resumeText],
        job: role,
      });
      return {
        id: role.id,
        labelGrade: judgment.grade,
        labelVerdict: judgment.verdict,
        score: fit.score,
        verdict: fit.verdict,
      };
    });
    return { id: profile.id, pairs };
  });

  return {
    summary: summarizeRanker(profiles),
    profiles: profiles.map((profile) => ({
      id: profile.id,
      ranking: [...profile.pairs]
        .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
        .map((pair) => ({
          id: pair.id,
          score: pair.score,
          verdict: pair.verdict,
          labelGrade: pair.labelGrade,
          labelVerdict: pair.labelVerdict,
        })),
    })),
  };
}
