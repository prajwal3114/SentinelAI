# SentinelAI Python AI Service

This directory contains the SentinelAI Python 3.12 AI service. It provides the
FastAPI application shell and configuration used by the AI/agent implementation.

## Set up the environment

Install Python 3.12, then create the virtual environment and install the locked dependencies from this directory:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.lock
```

To install from the project metadata and regenerate the lock with `uv` instead:

```powershell
uv sync
uv export --format requirements-txt --locked --no-emit-project -o requirements.lock
```

Copy `.env.example` to `.env` and add local values as needed. Do not commit `.env`.

## Development checks

Run these commands from `ai-service/` with `.venv` active:

```powershell
ruff check .
ruff format --check .
mypy
pytest
```

## Directory guide

- `app/api`: API package and future versioned routes.
- `app/clients`: integrations with other services.
- `app/core`: shared application configuration and primitives.
- `app/models` and `app/schemas`: persistence models and data schemas.
- `app/services`: application service layer.
- `app/ai`: future LLM, agents, tools, workflows, RAG, and evaluation packages.
- `app/database`: database integration and persistence models.
- `app/utils`: shared utilities.
- `tests/unit`, `tests/integration`, and `tests/contract`: separated test suites.
- `migrations`: database schema migration scripts.
- `scripts`: development and maintenance scripts.

## Run locally

```powershell
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

The service exposes `GET /health` and `GET /api/v1/health`.
