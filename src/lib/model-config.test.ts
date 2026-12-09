import assert from "node:assert/strict";
import test from "node:test";
import { resolveModelConfig } from "./model-config";

test("openrouter defaults to gpt-4o-mini and honors OPENROUTER_MODEL", () => {
  assert.deepEqual(resolveModelConfig({}), { provider: "openrouter", model: "openai/gpt-4o-mini" });
  assert.equal(
    resolveModelConfig({ OPENROUTER_MODEL: "openai/gpt-4o-mini" }).model,
    "openai/gpt-4o-mini",
  );
});

test("openai and anthropic require an explicit model and do not reuse the OpenRouter id", () => {
  assert.throws(
    () => resolveModelConfig({ NUVRA_PROVIDER: "openai", OPENROUTER_MODEL: "openai/gpt-4o-mini" }),
    /NUVRA_MODEL/,
  );
  assert.deepEqual(
    resolveModelConfig({ NUVRA_PROVIDER: "anthropic", NUVRA_MODEL: "claude-sonnet-4-5" }),
    {
      provider: "anthropic",
      model: "claude-sonnet-4-5",
    },
  );
  assert.throws(
    () => resolveModelConfig({ NUVRA_PROVIDER: "local" }),
    /openrouter, openai, or anthropic/,
  );
});
