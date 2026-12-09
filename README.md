# Nuvra

Nuvra helps a builder answer one question: given a private profile and the live Speedrun board, which open roles are actually supported by evidence, and what would a honest note say?

It reads the [Speedrun Talent Network](https://speedrun-talent-network.com/developers) from the server, keeps the profile in `localStorage`, and calls a model only from server code. It does not submit applications, reveal stealth companies, or copy a full job description into the page. Apply stays on the canonical Speedrun listing.

The numeric fit score is deterministic. A model may inspect roles and write a draft. It does not get to invent the score.

## Reproduce

```sh
cp .env.example .env
```

Set `POSTGRES_PASSWORD` in `.env` to a value that stays on this machine, then:

```sh
make up
```

Web UI at http://localhost:3000. Agent service at http://localhost:8000/health. Details, including what is and is not a production deploy, are in [DEPLOY.md](DEPLOY.md).

Offline checks, no model key:

```sh
make check
```

That is typecheck, lint, unit tests, `npm run eval`, and the Python tests. `npm run eval:llm` is separate and refuses to print a score without a provider key.

## Architecture

Two runtimes, one job each.

The web app is request-scoped. A recruiter scan has to finish inside one server function, next to the Speedrun client, the SSRF checks, and the CSRF middleware. The proof compiler is not request-scoped: it checkpoints, streams events, and can be cancelled or retried. That is the Python service. An unused TypeScript proof writer was removed so there is only one proof compiler.

```mermaid
flowchart LR
  Browser[Browser profile in localStorage] --> Web[TanStack Start]
  Web --> Speedrun[Speedrun API]
  Web --> Ranker[Deterministic evidence ranker]
  Web --> Model[Provider switch]
  Model --> OpenRouter[OpenRouter]
  Model --> OpenAI[OpenAI]
  Model --> Anthropic[Anthropic]
  Web --> Trace[Scan trace: latency, tokens, list-price estimate]
  Web --> Drafts[Application drafts]
  Drafts --> Grounding[Sentence grounding check]
  Web -->|create and poll runs| Agent[FastAPI proof service]
  Agent --> Graph[LangGraph proof graph]
  Graph --> Tools[GitHub, public web, deployment reads]
  Graph --> Checkpoint[Postgres in production, SQLite file in development]
  Agent --> Packet[Proof packet and trace events]
```

The proof graph's nodes are deterministic. `agent-service/app/models/llm.py` is the only place that service can construct a chat model, and the nodes do not call it yet. The web app does call a model, through `createLanguageModel()` in `src/lib/ai-gateway.server.ts`. `NUVRA_PROVIDER` is `openrouter`, `openai`, or `anthropic`. OpenAI and Anthropic require `NUVRA_MODEL`. They do not silently reuse an OpenRouter model id.

## What a scan does

1. Build a query plan from the selected tracks. A track is a search hint, not evidence the person has the skill.
2. Search Speedrun, dedupe, and read up to 12 current descriptions.
3. Score each role with `calculateEvidenceFit`. Same profile text and same job text always produce the same score. Senior and staff roles are capped when the profile has no tenure or seniority evidence. A sentence that says the person has not shipped anything does not count as shipped work.
4. Ask the model, with tools and a step limit, to verify the shortlist. Every tool call is shown in the trace.
5. If the model errors, times out, or the key is missing, keep the deterministic shortlist. The trace records latency and the reason. It does not invent a token count.

The trace on the radar shows total time, retrieval time, model time, input and output tokens, and a dollar estimate only when the model id is in the static table in `src/lib/scan-trace.ts`. The table is not an invoice and not a live price feed. Unknown models stay unpriced. The log line is JSON and does not include the resume.

Application drafts have to survive `assessDraftGrounding`. A factual sentence needs one supporting sentence in the profile or the role. The role posting cannot support "I built X". If the model fails that check, Nuvra retries once and then uses a template built from quotations, or it refuses. The template is covered by the same checker.

## Results

Computed by `npm run eval` and stored in `evals/fit/snapshot.json`. CI fails if a fresh run disagrees with that file. The set is synthetic: 7 fictional profiles, 8 fictional roles, 56 author labels. See [evals/README.md](evals/README.md) for the rubric, the linter, and the limits.

| Measurement | Result | How to read it |
| --- | ---: | --- |
| Ranker NDCG@8, profiles that have a relevant role | 0.919727 | Author grade is the relevance. 6 profiles. |
| Ranker NDCG@8, all 7 profiles | 0.931194 | The all-zero profile has NDCG 1 by definition, so this number is higher. Do not quote it alone. |
| Spearman, ranker score vs grade | 0.677841 | 6 profiles. The keyword-trap profile is omitted because its grades are constant. |
| Verdict agreement | 0.642857 | 36 of 56 pairs. `Apply Now` / `Build Proof First` / `Skip`. |
| Grade-0 pairs called Apply Now | 0 | The harness fails if this is not zero. |
| Grounding controls | 4 of 4 | 3 of the 4 must fail. A checker that cannot fail does not pass. |
| LLM fit vs labels, and vs the ranker | not measured | Needs `npm run eval:llm` and a provider key. No number is filled in here. |

The ordering is useful. The absolute verdict is conservative: several labels of Apply Now land on Build Proof First or Skip because the score never reaches 70, or because a shared token is missing from the small skill list. One concrete miss: for the fictional UI engineer, the junior AI role outranks the frontend role. Both postings mention React and TypeScript, and the ranker does not know that Tailwind and accessibility are the frontend role's actual core. That is a ranker limit, not a hidden success.

An older README reported 90% retrieval accuracy and zero grounding violations. Those numbers are withdrawn. They scored this same deterministic function on a label set that collapsed onto a few role ids, and the grounding check looked at strings the function had just copied out of the source text.

## Design decisions

- The score is code, not a sample. A builder should be able to explain why a role moved. Draft generation must not change it.
- The model is a verifier and a writer. Tool calls are capped (`stopWhen: isStepCount(8)`). Provider calls use one retry and an explicit timeout, then the deterministic path.
- Grounding is a span check, not a citation the model is trusted to attach. The old check could not fail. This one has controls that must fail.
- Profiles stay in the browser. Server functions are same-origin. Portfolio fetches block private addresses. Public page text is data, not instructions.
- Proof compilation is a second process on purpose. Production will not start it on SQLite. Development no longer writes checkpoints into a temp directory.
- Provider choice is configuration. Adding a model name to a prompt is not a provider switch.

## Failure modes

- Speedrun is down or empty for the selected tracks. The scan errors. It does not fill the list with stale roles it could not re-read.
- The model is slow, returns a bad object, or the key is absent. The shortlist remains. The trace shows a deterministic fallback. Drafts fall back to a quotation template or a refusal.
- A draft stitches a metric from one sentence and an employer from another. The grounding check rejects it, because support has to be one sentence.
- The ranker treats shared dictionary words as fit. The frontend/AI inversion above is the example. Keyword-only profiles stay at Skip in the current set (`falseApplyNow` is 0), which is a weaker claim than "the ranker understands the work".
- The proof service is down. The proof page shows the request error. Fit scores and drafts do not depend on it.
- A production agent process without `DATABASE_URL` exits on boot. That is intentional.
- Checkpoints restore the graph state. The in-memory run index is a cache. A restart reloads a finished run from the checkpoint; it does not replay a cancelled in-flight task that never reached a checkpoint.

## What I would do next

- Run `npm run eval:llm` on one pinned model, read the disagreements, and only then check a dated live result in. Not before.
- Grow the labeled set with roles where the core skill is not in `SKILL_TERMS`, and keep that set out of any weight-tuning loop.
- Have the proof graph call `create_chat_model` for the critic only, with the same grounding rule on any sentence that sounds like candidate experience.
- Put the web app on Vercel and the agent service on one long-running host with a managed Postgres. This repo does not do that deploy.

## Layout

```text
src/lib/evidence-fit.ts            Deterministic score
src/lib/recruiter.functions.ts     Live scan, tools, scan trace
src/lib/application-draft.ts       Draft template and grounding gate
src/lib/ai-gateway.server.ts       OpenRouter, OpenAI, or Anthropic
src/lib/proof-agent.functions.ts   Client of the proof service
evals/fit/labeled.ts               Synthetic author labels
evals/run.ts                       Offline harness
agent-service/                     Proof graph, checkpoints, health
```

## Security

Profile text stays in the browser until a scan or a draft sends it to the configured model. Do not put secrets in the resume field. GitHub reads public repositories. Portfolio reads one public HTML page, follows at most three redirects, and blocks private and local addresses. LinkedIn is not fetched. Server input is Zod-validated. Job ids are encoded. There is no account system and no automated submission.

## License

[MIT](LICENSE).
