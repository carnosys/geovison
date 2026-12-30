# GeoVision

GeoVision is a web application for exploring parcels and planning land use. It combines a React and TypeScript dashboard with a FastAPI service for spatial operations, suitability scoring, saved maps, authentication, and planning workflows.

This repository also contains agent implementations, zoning reference documents, project reports, and the final thesis source. The running application lives in `frontend/` and `backend/`.

## Contents

- [What the app does](#what-the-app-does)
- [Project layout](#project-layout)
- [Run the complete app with Docker](#run-the-complete-app-with-docker)
- [Run locally](#run-locally)
- [Configuration](#configuration)
- [Useful URLs and API areas](#useful-urls-and-api-areas)
- [Build and test](#build-and-test)
- [Troubleshooting](#troubleshooting)

## What the app does

- Displays a planning dashboard with parcel maps, metrics, and planning tools.
- Sends suitability, spatial generation, optimization, and assignment explanation requests to the API.
- Supports account registration and login, plus saved map operations backed by PostgreSQL.
- Includes spatial and orchestration agents in the backend.
- Includes zoning retrieval and Copilot integrations. Some generated answers need model credentials; some workflows can return placeholder responses without them.

## Project layout

```text
.
├── backend/                         FastAPI application and Python agents
│   ├── agent/
│   │   ├── environment_agent/       Environmental suitability support
│   │   ├── orchestrator_agent/      Planning workflow coordination
│   │   ├── spatial_agent/           Spatial models, geometry, and optimizer
│   │   └── zoning_agent/            Zoning retrieval and reference PDFs
│   ├── alembic/                     Database migrations
│   ├── routers/                     Auth, orchestration, and saved map routes
│   ├── services/                    Application services and caches
│   ├── tests/                       API and backend tests
│   ├── main.py                      FastAPI app and spatial endpoints
│   └── requirements.txt             Backend runtime dependencies
├── frontend/                        React, TypeScript, and Vite application
│   ├── src/components/              Reusable interface components
│   ├── src/pages/                   Dashboard pages
│   ├── src/utils/                   API, map, and planning helpers
│   ├── public/data/                 Static plan and zoning data
│   └── package.json                 Frontend scripts and dependencies
├── docs/                            Project and workflow reports
├── tests_all/                       Consolidated test copies and variants
├── GeoVision_Final_LaTeX_Project/   Thesis source, figures, and compiled PDF
├── docker-compose.yml               Full local stack definition
└── start_project.sh                 Local frontend and backend launcher
```

`backend/agent/zoning_agent/src/data/` is the app's zoning PDF directory. Duplicate copies of those PDFs that used to sit under the repository-root `agent/` directory were removed. The duplicate planner report under `backend/` was removed; the root copy remains. The root use case diagram stays in place because `docs/main.tex` refers to that filename when the report is built from the repository root.

## Screenshots

The screenshots below show the main GeoVision interfaces. Image files are in the repository's `screenshot/` folder.

### Landing page

![GeoVision landing page](screenshot/landing_page.png)

### Workbench

![GeoVision workbench with planning summary and actions](screenshot/work_bench.png)

### Environmental Agent

![GeoVision Environmental Agent page](screenshot/enviromental_agent_page.png)

### Planning gallery

![GeoVision planning gallery](screenshot/planning_gallery_page.png)

### Zoning assistant

![GeoVision zoning assistant page](screenshot/zoning_assistant_page.png)

## Run the complete app with Docker

Docker Compose is the simplest way to start the frontend, API, PostgreSQL, Redis, and schema migrations together. Install Docker with the Compose plugin, then run this from the repository root:

```bash
docker compose up --build
```

Compose waits for PostgreSQL and Redis, runs Alembic migrations, then starts the API and frontend. The first backend image build installs Python dependencies and prepares its local embedding model, so the initial build can take a while and needs access to the package and model registries.

Open:

- Frontend: <http://localhost:3000>
- API documentation: <http://localhost:8001/docs>
- API health: <http://localhost:8001/health>

Stop the foreground stack with `Ctrl+C`. To stop the containers later, use `docker compose down`. The database and Redis data are kept in Docker volumes. `docker compose down -v` also deletes those volumes and their data.

## Run locally

### Requirements

- Python 3.12 for the backend (the backend Docker image uses Python 3.12).
- Node.js 20 or newer and npm for the frontend.
- PostgreSQL and Redis reachable from the host for backend features that use persistence or cache services.
- `curl` for the combined startup script's health checks.

### Install dependencies

From the repository root:

```bash
python3.12 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
(cd frontend && npm ci)
```

If your shell does not have a `python3.12` command, install Python 3.12 or use the Docker path above. The current backend requirements include geospatial and machine-learning packages, so installation can take several minutes.

### Configure and migrate the database

The backend defaults to PostgreSQL at `localhost:5432` and Redis at `localhost:6379`. Start compatible services and configure the connection environment variables described below. The full Compose setup publishes the app services but does not publish the database or Redis ports to the host, so a local backend process needs its own host-reachable PostgreSQL and Redis services.

After the database is reachable, apply the schema migrations from the backend directory:

```bash
cd backend
.venv/bin/alembic upgrade head
cd ..
```

### Start both development servers

From the repository root:

```bash
./start_project.sh
```

The script starts the API on port 8000 and Vite on port 3000. It writes logs to `/tmp/geovision_backend.log` and `/tmp/geovision_frontend.log`. Press `Ctrl+C` to stop the child servers started by the script.

The script expects `backend/.venv` and `frontend/node_modules` to exist. It does not start PostgreSQL or Redis and does not run database migrations.

### Start each service separately

Backend, from `backend/`:

```bash
.venv/bin/python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Frontend, from `frontend/` in a second terminal:

```bash
npm run dev
```

## Configuration

The backend loads `backend/.env` if it exists. Keep secrets in local environment files and do not commit them. Important variables include:

| Variable | Purpose | Default or example |
| --- | --- | --- |
| `DATABASE_URL` | Full PostgreSQL connection URL | `postgresql://postgres:postgres@localhost:5432/geovision` |
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | PostgreSQL connection pieces used when `DATABASE_URL` is unset | `localhost`, `5432`, `geovision`, `postgres`, `postgres` |
| `REDIS_URL` | Full Redis connection URL | `redis://localhost:6379/0` |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_DB` | Redis connection pieces used when `REDIS_URL` is unset | `localhost`, `6379`, `0` |
| `JWT_SECRET_KEY` | Secret used to sign auth tokens | Required in production; set a private random value locally |
| `CORS_ORIGINS` | Comma-separated allowed browser origins | Local Vite origins are allowed by default |
| `GEOVISION_API_KEY` | Optional API-wide key check | Unset disables the check |
| `OPENAI_API_KEY` | Used by Copilot and zoning answer generation where configured | Optional |
| `GEMINI_API_KEY` | Used by model-backed planning or zoning integrations | Optional |
| `RAG_INGEST_ON_STARTUP` | Ingest zoning PDFs at backend startup | `false` |
| `RAG_PERSIST_DIR` | Override persistent RAG index location | Unset uses the project default |
| `CHROMA_DB_DIR` | ChromaDB directory used by zoning retrieval | `agent/zoning_agent/src/chroma_db` relative to the backend process |
| `SPATIAL_OPTIMIZE_CACHE_TTL_SECONDS` | Spatial optimization cache lifetime | `900` |

The frontend reads `VITE_API_URL` from its Vite environment. `frontend/.env.example` shows the local API URL. In Docker Compose, the frontend uses `http://localhost:8001` from the browser while its Vite proxy routes container-side development requests to the backend service.

## Useful URLs and API areas

The FastAPI docs at `/docs` show the complete current request and response schemas. Main route groups include:

| Area | Example routes |
| --- | --- |
| Health | `GET /health`, `GET /api/health` |
| Authentication | `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/me` |
| Planning orchestration | `POST /orchestrator/plan`, `GET /orchestrator/status/{job_id}`, `GET /orchestrator/result/{job_id}` |
| Saved maps | `/api/saved-maps` |
| Suitability and spatial tools | `/api/predict_suitability`, `/api/spatial/generate`, `/api/spatial/optimize` |
| Zoning and Copilot | `/api/rag/zoning/ask`, `/api/copilot/query` |

For exact endpoints, inspect the generated OpenAPI page because aliases and request models can change as the backend evolves.

## Build and test

Build the frontend production bundle:

```bash
cd frontend
npm run build
```

Run the backend test suite after installing the backend dependencies and pytest:

```bash
cd backend
.venv/bin/pip install pytest
.venv/bin/python -m pytest
```

Some backend integration tests need PostgreSQL, Redis, or configured model services. Pytest configuration is in `backend/pytest.ini`; spatial agent unit tests are also included in its test paths. The separate `tests_all/` directory contains consolidated copies and variants retained from earlier project work.

Validate the Compose file without starting containers:

```bash
docker compose config --quiet
```

## Troubleshooting

### The launcher says the virtual environment is missing

Create the backend environment and install dependencies from the repository root:

```bash
python3.12 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
```

### The launcher says frontend dependencies are missing

```bash
cd frontend
npm ci
```

### A port is already in use

The local launcher uses backend port 8000 and frontend port 3000. Stop the process already using a port or change the corresponding port and proxy settings in `start_project.sh` and `frontend/vite.config.ts`. The launcher no longer force-kills processes it did not start.

### The API starts but a feature cannot connect to PostgreSQL or Redis

Check that the service is running and that `DATABASE_URL` and `REDIS_URL` point to addresses reachable from the backend process. For a local backend, `localhost` refers to the host, not to a separate Docker container.

### A model-backed feature returns placeholder output

Some planning and language-model integrations need their provider keys in the backend environment. Check the backend logs and the corresponding variables in [Configuration](#configuration). The health route only confirms the API process is responding; it does not verify every external service or model integration.

### The frontend build warns about a large chunk

The build currently succeeds but Vite warns that the main JavaScript chunk is over 500 kB after minification. This is a bundle-size warning, not a build failure.

## More documentation

- [Frontend architecture](frontend/ARCHITECTURE.md)
- [Frontend integration guide](frontend/INTEGRATION_GUIDE.md)
- [Zoning agent setup](backend/agent/zoning_agent/README.md)
- [Full-stack endpoint workflow report](docs/full-stack-endpoint-workflow-report.md)
- [Project changelog](CHANGELOG.md)
