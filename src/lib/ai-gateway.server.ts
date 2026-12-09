import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import { resolveModelConfig, type ResolvedModelConfig } from "./model-config";

export const DEFAULT_MODEL =
  process.env.OPENROUTER_MODEL || process.env.NUVRA_MODEL || "openai/gpt-4o-mini";

export const MODEL_LIMITS = {
  maxRetries: 1,
  scanTimeoutMs: 45_000,
  shortlistTimeoutMs: 25_000,
  draftTimeoutMs: 20_000,
  shortlist: 1_600,
  fitReport: 700,
  proofProject: 1_300,
  applicationDraft: 700,
} as const;

/** @deprecated Use MODEL_LIMITS. Kept so older imports keep typechecking during the provider move. */
export const AI_OUTPUT_TOKEN_BUDGET = {
  shortlist: MODEL_LIMITS.shortlist,
  fitReport: MODEL_LIMITS.fitReport,
  proofProject: MODEL_LIMITS.proofProject,
  applicationDraft: MODEL_LIMITS.applicationDraft,
} as const;

function requireKey(name: string) {
  const apiKey = process.env[name];
  if (!apiKey) {
    throw new Error(
      `${name} is not set. Add it to the server environment. Do not prefix it with VITE_.`,
    );
  }
  return apiKey;
}

export function createLanguageModel(config: ResolvedModelConfig = resolveModelConfig()): {
  model: LanguageModel;
  config: ResolvedModelConfig;
} {
  if (config.provider === "openai") {
    return { model: createOpenAI({ apiKey: requireKey("OPENAI_API_KEY") })(config.model), config };
  }
  if (config.provider === "anthropic") {
    return {
      model: createAnthropic({ apiKey: requireKey("ANTHROPIC_API_KEY") })(config.model),
      config,
    };
  }
  const openrouter = createOpenAICompatible({
    name: "openrouter",
    baseURL: "https://openrouter.ai/api/v1",
    apiKey: requireKey("OPENROUTER_API_KEY"),
    supportsStructuredOutputs: true,
    headers: {
      "HTTP-Referer": process.env.APP_URL || "http://localhost:3000",
      "X-OpenRouter-Title": "Nuvra",
    },
  });
  return { model: openrouter(config.model), config };
}
