# CyberXecure - SOC Platform

A complete Security Operations Center platform for real-time cyber threat detection, monitoring, alerts, analytics and reporting.

## Architecture

- **Frontend**: React + TypeScript + Tailwind CSS (Vite)
- **Backend**: FastAPI + Python + SQLAlchemy + SQLite
- **Real-time**: WebSocket authenticated sessions
- **Styling**: Dark navy/cyan/purple SOC theme, responsive layout

## Pages

| Page | Path |
|------|------|
| Overview | `/` |
| Live Network Monitoring | `/monitoring` |
| Traffic Analysis | `/traffic` |
| Threat Detection | `/threats` |
| Security Alerts | `/alerts` |
| IP Intelligence | `/ip-intelligence` |
| Incident Management | `/incidents` |
| Analytics & Reports | `/analytics` |
| Network Scanner | `/scanner` |
| Settings | `/settings` |

## Authentication

- **Default admin**: `admin` / `CyberGuard#2026`
- **Default analyst**: `qa.analyst` / `AnalystDemo#2026` (role: analyst)
- **Default viewer**: `qa.viewer` / `ViewerDemo#2026` (role: viewer)
- Public registration creates Viewer accounts
- Admin can create users and change roles

## Security

- Scanner restricted to private allowlist: `127.0.0.0/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16`
- Public and global targets rejected
- No payload/credential capture
- Indicators are rule-based signals, not confirmed attacks
- JWT for REST; WebSocket uses first-message `{"type":"auth","token":"..."}` auth

## Running

```bash
# From the CyberXecure directory
cd backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# In a second terminal, from the CyberXecure directory:
cd frontend
npm install
npm run dev
```

## Deployment

See `backend/README.md` and `frontend/README.md` for detailed instructions.

## Notes

- Live packet capture requires Npcap (Windows only). Without Npcap, simulation mode is available.
- All datetimes are naive UTC; frontend appends `Z` for ISO serialization.
- Number formatting uses `en-US` locale for deterministic grouping across machines.
- Reports support CSV and PDF export.
- PDF generation uses ReportLab; CSV uses standard encoding.