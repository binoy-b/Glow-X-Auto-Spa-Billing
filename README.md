# Glow X Auto Spa — Billing Software

React (Vite) frontend + Node/Express backend + **MongoDB Atlas** database (via Mongoose).

## Features
- **New Bill**: tap services, custom items, qty, discount, GST %, Cash/UPI/Card, Paid/Pending
- **Save & Print**: A4 invoice or 80mm thermal receipt
- **Bills**: search, filter by date/payment/status, view, reprint, mark paid, delete, CSV export
- **Expenses** (separate menu): add/edit/delete, categories, monthly view, chart, CSV export
- **Reports & Analytics**: Daily, Monthly, Yearly — income, expenses, profit, cash/UPI/card split,
  top services, expense categories, charts, print and CSV export
- **Dashboard**, **Services & Prices**, **Settings** (business name, address, GSTIN, GST %, footer)

## 1. Set up MongoDB Atlas (one time, free tier is enough)
1. Create an account at https://cloud.mongodb.com and create a **free (M0) cluster**.
2. **Database Access** → Add Database User → choose a username and password (note them down).
3. **Network Access** → Add IP Address → add your server/PC IP (use `0.0.0.0/0` only for testing).
4. **Database** → Connect → Drivers → copy the connection string (`mongodb+srv://...`).
5. In `backend/`, copy `.env.example` to `.env` and fill in:
   ```
   MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   MONGODB_DB=glowx_billing
   ```
   If your password has special characters (`@ : / ? #`), URL-encode them (e.g. `@` → `%40`).

Collections and the default services/settings are created automatically on first start.

## 2. Run (Node 18+)
```bash
npm run install:all

# Development (two terminals)
npm run dev:backend      # API  -> http://localhost:5000
npm run dev:frontend     # UI   -> http://localhost:5173

# Production (one server, serves the built UI)
npm start                # http://localhost:5000
```

The Vite development server proxies `/api` to `http://localhost:5000`. Production
builds use `VITE_API_URL` to reach the deployed backend.

## Deploy to Vercel
Deploy the backend and frontend as separate Vercel projects:

1. For the backend project, set **Root Directory** to `backend` and configure
   `MONGODB_URI` (and optionally `MONGODB_DB`) in its Environment Variables. The
   API check is available at `/api/health`.
2. For the frontend project, set **Root Directory** to `frontend`. Set
   `VITE_API_URL` to the backend project's deployment URL (no trailing slash),
   then redeploy the frontend. The checked-in `frontend/.env.production` is a
   production default; a Vercel environment variable overrides it.
3. If Vercel Deployment Protection is enabled for the backend, allow the
   frontend to access the API or disable protection for that deployment.

## Notes
- Income counts only **Paid** bills. Pending bills are tracked separately.
- Bill numbers look like `GX-20261220-001` and are generated atomically per day.
- Never commit or share your `.env` file — it contains your database password.
- Atlas takes automatic backups only on paid tiers; on the free tier, export data periodically
  (Atlas → Collections → Export, or `mongodump`).
- No login is included. If the software will be reachable over the internet, add authentication first.
