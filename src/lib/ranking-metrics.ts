/**
 * Ranking metrics for the fit eval.
 * NDCG uses graded relevance. Spearman compares two score vectors on the same ids.
 * An all-zero relevance list has NDCG 1: every ranking is ideal when nothing is relevant.
 */

export function ndcgAtK(
  rankedIds: readonly string[],
  relevance: ReadonlyMap<string, number>,
  k: number,
): number {
  const judged = rankedIds.filter((id) => relevance.has(id));
  const gain = (id: string, index: number) => {
    const rel = Math.max(0, relevance.get(id) ?? 0);
    return (2 ** rel - 1) / Math.log2(index + 2);
  };
  const dcg = judged.slice(0, k).reduce((sum, id, index) => sum + gain(id, index), 0);
  const ideal = [...relevance.entries()]
    .filter(([id]) => rankedIds.includes(id))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id]) => id);
  const idcg = ideal.slice(0, k).reduce((sum, id, index) => sum + gain(id, index), 0);
  if (idcg === 0) return 1;
  return dcg / idcg;
}

function averageRanks(values: readonly number[]): number[] {
  const order = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const ranks = new Array<number>(values.length);
  let cursor = 0;
  while (cursor < order.length) {
    let end = cursor;
    while (end + 1 < order.length && order[end + 1].value === order[cursor].value) end += 1;
    const rank = (cursor + end) / 2 + 1;
    for (let index = cursor; index <= end; index += 1) ranks[order[index].index] = rank;
    cursor = end + 1;
  }
  return ranks;
}

function pearson(xs: readonly number[], ys: readonly number[]): number | null {
  const n = xs.length;
  if (n === 0 || n !== ys.length) return null;
  const meanX = xs.reduce((sum, value) => sum + value, 0) / n;
  const meanY = ys.reduce((sum, value) => sum + value, 0) / n;
  let numerator = 0;
  let dx = 0;
  let dy = 0;
  for (let index = 0; index < n; index += 1) {
    const vx = xs[index] - meanX;
    const vy = ys[index] - meanY;
    numerator += vx * vy;
    dx += vx * vx;
    dy += vy * vy;
  }
  if (dx === 0 || dy === 0) return null;
  return numerator / Math.sqrt(dx * dy);
}

/** Null when either vector is constant or shorter than two points. */
export function spearman(xs: readonly number[], ys: readonly number[]): number | null {
  if (xs.length !== ys.length || xs.length < 2) return null;
  if (new Set(xs).size < 2 || new Set(ys).size < 2) return null;
  return pearson(averageRanks(xs), averageRanks(ys));
}

export function mean(values: readonly number[]): number | null {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function roundMetric(value: number | null, digits = 6): number | null {
  if (value == null || Number.isNaN(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export type PairScore = {
  id: string;
  labelGrade: number;
  labelVerdict: string;
  score: number;
  verdict: string;
};

export type RankerSummary = {
  profiles: number;
  ndcgAt8: number | null;
  ndcgAt8ExcludingNoRelevant: number | null;
  noRelevantProfiles: number;
  spearmanVsLabels: number | null;
  spearmanProfiles: number;
  verdictAgreement: number | null;
  judgedPairs: number;
  falseApplyNow: number;
};

export function summarizeRanker(
  profiles: ReadonlyArray<{ pairs: readonly PairScore[] }>,
  k = 8,
): RankerSummary {
  const ndcgAll: number[] = [];
  const ndcgRelevant: number[] = [];
  const correlations: number[] = [];
  let agreements = 0;
  let judgedPairs = 0;
  let falseApplyNow = 0;
  let noRelevantProfiles = 0;

  for (const profile of profiles) {
    const ranked = [...profile.pairs].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    const relevance = new Map(profile.pairs.map((pair) => [pair.id, pair.labelGrade]));
    const ndcg = ndcgAtK(
      ranked.map((pair) => pair.id),
      relevance,
      k,
    );
    ndcgAll.push(ndcg);
    const maxGrade = Math.max(...profile.pairs.map((pair) => pair.labelGrade));
    if (maxGrade <= 0) noRelevantProfiles += 1;
    else ndcgRelevant.push(ndcg);

    const correlation = spearman(
      profile.pairs.map((pair) => pair.labelGrade),
      profile.pairs.map((pair) => pair.score),
    );
    if (correlation != null) correlations.push(correlation);

    for (const pair of profile.pairs) {
      judgedPairs += 1;
      if (pair.verdict === pair.labelVerdict) agreements += 1;
      if (pair.labelGrade === 0 && pair.verdict === "Apply Now") falseApplyNow += 1;
    }
  }

  return {
    profiles: profiles.length,
    ndcgAt8: roundMetric(mean(ndcgAll)),
    ndcgAt8ExcludingNoRelevant: roundMetric(mean(ndcgRelevant)),
    noRelevantProfiles,
    spearmanVsLabels: roundMetric(mean(correlations)),
    spearmanProfiles: correlations.length,
    verdictAgreement: judgedPairs ? roundMetric(agreements / judgedPairs) : null,
    judgedPairs,
    falseApplyNow,
  };
}
