# CyberXecure Frontend Architecture

## Overview

A React + TypeScript + Tailwind CSS single-page application that communicates with the FastAPI backend via REST and WebSocket.

## Key Files

```
CyberXecure/frontend/
├── src/
│   ├── components/     # Reusable UI primitives, badges, KPIs, charts
│   ├── contexts/       # AuthContext, ThemeContext, ToastContext, RealtimeContext
│   ├── hooks/          # useApi, useSourceFilter
│   ├── lib/            # api.ts (typed client, auth, downloads, WS URL)
│   │   └── utils.ts    # UTC-safe dates, en-US locale number formatting
│   ├── pages/          # All 10 application pages + NotFound + ErrorBoundary
│   ├── App.tsx         # Router + ErrorBoundary wrapper
│   ├── main.tsx        # Render entry point
│   └── test/           # Vitest test suite (13 passed)
├── index.html          # HTML entry point
├── vite.config.ts      # Dev server + proxy to backend
├── tailwind.config.js  # Tailwind theme configuration
├── tsconfig.json       # TypeScript configuration
└── package.json        # Dependencies and scripts
```

## Core Modules

### API Client (`lib/api.ts`)

- Typed fetch wrapper with automatic auth header injection
- `getStoredToken()` / `storeSession(token, user)` using `localStorage`
- `clearSession()` on 401 or logout
- Download helpers for CSV/PDF reports
- WebSocket URL construction: `ws://127.0.0.1:8000/ws/monitoring?token=<jwt>` (token passed via first-message auth, not query string)

### Number Formatting (`lib/utils.ts`)

- All KPI numbers formatted with `Intl.NumberFormat(..., 'en-US')`
- Fixed `en-US` locale ensures deterministic grouping across machines and tests
- UTC-safe date parsing: `parseDate()` appends `Z` when no timezone exists, to avoid locale-dependent behavior

### Context Providers

- **AuthContext**: Stores JWT token and user info; handles login/logout; protects routes
- **ThemeContext**: Appearance preferences (accent color cycling)
- **ToastContext**: Transient notification system (success, error, warning)
- **RealtimeContext**: WebSocket lifecycle (connect/disconnect/reconnect), monitoring state, packet/threat event handling

### Routing (`App.tsx`)

- React Router with `<Router>` and `<Routes>`
- Public routes: `/login`
- Protected routes require authentication
- Each page component handles its own data fetching

### Pages (10 application pages)

| Path | Component | Key Features |
|------|-----------|-------------|
| `/` | `Overview.tsx` | KPI summary, quick links, monitoring status badge |
| `/monitoring` | `LiveMonitoring.tsx` | Capture controls (simulation only when Npcap absent), realtime feed, scenario selection |
| `/traffic` | `TrafficAnalysis.tsx` | Traffic charts, flow visualization |
| `/threats` | `ThreatDetection.tsx` | Detection overview, category breakdown |
| `/alerts` | `SecurityAlerts.tsx` | Alert list with triage (status change, notes), filter by severity/status |
| `/ip-intelligence` | `IpIntelligence.tsx` | IP lookup, local intelligence, risk score |
| `/incidents` | `IncidentManagement.tsx` | Incident workflow (new→investigating→contained/resolved), transitions, notes |
| `/analytics` | `Analytics.tsx` | Reports summary, CSV/PDF export, time range selector |
| `/scanner` | `NetworkScanner.tsx` | Authorized network scan, private allowlist, one-at-a-time guard |
| `/settings` | `Settings.tsx` | Profile, appearance, detection thresholds, simulation defaults, user management (admin) |

### Error Boundary (`ErrorBoundary.tsx`)

- Catches React rendering errors in child component tree
- Shows fallback UI with "Something went wrong" message
- Provides "Try again" button to retry
- Does not catch errors from event handlers (onClick, onSubmit, etc.)

### NotFound Page

- Renders for any unmatched route
- Provides link back to home

## Test Suite

- **13 Vitest tests** across 2 files (passed):
  - `src/test/utils.test.ts` — 8 tests (date formatting, number locale)
  - `src/test/badges.test.tsx` — 5 tests (IP badge rendering, status badge rendering)
- Run with: `npm test -- --run`
- Tests use `en-US` locale for deterministic number formatting

## Styling

- **Tailwind CSS** with custom theme: dark navy base, cyan accents, purple highlights
- **Lucide React** for all icons
- Responsive layout: sidebar collapses on mobile, top bar persists
- Consistent spacing and typography via Tailwind config

## Build & Production

- Vite dev server proxies `/api` and `/ws` to `http://127.0.0.1:8000`
- `npm run build` produces static assets in `dist/`
- Backend `main.py` serves `dist/` in production via `SPAStaticEndpoint`
- Production build minifies CSS/JS and hashes filenames for cache busting