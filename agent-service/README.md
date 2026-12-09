# Nuvra agent service

FastAPI and LangGraph process for proof compilation. The TanStack app owns the recruiter scan, the numeric fit score, and application drafts. This service owns runs that outlive one HTTP request.

Read the root [README](../README.md) for the product and [DEPLOY.md](../DEPLOY.md) for how to run it.

## Why this process exists

A proof compile checkpoints, streams trace events, and supports cancel and retry. That does not fit the request-scoped server functions that talk to Speedrun. Keeping it here avoids a second proof writer in TypeScript. The old `generateProof` server function was removed.

## What is actually model-backed

The graph nodes are deterministic: requirements, research, claim checks, gaps, a planner, a critic revision, and a packet. `app/models/llm.py` is the provider seam (`openrouter`, `openai`, `anthropic`) for a later node. Calling it is not the same as the graph already using a model.

## Checkpoints

- `NUVRA_ENV=production` requires `DATABASE_URL` (`postgres://` or `postgresql://`). Boot fails closed.
- Development uses `agent-service/.data/checkpoints.sqlite`, not a temp directory.
- `GET /health` returns `checkpointer` and `durable`.
- `GET /v1/runs/{id}` reloads a finished run from the checkpoint when the in-memory cache is empty.

## Local run

From the repo root, `make up` starts Postgres and this service together.

By hand:

```sh
python -m venv .venv
.venv/bin/pip install -e ".[dev]"
.venv/bin/uvicorn app.main:app --port 8000
```

```sh
.venv/bin/python -m pytest tests
.venv/bin/ruff check .
```
