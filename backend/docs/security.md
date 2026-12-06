# CyberXecure Security Model

## Threat Model

CyberXecure is a demonstration SOC platform designed for academic and portfolio use. The security architecture reflects real-world patterns while operating within safe boundaries.

### Data Handling

- **Packet metadata only**: The system stores packet metadata (source IP, destination IP, ports, timestamps, protocol) but never captures payloads, credentials, or tokens
- **No real public scanning**: The network scanner is restricted to private allowlist ranges only (`127.0.0.0/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16`). Public and global targets are rejected before any probe is made.
- **Simulation mode**: All synthetic data is generated server-side with `source_mode="simulation"` permanently labelled at ingestion. No live packets leave the host.
- **Alerts are signals, not confirmations**: Detection indicators are rule-based signals. The UI explicitly states: "Alert status reflects analyst action, not attack confirmation."

### Authentication & Authorization

| Role | Capabilities |
|------|-------------|
| **Viewer** | Read-only: dashboards, alerts list, IP intel, scanner results (read-only). Cannot modify data, start monitoring, or manage users. |
| **Security Analyst** | Can operate monitoring (simulation), acknowledge/investigate alerts, create/transition incidents, run authorized scanner (own/allowlisted targets only), access AI assistant, list users. |
| **Administrator** | Full access: create/disable users, change roles/active state, edit all settings, start/stop live monitoring (requires Npcap/Administrator on Windows), all analyst capabilities plus user management. |

### Password Policy

- Minimum 8 characters
- At least 1 letter and 1 number
- Visitor/public registration creates Viewer accounts only
- Admin password set via `ADMIN_PASSWORD` env var, validated on seed

### Scanner Security

- **Allowlist**: `127.0.0.0/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16`
- **Rejection**: Public, global, and non-allowlisted ranges are rejected before probing
- **Authorization**: Scans require `authorized_confirmed` flag set to `true`
- **Single scan guard**: Only one scan may run at a time; interrupted scans are reclaimed on service restart
- **Python TCP fallback**: When Nmap is not installed (default), a bounded Python TCP connect scanner is used
- **Rate limiting**: Server-side rate limiting protects the host

### WebSocket Security

- Authentication via first message: `{"type":"auth","token":"<jwt>"}`
- Unauthenticated connections are rejected
- Broadcast messages are JSON-serialized (all datetimes converted to ISO strings)
- Client registry is thread-safe with lock protection

### Deployment Safety

- Default admin credentials: `admin` / `CyberGuard#2026` — **must be changed before any production deployment**
- JWT secret generated at first run, stored in `.env`, never printed or exposed in logs
- Live capture requires Npcap on Windows; without Npcap, only simulation is available
- All services bind to `127.0.0.1` by default for the demo; adjust cautiously for production
- No outbound network scanning of public addresses; all scanner targets must be owned or have written permission

### Data Privacy

- Email addresses stored lowercased and trimmed
- No credential or token payloads are captured or stored
- Incident notes should not contain passwords, tokens, or real payload data
- The system explicitly labels: "Do not paste credentials, tokens or payload contents into notes"