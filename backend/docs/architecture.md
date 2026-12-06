# CyberXecure Backend Architecture

## Overview

A Full-Stack SOC (Security Operations Center) platform consisting of:

- **FastAPI** backend (Python) providing REST, authenticated WebSockets, and static serving
- **React + TypeScript** frontend with Tailwind CSS and Recharts
- **SQLite** database via SQLAlchemy ORM
- Real-time communication via authenticated WebSocket connections

## Directory Structure

```
CyberXecure/backend/
├── app/              # Source code
│   ├── api/          # FastAPI route modules
│   ├── core/         # Config, security, time utilities
│   ├── database/     # Models, seed, session management
│   ├── detection/    # Detection engine
│   ├── models/       # SQLAlchemy models
│   ├── services/     # Business logic (monitoring, scanner, reports, etc.)
│   ├── serializers/  # JSON serializers for WebSocket frames
│   └── websocket/    # WebSocket manager and route
├── data/             # SQLite database (cyberguard.db)
├── tests/            # pytest test suite (23 passing)
├── .env              # Environment variables (JWT secret, admin creds)
├── requirements.txt  # Python dependencies
└── main.py           # App entry point, lifespan, router inclusion
```

## Key Components

### App Main (`app/main.py`)

- FastAPI application with lifespan startup/shutdown
- Routers included: auth, monitoring, alerts, incidents, IP intel, scanner, settings, dashboard, users, threats, traffic, reports, WS
- Serves frontend `dist/` in production via `SPAStaticEndpoint`
- Starts monitoring manager on startup

### Monitoring Manager (`app/services/monitoring.py`)

- Simulation engine with 5 scenarios: `port_scan`, `dns_anomaly`, `brute_force`, `traffic_spike`, `suspicious_connection`
- `mixed` and `normal` scenarios also supported
- `started_at` emitted as ISO string for JSON serialization safety
- `capture_capabilities()` reports live capture unavailable when Npcap absent

### Detection Engine (`app/detection/engine.py`)

- Rule-based detection from packet indicators
- Window-pruning optimization (fixed bugs during testing)
- Detection categories: Port Scanning, SYN Flood, Brute Force, DNS Anomaly, Unusual Traffic, Unusual Connection Attempts, Suspicious IP Activity
- Thresholds configurable via `app/settings` table

### WebSocket (`app/websocket/manager.py`)

- Thread-safe client registry
- Broadcast mechanism for real-time packet/threat/alert events
- `monitoring_status` frames include `started_at` as ISO string

### Auth & Security (`app/core/security.py`)

- Password validation policy (min 8 chars, at least 1 letter + 1 number)
- Password hashing with bcrypt
- JWT token creation and verification
- Role-based access: Viewer < Analyst < Admin
- Rate limiter per client IP

### Serializers (`app/services/serializers.py`)

- JSON-mode serializers for packet, threat, alert, incident
- All `datetime` fields converted to ISO strings before `send_json()`
- Fixes the `TypeError: Object of type datetime is not JSON serializable` bug

### Settings Service (`app/services/settings_service.py`)

- Persistent key-value store via `SystemSetting` model
- Categories: `monitoring`, `detection`, `simulation`, `alerts`, `app`, `general`
- Readable by any user; writable by admin only

## API Design

- All endpoints under `/api/...`
- JWT auth via `Authorization: Bearer <token>` header
- WebSocket auth via first message `{"type":"auth","token":"..."}`
- Role-based access controlled by dependency injection (`AdminUser`, `AnalystUser`, `ViewerUser`)
- PATCH for status updates; GET for read operations
- Reports: `GET /api/reports/summary?minutes=&source=` and `GET /api/reports/export?format=csv|pdf&minutes=&source=`

## Database Models

Core models in `app/models/`:

- `User` — account with username, email, role, is_active
- `SystemSetting` — key-value configuration
- `NetworkScan` — scanner job records
- `Packet` — captured packet metadata
- `Indicator` — detection rule triggers
- `Alert` — generated alert from indicator
- `Incident` — escalated alert into response workflow

## Deployment

1. Create venv and install deps: `python -m venv .venv && pip install -r requirements.txt`
2. Ensure SQLite writer access at `data/cyberguard.db`
3. Run: `uvicorn app.main:app --host 127.0.0.1 --port 8000`
4. Frontend: `cd ../frontend && npm install && npm run dev`
5. Production: build frontend (`npm run build`), uvicorn serves `dist/` statically

## Environment Variables

See `.env.example` for defaults. Key vars:

- `JWT_SECRET_KEY` — generated at first run, never expose
- `ADMIN_PASSWORD` — must satisfy policy (8 chars, letter + number)
- `ADMIN_USERNAME` — default `admin`
- `ADMIN_EMAIL` — default `admin@cyberxecure.local`