.PHONY: setup up down typecheck lint test eval agent-test check

PYTHON ?= python3

setup:
	@test -f .env || cp .env.example .env
	npm install
	$(PYTHON) -m venv agent-service/.venv
	agent-service/.venv/bin/pip install -e "./agent-service[dev]"

up:
	@test -f .env || cp .env.example .env
	@grep -q '^POSTGRES_PASSWORD=.' .env || { echo 'Set POSTGRES_PASSWORD in .env before make up.'; exit 1; }
	docker compose up --build

down:
	docker compose down

typecheck:
	npm run typecheck

lint:
	npm run lint

test:
	npm test

eval:
	npm run eval

agent-test:
	@if [ -x agent-service/.venv/bin/python ]; then \
	  agent-service/.venv/bin/python -m pytest agent-service/tests; \
	else \
	  python3 -m pytest agent-service/tests; \
	fi

check: typecheck lint test eval agent-test
