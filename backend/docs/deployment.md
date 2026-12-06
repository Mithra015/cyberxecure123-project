# CyberXecure Deployment Guide

## Production Checklist

### 1. Change Default Credentials

Before first production run:

```bash
# Edit .env or set these before running seed:
ADMIN_USERNAME=your_admin_name
ADMIN_EMAIL=your@email.com
ADMIN_PASSWORD=StrongPass#1234  # 8+ chars, letter + number
```

The seed script (`app/database/seed.py`) will create the admin account on first run.

### 2. Environment Configuration

Copy `.env.example` to `.env` and adjust:

```
JWT_SECRET_KEY=your-256-bit-secret-key-here
ADMIN_USERNAME=admin
ADMIN_EMAIL=admin@your-domain.com
ADMIN_PASSWORD=ChangeThis#2026
ADMIN_NAME=System Administrator
```

### 3. Database

- SQLite is used for the demo; ensure the `data/` directory is writable
- For production, consider PostgreSQL (not currently supported — file an enhancement request)
- Run `pytest -q` after any DB schema changes to verify integrity

### 4. Backend Service

```bash
cd CyberXecure/backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 443  # or your port
# Or use a production WSGI/ASGI server
```

### 5. Frontend Deployment

```bash
cd CyberXecure/frontend
npm install
npm run build  # produces dist/ with static assets
```

### 6. Production Mode

The backend serves the frontend in production:

```bash
# From CyberXecure/backend directory
uvicorn app.main:app --host 0.0.0.0 --port 443
# The app will serve dist/index.html and dist/assets/ automatically
```

Alternatively, serve the frontend separately:

```bash
# From CyberXecure/frontend directory
npx serve -s dist -l 3000  # or use any static server
# Then ensure the backend API URL matches
```

### 7. HTTPS / TLS

- For production, terminate TLS at a reverse proxy (nginx, Caddy, ALB)
- Ensure the WebSocket upgrade works over WSS
- The frontend Vite config proxies `/api` and `/ws` to the backend URL
- Update proxy target in `vite.config.ts` if backend host/port changes

### 8. Npcap for Live Capture (Windows only)

- Live packet capture requires Npcap installed with the "WinPcap API compatible layer" option
- Without Npcap, `capture_capabilities()` reports live capture unavailable and only simulation mode is offered
- Npcap must be installed with Administrator privileges
- The backend binds to the selected interface; ensure the user has packet capture permissions

### 9. Firewall & Network

- Default binding: `127.0.0.1` (localhost only)
- If exposing beyond localhost, adjust CORS and firewall rules
- Scanner allowlist must include the host's private IP if scanning locally
- Outbound public scanning is blocked by the backend

### 10. Monitoring & Scaling

- SQLite has concurrent-read limitations; consider for low-concurrency demo use only
- Monitoring simulation generates synthetic load; adjust `simulation.intensity` as needed
- Scanner runs in background threads; only one scan at a time
- Rate limiter per IP protects against abuse

### 11. Backup & Recovery

- `data/cyberguard.db` contains all application data
- Regular backups recommended
- On restart, `recover_interrupted_scans()` reclaims orphaned scan records
- Seed data is idempotent — running seed twice does not duplicate records

## Rollback

1. Stop the service
2. Replace `data/cyberguard.db` with previous backup
3. Restart: `uvicorn app.main:app --host 127.0.0.1 --port 8000`
4. Run `pytest -q` to verify consistency