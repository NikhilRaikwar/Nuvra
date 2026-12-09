# Retired match eval

`run.ts` in this directory no longer scores anything. The old golden file mixed a collapsed label set with a grounding check that inspected evidence the ranker had just extracted from the same text.

Use `npm run eval` and read `evals/README.md`.

`record.ts` can still refresh `fixtures/roles.json` from the live Speedrun API. Those fixtures are not the scored set. The scored roles are the synthetic roles in `evals/fit/labeled.ts`.
