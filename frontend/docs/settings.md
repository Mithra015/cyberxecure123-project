# CyberXecure Frontend Settings

## Appearance

- **Cycle accent colour**: Changes the primary accent color across the UI
- **Default theme**: Dark navy base with cyan/purple accents (configurable via CSS variables)

## Detection Thresholds

Adjust the rule-based detection sensitivity. These values are stored server-side and propagated to the UI:

| Setting | Description | Default |
|---------|-------------|---------|
| Attempts before indicator | Brute-force observation window in seconds | 60 |
| Brute force window (seconds) | Brute-force observation window | 60 |
| Duplicate detection cooldown | Duplicate detection cooldown in seconds | 60 |
| DNS queries before indicator | DNS queries before an anomaly indicator | 40 |
| DNS anomaly window (seconds) | DNS anomaly observation window | 60 |
| Unique ports before indicator | Ports before a scan indicator | 15 |
| Port scan window (seconds) | Port scan observation window | 60 |
| DNS threshold | DNS queries before an anomaly indicator | 40 |
| SYN packets before indicator | SYN packets before an indicator | 100 |
| SYN flood window (seconds) | SYN flood observation window | 10 |
| Packets before spike indicator | Packets in window for a spike | 500 |
| Traffic spike window (seconds) | Traffic spike observation window | 10 |
| Detections before IP escalation | Detections before IP escalation | 3 |
| Prompt on high-priority alerts | Show notification for high/critical alerts | true |

## Simulation Defaults

| Setting | Description | Default |
|---------|-------------|---------|
| Default simulation scenario | Mixed activity, port_scan, dns_anomaly, brute_force, traffic_spike, normal | Mixed activity |
| Default simulation intensity | Low, Medium, High | Medium |

## User Management (Admin only)

### Account Roles

- **Administrator**: Full configuration access — can create/disable users, change roles, edit all settings
- **Security Analyst**: Operational response access — monitoring, alerts, incidents, scanner, AI
- **Viewer**: Read-only access — dashboards, alerts list, IP intel (no modifications)

### Actions Available to Admin

| Action | Endpoint | Description |
|--------|----------|-------------|
| Create user | `POST /api/users` | `{username, email, full_name, password, role}` — new account with specified role |
| Change role | `PATCH /api/users/{user_id}/role` | `{role}` — promote/demote (cannot demote own account below 1 admin) |
| Toggle active | `PATCH /api/users/{user_id}/active` | `{is_active}` — lock/unlock account |
| Refresh users list | `GET /api/users` | Refresh the user directory view |

### Confirmation Policy

Every new user receives a checkbox confirmation:

"I confirm this person is authorized to access CyberXecure and understand the acceptable-use policy."

### Viewer Account Creation

- Public registration creates Viewer accounts via the `Register` page
- Username: lowercase letters, numbers, dot, dash, underscore (3-50 chars)
- Email: validated format (local .tld accepted as identifier only)
- Password: minimum 8 chars, letter + number policy
- Role: always Viewer

### Username Normalization

All usernames are lowercased and trimmed on creation and login.

### Own Account Protection

- Admin cannot demote their own account below `admin` role
- Admin cannot deactivate their own account
- At least one active administrator must always exist