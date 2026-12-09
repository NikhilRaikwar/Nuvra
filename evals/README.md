# Evals

Nuvra measures two different things, and it does not treat them as one number.

| Harness | What it measures | What it does not measure |
| --- | --- | --- |
| `npm run eval` | The deterministic evidence ranker against author labels, and whether the draft grounding checker can fail | Any language model |
| `npm run eval:llm` | One structured fit judgment per synthetic profile, from the configured provider | Live Speedrun hiring outcomes |

Both sets are synthetic. The labels were written by the dataset author. They are not recruiter judgments, not live Speedrun labels, and not model grades.

## Fit set

`evals/fit/labeled.ts` is `nuvra-fit-v1`: 7 fictional profiles and 8 fictional roles, 56 judgments. Every profile judges every role. Companies and people are not real.

The author rubric is in that file. The model prompt in `src/lib/fit-judge.ts` does not include it. A unit test fails if the rubric text leaks into the prompt. Model verdicts (`Strong`, `Worth a look`, `Stretch`, `Skip`) are mapped to grades 3, 2, 1, 0 only inside the live harness, so the mapping is an eval choice.

The dataset linter rejects the set when:

- a profile skips a role or repeats one
- grade and verdict disagree
- one role is the unique top label for more than two profiles
- fewer than four roles are a unique best label
- there is no profile whose every grade is 0

That last rule exists because an all-zero profile has NDCG 1 under the usual definition (every ranking is ideal when nothing is relevant). Quoting only the inflated average hides a keyword trap. The committed summary reports both averages.

### Deterministic metrics

`calculateEvidenceFit` ranks every role. NDCG@8 uses the author grade as relevance. Spearman compares the ranker score with the grade and is omitted when either vector is constant. Verdict agreement is exact string match on `Apply Now`, `Build Proof First`, and `Skip`.

`falseApplyNow` counts a grade-0 pair the ranker calls `Apply Now`. The offline harness exits non-zero if that count is not zero. Disagreement below that line is reported, not forced to zero.

`evals/fit/snapshot.json` is the output of `evals/run.ts`. Do not edit it. CI reruns the harness and fails if the file drifts. Regenerate only after reviewing the diff:

```sh
EVAL_UPDATE_SNAPSHOT=1 npm run eval
```

### LLM metrics

`npm run eval:llm` calls the same provider switch as the app (`NUVRA_PROVIDER` = `openrouter`, `openai`, or `anthropic`). With no key it prints `not_measured` and exits 0. `EVAL_REQUIRE_LLM=1` makes that exit 2. A result is written to `evals/fit/live-result.json`, which is gitignored. Nothing in the README quotes an LLM score from a run that did not happen.

Missing role ids are treated as grade 0. Cost uses the static table in `src/lib/scan-trace.ts` and is null when the model id is not in that table.

## Grounding

`src/lib/grounding.ts` splits a draft into sentences. A factual sentence must be supported by one sentence in the profile or one sentence in the role, depending on whether it claims candidate experience or describes the role. Overlap across the whole document is not enough. A negated source sentence does not support a positive verb. Role text does not support "I built X".

`evals/grounding/cases.json` has cases that must pass and cases that must fail, including an invented employer, a role requirement copied as experience, and a claim that only matches a negated profile sentence. The harness exits non-zero if a control does the wrong thing. The same function gates application drafts; the template fallback is unit-tested against it.

## Retired number

`evals/match/run.ts` used to print a retrieval accuracy and "grounding violations: 0". It scored the deterministic ranker, and the grounding check inspected strings that ranker had just copied out of the profile and the role, so the check could not fail. Several old labels pointed at the same role id. That command now exits with an error. The 90% figure is withdrawn.
