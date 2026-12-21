# SettleUp Frontend

Framework-free HTML5, CSS3, and ES-module JavaScript frontend for **SettleUp** (shared expense tracking & settlement app). Connects directly to the Spring Boot REST backend.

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

## Connecting to the Spring Boot Backend

1. Start the Spring Boot backend on `http://localhost:8080` with CORS allowing `http://localhost:5500` (and `http://127.0.0.1:5500`).
2. Reload the frontend. All requests pass through `frontend/js/api.js` with `Content-Type: application/json` and `Authorization: Bearer <token>` from `sessionStorage`. Any `401` outside `/auth/` clears session storage and redirects to `pages/login.html`.

> **Pre-Integration Note:** Check `docs/API_CONTRACT.md` for enum alignment notes between the frontend contract (`FRIENDS`, `RENT`) and the current backend enum definitions (`COUPLE`/`WORK`/`EVENT`, `ACCOMMODATION`/`UTILITIES`/`SHOPPING`/`ENTERTAINMENT`/`HEALTH`).
