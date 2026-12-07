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

### First-time setup (from the CyberXecure root)

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
cd frontend
npm install
cd ..
copy backend\.env.example backend\.env   # then set a real JWT_SECRET
```

### Start both servers (two terminals, from the CyberXecure root)

```powershell
# Terminal 1 - backend on http://127.0.0.1:8000
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --reload-dir backend --host 127.0.0.1 --port 8000
```

```powershell
# Terminal 2 - frontend on http://127.0.0.1:5173
cd frontend
npm run dev
```

Open http://127.0.0.1:5173 and sign in. The Vite dev server proxies `/api` and `/ws`
to `http://127.0.0.1:8000`; set `VITE_API_TARGET` in `frontend/.env` to change that.

### Production-style preview

```powershell
cd frontend
npm run build     # writes frontend/dist
npm run preview   # http://127.0.0.1:4173, also proxies /api and /ws
```

The backend also serves `frontend/dist` directly on port 8000 when the build exists.

### Deploying the frontend to Vercel

The frontend is a Vite single-page app in `frontend/`. When importing the repo
into Vercel, use:

- **Root Directory:** `frontend`
- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Install Command:** `npm install`

`frontend/vercel.json` adds the SPA rewrite, so refreshing or opening a React
Router page such as `/login` or `/settings` serves `index.html` instead of
Vercel's "This page could not be found." 404. It also proxies `/api/*` to the
deployed backend, which means sign-in keeps working even for a browser that
still has an older bundle cached.

**Important:** the rewrite only takes effect after a new deployment. After
changing `vercel.json`, project settings or environment variables, open
**Deployments → … → Redeploy** (or push a commit) and wait for the new build.

If the project's **Root Directory** is left at the repository root instead of
`frontend`, Vercel does not read `frontend/vercel.json`. The repository-root
`vercel.json` provides the same rewrite for that setup; its Build Command and
Output Directory must already point at the frontend (`npm run build` in
`frontend`, output `dist`).

The backend is **not** deployed by Vercel. It runs separately at
`https://cyberxecure-api-mithra015.onrender.com`. A production build calls the
site's own `/api` first and falls back to that backend origin, so it works with
or without the Vercel proxy. An explicit `VITE_API_BASE_URL` overrides the
fallback (values pointing at a `*.vercel.app` host are ignored, since the API is
never served from Vercel). Set these Vercel environment variables only to
override the default, then redeploy:

- `VITE_API_BASE_URL` — optional backend origin override
- `VITE_WS_URL` — optional; defaults to `VITE_API_BASE_URL` over `ws(s)`

The Vercel origin must be present in the backend's `CORS_ORIGINS`
(e.g. `https://cyberxecure.vercel.app`). The deployed backend already allows
that origin. Both `vercel.json` files also proxy `/api/*` to that backend, so
even a cached or older build that calls `/api` on the Vercel domain can sign in.
WebSocket connections go straight to the backend, so add any other frontend
domain (for example a second Vercel project) to `CORS_ORIGINS` as well.

If sign-in shows Vercel's "NOT_FOUND" page, the deployment is neither proxying
`/api/*` nor calling the backend. Check that the Vercel project deploys a
repository containing these `vercel.json` files and the fixed
`frontend/src/lib/api.ts` (branch `main`, Root Directory `frontend`), then
redeploy. A project deployed from an older source or a one-off CLI upload does
not pick up these changes.

### Troubleshooting

- `ModuleNotFoundError: No module named 'app'` means uvicorn was started from the
  wrong directory. Run the backend command above from the CyberXecure root, or
  `cd backend` and use `..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload`.
- `Cannot reach the CyberXecure API` means the backend is not answering on port 8000.
  Verify with `http://127.0.0.1:8000/api/health`, then check the backend terminal for errors.
- `Port 8000 is already in use` means another uvicorn is still running. Stop it
  (`Get-NetTCPConnection -LocalPort 8000 | Select-Object OwningProcess`) and restart.

## Deployment

See `backend/README.md` and `frontend/README.md` for detailed instructions.

## Notes

- Live packet capture requires Npcap (Windows only). Without Npcap, simulation mode is available.
- All datetimes are naive UTC; frontend appends `Z` for ISO serialization.
- Number formatting uses `en-US` locale for deterministic grouping across machines.
- Reports support CSV and PDF export.
- PDF generation uses ReportLab; CSV uses standard encoding.