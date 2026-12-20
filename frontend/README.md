# SettleUp React Frontend

React 19 + Vite single-page application for **SettleUp**, connected directly to the Spring Boot REST API and PostgreSQL database (no mock or dummy data).

---

## Running with Spring Boot (Single Port `8080`)

Build the React bundle into `src/main/resources/static/` and run Spring Boot:

```bash
cd frontend
npm install
npm run build
cd ..
./mvnw spring-boot:run
```

Then open **<http://localhost:8080>** in your browser.

---

## Running React Dev Server (Hot Reload)

In Terminal 1, start the Spring Boot backend on port `8080`.  
In Terminal 2, start Vite:

```bash
cd frontend
npm run dev
```

Vite runs on **<http://localhost:5173>** and proxies `/api/*` requests directly to `http://localhost:8080`.
