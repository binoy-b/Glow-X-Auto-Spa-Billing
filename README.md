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
- **Admin/Staff login**, role-based access, and admin-managed user accounts

## 1. Set up MongoDB Atlas (one time, free tier is enough)
1. Create an account at https://cloud.mongodb.com and create a **free (M0) cluster**.
2. **Database Access** → Add Database User → choose a username and password (note them down).
3. **Network Access** → Add IP Address → add your server/PC IP (use `0.0.0.0/0` only for testing).
4. **Database** → Connect → Drivers → copy the connection string (`mongodb+srv://...`).
5. In `backend/`, copy `.env.example` to `.env` and fill in:
   ```
   MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   MONGODB_DB=glowx_billing
   SESSION_SECRET=<unique random secret, at least 32 characters>
   ADMIN_EMAIL=owner@example.com
   ADMIN_PASSWORD=<unique password, at least 12 characters>
   ```
   If your password has special characters (`@ : / ? #`), URL-encode them (e.g. `@` → `%40`).

Collections and default services/settings are created automatically on first start. The
initial Admin account is created if the database has no active Admin. Keep
`SESSION_SECRET` private and use a different strong password for the initial Admin.
The Admin can create more Admin or Staff accounts from the Users page; there is no
public registration. Staff can create and view bills and expenses and view reports,
but cannot delete records or edit services/settings/manage users.

## 2. Run (Node 18+)
```bash
npm run install:all

# Development (two terminals)
npm run dev:backend      # API  -> http://localhost:5000
npm run dev:frontend     # UI   -> http://localhost:5173

# Production (one server, serves the built UI)
npm start                # http://localhost:5000
```

The Vite development server proxies `/api` to `http://localhost:5000`. The frontend
uses same-origin `/api` requests in development and production so the HttpOnly
session cookie works without exposing it to JavaScript.

## Deploy to Vercel
Deploy the backend and frontend as separate Vercel projects:

1. For the backend project, set **Root Directory** to `backend` and configure
   `MONGODB_URI`, `MONGODB_DB`, `SESSION_SECRET`, `ADMIN_EMAIL`, and
   `ADMIN_PASSWORD` in its Environment Variables. Generate a fresh session secret
   with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.
2. For the frontend project, set **Root Directory** to `frontend` and deploy the
   included `frontend/vercel.json` rewrite. It proxies `/api/*` to the backend so
   browser requests and the session cookie remain same-origin. Update its
   destination if your backend deployment URL changes.
3. Disable Vercel Deployment Protection on the backend deployment. The API itself
   enforces the application login, so Vercel's interactive SSO redirect must not
   intercept requests from the frontend.
4. After the first successful backend start creates the initial Admin, sign in at
   the frontend URL and manage additional accounts from **Users**.

## Notes
- Income counts only **Paid** bills. Pending bills are tracked separately.
- Bill numbers look like `GX-20261220-001` and are generated atomically per day.
- Never commit or share your `.env` file — it contains your database password.
- Atlas takes automatic backups only on paid tiers; on the free tier, export data periodically
  (Atlas → Collections → Export, or `mongodump`).
