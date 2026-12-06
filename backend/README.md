# CyberXecure Backend

FastAPI-based backend for the CyberXecure SOC platform.

## Quick Start

```bash
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

## Development

- **Source**: `app/` directory
- **Tests**: `tests/` directory (23 passing pytest suite)
- **Database**: SQLite at `data/cyberguard.db`
- **Migrations**: Manual seeding via `app/database/seed.py`

## API Endpoints

### Auth

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | Login with username/password |
| POST | `/api/auth/register` | Register new account (Viewer role) |
| GET | `/api/auth/me` | Get current user info |

### Monitoring

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/monitoring/status` | Monitoring status |
| GET | `/api/monitoring/packets` | Captured packets |
| GET | `/api/monitoring/interfaces` | Available interfaces |
| POST | `/api/monitoring/start` | Start monitoring (simulation or live) |
| POST | `/api/monitoring/stop` | Stop monitoring |

### Alerts

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/alerts` | List alerts |
| GET | `/api/alerts/statistics` | Alert statistics |
| GET | `/api/alerts/{id}` | Get alert detail |
| PATCH | `/api/alerts/{id}` | Update alert status |

### Incidents

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/incidents` | List incidents |
| POST | `/api/incidents` | Create incident |
| GET | `/api/incidents/{id}` | Get incident detail |
| PATCH | `/api/incidents/{id}` | Update incident |

### IP Intelligence

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/ip/{address}` | IP intelligence lookup |

### Scanner

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/scanner/results` | Scan results |
| POST | `/api/scanner/start` | Start authorized scan |

### Settings

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/settings` | Get all settings |
| PATCH | `/api/settings` | Update settings (admin only) |
| GET | `/api/settings/application` | Get application settings |

### Dashboard

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/dashboard/summary` | Dashboard summary |
| GET | `/api/dashboard/traffic` | Traffic data |
| GET | `/api/dashboard/threats` | Threat data |

## Security

- JWT authentication for REST API
- WebSocket authenticated via first message `{"type":"auth","token":"..."}`
- Role-based access control: Viewer < Analyst < Admin
- Scanner restricted to private network allowlist
- Admin password must contain at least 8 characters, a letter and a number
- Default admin credentials: `admin` / `CyberGuard#2026` — **change them before production use**

## Testing

```bash
pytest -q
# All 23 tests pass
```

## Documentation

- `docs/` — architecture, security, API and deployment docs
- `scripts/` — maintenance and automation scripts