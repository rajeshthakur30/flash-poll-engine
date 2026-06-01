# ⚡ Flash-Poll Engine

A production-ready real-time polling application built with **React + Go (Gin) + PostgreSQL**.

---

## 📁 Project Structure

```
flash-poll-engine/
├── backend/
│   ├── cmd/server/main.go          # Application entry point
│   ├── config/config.go            # Environment config loader
│   ├── internal/
│   │   ├── database/database.go    # DB pool + migrations runner
│   │   ├── handlers/poll_handler.go# HTTP handlers (Gin)
│   │   ├── middleware/logger.go    # Request logger middleware
│   │   ├── models/models.go        # Domain types + DTOs
│   │   └── repository/             # Data-access layer
│   │       └── poll_repository.go
│   ├── migrations/
│   │   ├── 001_init.up.sql         # Schema creation
│   │   └── 001_init.down.sql       # Schema rollback
│   ├── go.mod
│   ├── Dockerfile
│   └── .env.example
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── CreatePollModal.jsx  # New poll form
│   │   │   ├── PollCard.jsx         # Poll display + voting
│   │   │   └── StateComponents.jsx  # Loading / Error / Empty states
│   │   ├── hooks/usePolls.js        # State management hook
│   │   ├── services/api.js          # HTTP service layer
│   │   ├── types/index.js           # Constants & enums
│   │   ├── App.jsx                  # Root component
│   │   ├── index.css                # Design system
│   │   └── main.jsx                 # React entry point
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   ├── Dockerfile
│   └── nginx.conf
│
├── docker-compose.yml
└── README.md
```

---

## 🚀 Quick Start

### Option A: Docker Compose (Recommended)

```bash
git clone <repo-url>
cd flash-poll-engine
docker-compose up --build
```

- Frontend: http://localhost:80
- API:      http://localhost:8080
- DB:       localhost:5432

---

### Option B: Manual Setup

#### Prerequisites
- Go 1.22+
- Node.js 20+
- PostgreSQL 15+

#### 1. Database

```sql
CREATE DATABASE flashpoll;
```

#### 2. Backend

```bash
cd backend
cp .env.example .env          # Edit with your DB credentials
go mod tidy
go run ./cmd/server
```

Server starts on **:8080** and auto-runs migrations.

#### 3. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Dev server starts on **:3000** (Vite proxies `/api` → `:8080`).

---

## 🔌 API Reference

### Base URL: `http://localhost:8080/api`

---

### GET /polls

Returns all polls with options and vote percentages.

**Response 200**
```json
{
  "success": true,
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "question": "Best programming language?",
      "category": "technology",
      "created_at": "2025-06-01T10:00:00Z",
      "options": [
        {
          "id": "550e8400-e29b-41d4-a716-446655440001",
          "poll_id": "550e8400-e29b-41d4-a716-446655440000",
          "option_text": "Go",
          "vote_count": 42,
          "percentage": 70.0
        },
        {
          "id": "550e8400-e29b-41d4-a716-446655440002",
          "poll_id": "550e8400-e29b-41d4-a716-446655440000",
          "option_text": "Rust",
          "vote_count": 18,
          "percentage": 30.0
        }
      ]
    }
  ]
}
```

---

### POST /polls

Creates a new poll.

**Request Body**
```json
{
  "question": "Best programming language?",
  "category": "technology",
  "options": ["Go", "Rust", "Python", "TypeScript"]
}
```

**Validation rules:**
- `question`: 5–500 characters, required
- `category`: one of `technology | sports | politics | entertainment | science | education | health | business | other`
- `options`: 2–10 items, each 1–255 characters

**Response 201**
```json
{
  "success": true,
  "message": "Poll created successfully",
  "data": { ...poll }
}
```

---

### PATCH /polls/:id/vote

Records a vote for a specific option.

**Request Body**
```json
{
  "option_id": "550e8400-e29b-41d4-a716-446655440001"
}
```

**Response 200**
```json
{
  "success": true,
  "message": "Vote recorded successfully",
  "data": { ...updated_poll }
}
```

---

### DELETE /polls/:id

Deletes a poll and all its options (cascade).

**Response 200**
```json
{
  "success": true,
  "message": "Poll deleted successfully"
}
```

---

### GET /health

Health check endpoint.

**Response 200**
```json
{ "status": "ok", "service": "flash-poll-engine" }
```

---

## ⚙️ Environment Variables

### Backend

| Variable      | Default    | Description                |
|---------------|------------|----------------------------|
| `DB_HOST`     | localhost  | PostgreSQL host             |
| `DB_PORT`     | 5432       | PostgreSQL port             |
| `DB_USER`     | postgres   | Database user               |
| `DB_PASSWORD` | postgres   | Database password           |
| `DB_NAME`     | flashpoll  | Database name               |
| `DB_SSLMODE`  | disable    | SSL mode                    |
| `SERVER_PORT` | 8080       | HTTP server port            |
| `GIN_MODE`    | debug      | `debug` or `release`        |

### Frontend

| Variable          | Default               | Description          |
|-------------------|-----------------------|----------------------|
| `VITE_API_BASE_URL` | http://localhost:8080 | Backend API base URL |

---

## 🗃️ Database Schema

```sql
CREATE TYPE poll_category AS ENUM (
  'technology','sports','politics','entertainment',
  'science','education','health','business','other'
);

CREATE TABLE polls (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  question   VARCHAR(500) NOT NULL,
  category   poll_category NOT NULL DEFAULT 'other',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE options (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  poll_id     UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  option_text VARCHAR(255) NOT NULL,
  vote_count  INTEGER NOT NULL DEFAULT 0
);
```

---

## ✨ Features

| Feature | Implementation |
|---------|---------------|
| Create poll | POST /api/polls with question, category, 2–10 options |
| List polls | GET /api/polls – all polls + options |
| Vote | PATCH /api/polls/:id/vote – atomic `UPDATE … vote_count + 1` |
| Real-time update | State replaced in-memory after vote – no page reload |
| Percentage bars | Computed from vote counts after each vote |
| Delete poll | DELETE /api/polls/:id – cascades to options |
| Search & filter | Client-side by keyword + category |
| Loading states | Spinner + per-button disabled state |
| Error handling | Toast-style error display with retry |
| Migrations | golang-migrate file-based migrations |
| CORS | Configured for dev + prod origins |
| Docker | Multi-stage build for both services |

---

## 🧪 Sample curl Requests

```bash
# List polls
curl http://localhost:8080/api/polls

# Create poll
curl -X POST http://localhost:8080/api/polls \
  -H "Content-Type: application/json" \
  -d '{"question":"Tabs or spaces?","category":"technology","options":["Tabs","Spaces","Both"]}'

# Vote
curl -X PATCH http://localhost:8080/api/polls/<poll-id>/vote \
  -H "Content-Type: application/json" \
  -d '{"option_id":"<option-id>"}'

# Delete
curl -X DELETE http://localhost:8080/api/polls/<poll-id>
```

---

## 🏗️ Architecture Notes

- **Clean architecture**: handlers → repository; no business logic in transport layer
- **Atomic votes**: single `UPDATE … + 1` with no read-modify-write race condition
- **Cascade delete**: PostgreSQL `ON DELETE CASCADE` handles option cleanup
- **Percentages**: computed in Go after each DB read, never stored
- **Connection pooling**: `pgxpool` manages the PostgreSQL connection pool
- **Migrations**: `golang-migrate` runs on startup; idempotent via `ErrNoChange`

---

## 🔁 Real-time Updates (Server-Sent Events)

This project implements a lightweight Server-Sent Events (SSE) broadcaster so clients receive immediate poll updates without polling.

- SSE endpoint: `GET /api/stream` — returns an `text/event-stream` feeding JSON-encoded `Poll` objects when votes occur.

Client behavior (already wired in the React app):

```js
// in frontend/src/hooks/usePolls.js
const es = new EventSource('/api/stream')
es.onmessage = (evt) => {
  const updatedPoll = JSON.parse(evt.data)
  // update local state with updatedPoll
}
```

Notes:
- SSE is simple and works well for low to medium client counts. For larger deployments, consider WebSockets or a message broker.
- If you run the app behind a reverse proxy (Nginx), ensure it supports proxying `text/event-stream` and does not buffer responses.

---

## ✅ Completed: what's done for the challenge

- Full CRUD for polls and options with validation and database constraints.
- Atomic vote handling (`UPDATE options SET vote_count = vote_count + 1`).
- Real-time UI updates via SSE and client subscription in `frontend`.
- Production-ready frontend build (`npm run build`) and preview server (`npm run preview`).

---

## 🧭 Next steps (if you want me to continue)

- Add authentication and per-user vote restrictions.
- Replace SSE with WebSockets for bi-directional events.
- Add automated integration tests that spin up Postgres using Testcontainers.

---

## 🧪 Interaction & Analytics — Notes for running and testing

To satisfy the challenge requirement that votes are persisted in a database, run the Go backend (PostgreSQL) described in the Manual Setup section. The Go backend uses PostgreSQL and runs migrations on startup — votes recorded there are durable and shareable between clients.

If you only need a quick frontend-only test (no Postgres), the `mock-backend/` service provides the same API surface (including SSE) and stores data durably in `mock-backend/db.json` so votes persist across restarts. The mock backend runs by default on port **5001** in this workspace.

How to test voting and real-time feedback:

- Option A (full stack, persistent): start PostgreSQL and the Go backend (recommended)

```bash
cd backend
cp .env.example .env    # set DB creds to point at your Postgres
go mod tidy
go run ./cmd/server     # runs on :8080 and auto-runs migrations
```

Then start the frontend dev server (or preview) and open two browser windows. Voting in one should update the other immediately via the SSE endpoint at `/api/stream` and votes will be stored in PostgreSQL.

-- Option B (quick frontend testing): start the mock backend (file-backed persistence)

```bash
cd mock-backend
npm install
# Start (use PORT env to override, default used here is 5001)
PORT=5001 npm start

# In frontend dev, set API base to mock backend
export VITE_API_BASE_URL=http://localhost:5001
npm run dev
```

Notes:
- Do not use LocalStorage — votes are persisted on the server only when using the Go backend.
- The UI shows percentage breakdowns calculated from server-provided counts; the frontend does not compute authoritative state.
- To switch the frontend between the Go backend (Postgres) and the mock backend, set `VITE_API_BASE_URL` accordingly or rely on the Vite proxy (default proxies `/api` → `http://localhost:8080`).


