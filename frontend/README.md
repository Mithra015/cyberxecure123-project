# CyberXecure Frontend

React + TypeScript + Tailwind CSS frontend for the CyberXecure SOC platform.

## Quick Start

```bash
cd CyberXecure/frontend
npm install
npm run dev
# Open http://127.0.0.1:5173
```

The frontend proxies `/api` and `/ws` to `http://127.0.0.1:8000`.

## Available Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start dev server (Vite, proxies to backend) |
| `npm run build` | Build for production |
| `npm run test` | Run Vitest test suite |
| `npm run lint` | Run ESLint |

## Test Suite

- **13 tests passed** across 2 test files:
  - `src/test/utils.test.ts` — 8 tests (UTC dates, locale formatting)
  - `src/test/badges.test.tsx` — 5 tests (IP badge rendering)

Run with: `npm test -- --run`

## Pages

| Page | Path |
|------|------|
| Login | `/login` |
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

## Architecture

- **Context providers**: Auth, Theme, Toast, Realtime
- **Custom hooks**: `useApi`, `useSourceFilter`
- **Typed API client**: `lib/api.ts` with auth storage, downloads, WebSocket URL
- **Utilities**: `lib/utils.ts` (UTC-safe dates, `en-US` locale number formatting)
- **UI components**: Shared primitives, badges, KPIs, charts (Recharts)
- **Routing**: React Router with `navigate`, `useNavigate`
- **Error boundary**: `ErrorBoundary` with fallback UI
- **Loading/error/empty states** on all pages

## Browser Compatibility

- Dark navy/cyan/purple SOC theme
- Responsive sidebar/top bar layout
- Lucide React icons
- Recharts for KPIs and time-series charts

## Build Notes

- Production build serves static from `backend/app/static/`
- `main.py` in backend serves `dist/index.html` and `dist/assets/`
- Vite config proxies `/api` and `/ws` to `http://127.0.0.1:8000`