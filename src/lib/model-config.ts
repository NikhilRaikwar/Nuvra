export type ModelProviderName = "openrouter" | "openai" | "anthropic";

export type ResolvedModelConfig = {
  provider: ModelProviderName;
  model: string;
};

const PROVIDERS = new Set<ModelProviderName>(["openrouter", "openai", "anthropic"]);

export function resolveModelConfig(
  env: Record<string, string | undefined> = process.env,
): ResolvedModelConfig {
  const raw = (env.NUVRA_PROVIDER || "openrouter").trim().toLowerCase();
  if (!PROVIDERS.has(raw as ModelProviderName)) {
    throw new Error(`NUVRA_PROVIDER must be openrouter, openai, or anthropic. Received '${raw}'.`);
  }
  const provider = raw as ModelProviderName;
  if (provider !== "openrouter" && !env.NUVRA_MODEL?.trim()) {
    throw new Error(
      `Set NUVRA_MODEL when NUVRA_PROVIDER=${provider}. OPENROUTER_MODEL is not reused for other providers.`,
    );
  }
  const model = (
    env.NUVRA_MODEL ||
    (provider === "openrouter" ? env.OPENROUTER_MODEL : "") ||
    (provider === "openrouter" ? "openai/gpt-4o-mini" : "")
  ).trim();
  if (!model) {
    throw new Error(`Set NUVRA_MODEL when NUVRA_PROVIDER=${provider}.`);
  }
  return { provider, model };
}
