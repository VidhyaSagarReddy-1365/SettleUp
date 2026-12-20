# SettleUp Frontend

Framework-free HTML5, CSS3, and ES-module JavaScript frontend for **SettleUp** (shared expense tracking & settlement app). Works standalone with a stateful mock API adapter or directly against the Spring Boot REST backend.

---

## Quick Start

Serve `frontend/` on port **5500** so origins match the backend CORS config (`http://localhost:5500`).

### Option 1: VS Code Live Server
1. Open the repository in VS Code.
2. Right-click `frontend/index.html` → **Open with Live Server**.
3. Ensure the server port is `5500`.

### Option 2: Python HTTP Server
```bash
cd frontend
python3 -m http.server 5500
```
Then open <http://localhost:5500/index.html>.

---

## Testing in Mock Mode (Default)

`frontend/js/config.js` ships with `USE_MOCK_API: true`.  
State is seeded from `frontend/mock/*.json` and persisted in `localStorage` under `settleup_mock_db_v1`.

### Demo Credentials
- **Email:** `aarav@settleup.in`
- **Password:** `password123`
- Other sample users (useful for testing invitations): `priya@settleup.in`, `rohan@settleup.in`, `ananya@settleup.in`, `vikram@settleup.in`, `meera@settleup.in` (all use `password123`).

### Resetting Mock Data
Go to **Profile → Reset Demo Data** (or remove `settleup_mock_db_v1` in DevTools → Application → Local Storage).

### What to Verify in Mock Mode
- Register a new user (`confirmPassword` is omitted from `POST /auth/register`) and log in.
- Dashboard loads summary cards, category breakdown chart, pending Coorg invitation (Accept/Decline), and recent activity.
- Create a group, open it (`?groupId=<id>`), invite `meera@settleup.in`, and verify pending vs. accepted members.
- Add & edit expenses with `EQUAL`, `EXACT` (must sum to total), and `PERCENTAGE` (must sum to 100%).
- Check **Balances** tab for member totals and backend-provided simplified transfers (zero JS simplification math).
- Record a partial settlement in **Settlements** and confirm/reject the incoming payment from Ananya.
- Verify **Notifications** auto-refreshes every 20 seconds and updates unread badges after mutations.
- Filter **History** by group, type, category, and date range.
- Update display name, change password, and log out from **Profile**.

---

## Connecting to the Spring Boot Backend

1. Start the Spring Boot backend on `http://localhost:8080` with CORS allowing `http://localhost:5500` (and `http://127.0.0.1:5500`).
2. Edit `frontend/js/config.js`:
   ```js
   export const CONFIG = {
     API_BASE_URL: "http://localhost:8080/api/v1",
     USE_MOCK_API: false,
     // ...
   };
   ```
3. Reload the frontend. All requests pass through `frontend/js/api.js` with `Content-Type: application/json` and `Authorization: Bearer <token>` from `sessionStorage`. Any `401` outside `/auth/` clears session storage and redirects to `pages/login.html`.

> **Pre-Integration Note:** Check `docs/API_CONTRACT.md` for enum alignment notes between the frontend contract (`FRIENDS`, `RENT`) and the current backend enum definitions (`COUPLE`/`WORK`/`EVENT`, `ACCOMMODATION`/`UTILITIES`/`SHOPPING`/`ENTERTAINMENT`/`HEALTH`).
