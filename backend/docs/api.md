# CyberXecure API Reference

## Base URL

`http://127.0.0.1:8000/api/`

## Authentication

### JWT (REST)

- Obtain token via `POST /api/auth/login` with `username` and `password`
- Include `Authorization: Bearer <token>` header on all subsequent requests
- Tokens signed with `JWT_SECRET_KEY` from `.env`

### WebSocket

- Connect to `ws://127.0.0.1:8000/ws/monitoring`
- Authenticate with first message: `{"type":"auth","token":"<jwt>"}`
- After authentication, receive `connected` event
- Subsequent events: `packet`, `threat`, `alert`, `traffic_stats`, `monitoring_status`, `pong`

### Role Hierarchy

- **Viewer**: Read-only endpoints listed below
- **Analyst**: All viewer endpoints plus: monitoring control, alert operations, incident management, scanner, AI
- **Admin**: All analyst endpoints plus: user creation, role changes, active state edits, all settings

## Endpoints

### Health

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/health` | Public | Health check |

### Auth

| Method | Endpoint | Auth | Body | Response |
|--------|----------|------|------|----------|
| POST | `/auth/login` | Public | `{username, password}` | `{access_token, token_type, expires_in, user}` |
| POST | `/auth/register` | Public | `{username, email, full_name, password}` | `{access_token, user}` |
| GET | `/auth/me` | Bearer | — | `{user: UserOut}` |

### Monitoring

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/monitoring` | Bearer | HTML monitoring page |
| GET | `/api/monitoring/status` | Bearer | `{running, started_at, packets_captured, capture_mode}` |
| GET | `/api/monitoring/packets` | Bearer | `{items, total, limit, offset}` |
| GET | `/api/monitoring/interfaces` | Bearer | `{interfaces}` |
| POST | `/api/monitoring/start` | Bearer | `{mode, scenario, intensity}` |
| POST | `/api/monitoring/stop` | Bearer | — |

### Alerts

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/alerts` | Bearer | `{items, total, limit, offset, search, severity, status}` |
| GET | `/api/alerts/statistics` | Bearer | `{by_severity, by_status, by_source}` |
| GET | `/api/alerts/{id}` | Bearer | Alert detail |
| PATCH | `/api/alerts/{id}` | Bearer | `{status}` — update status |
| POST | `/api/alerts/{id}/notes` | Bearer | `{note}` — add activity note |

### Incidents

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/incidents` | Bearer | `{items, total, limit, offset, source}` |
| POST | `/api/incidents` | Bearer | `{title, severity, linked_alert, description}` — create |
| GET | `/api/incidents/{id}` | Bearer | Incident detail |
| PATCH | `/api/incidents/{id}` | Bearer | `{status}` — transition status |
| POST | `/api/incidents/{id}/notes` | Bearer | `{note}` — add activity note |

### IP Intelligence

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/ip/{address}` | Public | `{address, risk, classification, observed_events, ...}` |
| GET | `/api/intelligence/by-indicator/{indicator_id}` | Bearer | IP intel from indicator |

### Scanner

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/scanner/results` | Bearer | `{items, total, limit, offset}` |
| POST | `/api/scanner/start` | Bearer | `{target, scan_type, authorized_confirmed}` — start scan |
| POST | `/api/scanner/stop` | Bearer | — — stop active scan |

### Settings

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/settings` | Any | `{values: Record<string,string>}` |
| PATCH | `/api/settings` | Admin | `{values: Record<string,string>}` — update |
| GET | `/api/settings/application` | Any | `{key, value, category, description}` |

### Dashboard

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/dashboard/summary` | Bearer | `{metrics}` |
| GET | `/api/dashboard/traffic` | Bearer | `{packets, flow}` |
| GET | `/api/dashboard/threats` | Bearer | `{threats}` |

### Reports

| Method | Endpoint | Auth | Query | Description |
|--------|----------|------|-------|-------------|
| GET | `/api/reports/summary` | Bearer | `minutes`, `source` | KPI summary |
| GET | `/api/reports/export` | Bearer | `format=csv|pdf`, `minutes`, `source` | Download report |

### Users (Admin only)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/users` | Admin | `{items}` — list all users |
| POST | `/api/users` | Admin | `{username, email, full_name, password, role}` — create user |
| PATCH | `/api/users/{user_id}/role` | Admin | `{role}` — change role |
| PATCH | `/api/users/{user_id}/active` | Admin | `{is_active}` — toggle active |

### Threats

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/threats` | Bearer | `{items, total, limit, offset}` |
| GET | `/api/threats/statistics` | Bearer | `{by_severity, by_status, by_source}` |

### Traffic

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/traffic/analysis` | Bearer | `{analysis}` — traffic analysis for window |

## Error Responses

- `401` — missing/invalid authentication
- `403` — insufficient role permissions
- `404` — resource not found
- `409` — conflict (username/email already exists)
- `422` — validation error (e.g., invalid email format, password policy)
- `429` — rate limit exceeded

All error responses include `detail` field with human-readable message.