# Deploy

Nuvra is not deployed by this repository. There is no production URL to claim. The commands below are the reproduction and the production shape.

## One command locally

```sh
cp .env.example .env
```

Set `POSTGRES_PASSWORD` in `.env` to a value that stays on this machine. Compose will not start without it, and the password is not stored in the repository.

```sh
make up
```

That builds three containers:

- Postgres 16
- the agent service, with `NUVRA_ENV=production`. It builds its Postgres URL from `POSTGRES_HOST` and `POSTGRES_PASSWORD`. The password is not written in the compose file.
- the web app on port 3000

Use a different database password for any shared or public deploy. Set that deploy's `DATABASE_URL` in the host's secret store, not in this file.

Open http://localhost:3000. The proof compiler talks to the agent container. A recruiter scan and an application draft call the provider in `.env`. Without a key, search still works and the scan keeps the deterministic shortlist. The scan trace says the model was not called.

`make down` stops the stack. `make check` runs typecheck, lint, unit tests, the offline eval, and the Python tests. It does not need a model key.

Without Docker:

```sh
make setup
npm run dev
```

In another shell:

```sh
cd agent-service
.venv/bin/uvicorn app.main:app --port 8000
```

Development uses `agent-service/.data/checkpoints.sqlite`. That file survives a restart. It is not a production database. The temp-directory checkpoint path is gone.

## Web app

The web app is a TanStack Start server. Vercel is the intended host because the recruiter scan, fit report, and drafts are request-scoped.

Set:

- `NUVRA_PROVIDER` to `openrouter`, `openai`, or `anthropic`
- the matching key: `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`
- `NUVRA_MODEL` when the provider is not OpenRouter
- `APP_URL` and `VITE_APP_URL` to the public origin
- `AGENT_SERVICE_URL` to the proof service, if proof compile should work

Do not put a provider key in a `VITE_` variable.

`make up` runs the Vite dev server inside the web container so local tool calls and server functions work. A Vercel deploy should use the platform build (`npm run build`), not that dev command.

## Agent service

The proof compiler is a separate process because a run outlives one HTTP request. It checkpoints, streams events, and can be cancelled or retried.

Production boot calls `checkpoint_backend()`. It accepts `DATABASE_URL`, or `POSTGRES_HOST` plus `POSTGRES_PASSWORD`, and the URL must be Postgres. Otherwise the process refuses to start. It will not silently use SQLite.

`GET /health` reports `checkpointer` and `durable`. `durable` is true only for Postgres.

Run snapshots are cached in memory and rebuilt from the LangGraph checkpoint when that cache is empty, including after a restart. The checkpoint stores the opportunity, profile, and `started_at`. Do not log profile text.

Host it on a long-running service (a container with the included `agent-service/Dockerfile`, or Fly, Render, or Railway). A serverless function is a poor fit: the graph runs as a background task and the checkpointer holds a connection.

The graph nodes are deterministic. `app/models/llm.py` is the only model constructor, and nodes do not call it yet. Switching `NUVRA_PROVIDER` changes that constructor. It does not, by itself, make the proof graph call a model.

Optional provider packages, if you point the proof service at OpenAI or Anthropic later:

```sh
pip install -e "./agent-service[providers]"
```

## What a live LLM eval needs

```sh
export OPENROUTER_API_KEY=...
npm run eval:llm
```

Or set `NUVRA_PROVIDER=openai` or `anthropic`, `NUVRA_MODEL`, and that provider's key. The report is `evals/fit/live-result.json`. It is gitignored. CI does not invent a score when the secret is absent.
