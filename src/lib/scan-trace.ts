import type { ResolvedModelConfig } from "./model-config";

export type ScanTrace = {
  source: "ai" | "deterministic";
  provider: string | null;
  model: string | null;
  totalLatencyMs: number;
  retrievalLatencyMs: number;
  modelLatencyMs: number | null;
  toolCalls: number;
  modelSteps: number;
  inputTokens: number | null;
  outputTokens: number | null;
  estimatedCostUsd: number | null;
  costBasis: string;
  degradedReason: string | null;
};

type UsageLike = {
  inputTokens?: number | null;
  outputTokens?: number | null;
  promptTokens?: number | null;
  completionTokens?: number | null;
};

/**
 * Static estimate table. Dollars are not an invoice and are not fetched from a provider.
 * Token counts are the measurement. Unknown models stay unpriced.
 * gpt-4o-mini rates are the long-standing OpenAI list price of $0.15 / $0.60 per 1M tokens.
 * Update this table when you change models; do not treat it as a live price feed.
 */
const LIST_PRICES: Record<string, { inputPerMillion: number; outputPerMillion: number }> = {
  "openai/gpt-4o-mini": { inputPerMillion: 0.15, outputPerMillion: 0.6 },
  "gpt-4o-mini": { inputPerMillion: 0.15, outputPerMillion: 0.6 },
};

const PRICE_NOTE =
  "Static repo table: gpt-4o-mini input $0.15 and output $0.60 per 1M tokens. Estimate only, not a provider invoice.";

export function readTokenUsage(result: { totalUsage?: UsageLike; usage?: UsageLike }): {
  inputTokens: number | null;
  outputTokens: number | null;
} {
  const usage = result.totalUsage ?? result.usage;
  if (!usage) return { inputTokens: null, outputTokens: null };
  const input = usage.inputTokens ?? usage.promptTokens;
  const output = usage.outputTokens ?? usage.completionTokens;
  return {
    inputTokens: typeof input === "number" ? input : null,
    outputTokens: typeof output === "number" ? output : null,
  };
}

export function estimateCostUsd(
  model: string | null,
  inputTokens: number | null,
  outputTokens: number | null,
): { usd: number | null; basis: string } {
  if (!model) {
    return { usd: null, basis: "No model call completed, so cost is not estimated." };
  }
  if (inputTokens == null || outputTokens == null) {
    return {
      usd: null,
      basis: "The provider did not return token counts, so cost is not estimated.",
    };
  }
  const price = LIST_PRICES[model];
  if (!price) {
    return {
      usd: null,
      basis: `No list price is configured for ${model}. Token counts are still recorded.`,
    };
  }
  const usd =
    (inputTokens * price.inputPerMillion + outputTokens * price.outputPerMillion) / 1_000_000;
  return { usd, basis: PRICE_NOTE };
}

export function emptyScanTrace(input: {
  totalLatencyMs: number;
  retrievalLatencyMs: number;
  degradedReason: string;
  config?: ResolvedModelConfig | null;
}): ScanTrace {
  return {
    source: "deterministic",
    provider: input.config?.provider ?? null,
    model: input.config?.model ?? null,
    totalLatencyMs: input.totalLatencyMs,
    retrievalLatencyMs: input.retrievalLatencyMs,
    modelLatencyMs: null,
    toolCalls: 0,
    modelSteps: 0,
    inputTokens: null,
    outputTokens: null,
    estimatedCostUsd: null,
    costBasis: "No completed model call. The shortlist is the deterministic evidence ranker.",
    degradedReason: input.degradedReason,
  };
}

export function formatScanTrace(trace: ScanTrace) {
  const model =
    trace.degradedReason || trace.modelLatencyMs == null
      ? "model not called"
      : `model ${trace.modelLatencyMs} ms`;
  const tokens =
    trace.inputTokens == null
      ? "tokens unavailable"
      : `${trace.inputTokens} in / ${trace.outputTokens ?? 0} out`;
  const cost =
    trace.estimatedCostUsd == null ? "cost n/a" : `est. $${trace.estimatedCostUsd.toFixed(4)}`;
  const fallback = trace.degradedReason ? " · deterministic fallback" : "";
  return `Scan ${trace.totalLatencyMs} ms · retrieval ${trace.retrievalLatencyMs} ms · ${model} · ${tokens} · ${cost}${fallback}`;
}

export function safeErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "model unavailable";
  return message.replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, "[redacted]").slice(0, 200);
}
