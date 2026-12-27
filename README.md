# Glow X Auto Spa — Billing Software

React (Vite) frontend + Node/Express backend + **MongoDB Atlas** database (via Mongoose).

## Features
- **New Bill**: tap services, custom items, qty, discount, GST %, Cash/UPI/Card, Paid/Pending
- **Save & Print**: A4 invoice or 80mm thermal receipt
- **Bills**: search, filter by date/payment/status, view, reprint, mark paid, delete, CSV export
- **Enquiries** and **Bookings**: receive Auto Spa website submissions, search them, and update their status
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

Both Vite development servers proxy `/api` to `http://localhost:5000`. The billing
frontend uses same-origin API requests in development and production so the HttpOnly
session cookie works without exposing it to JavaScript. For production Auto Spa
website submissions, set `VITE_BILLING_API_URL` to the billing backend origin and
allow the website's exact origin in `WEBSITE_ORIGINS`. Production billing assets and
routes are based under `/billing`.

## Deploy to Vercel
Deploy the backend and frontend as separate Vercel projects:

1. For the backend project, set **Root Directory** to `backend` and configure
   `MONGODB_URI`, `MONGODB_DB`, `SESSION_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`,
   and `WEBSITE_ORIGINS` in its Environment Variables. Set `WEBSITE_ORIGINS` to
   the exact public origin of the Auto Spa website (for example,
   `https://www.glowxautspa.in`). Generate a fresh session secret
   with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.
   In the Auto Spa website deployment, set `VITE_BILLING_API_URL` to the billing
   backend's public origin (without `/api`). The website's `.env.example` shows
   the expected format. Public website submissions are limited to creating
   enquiries and bookings; viewing and managing inbox records requires billing
   sign-in.
2. For the frontend project, set **Root Directory** to `frontend` and deploy the
   included `frontend/vercel.json`. It proxies `/api/*` to the backend. Update the
   backend destination if its production domain changes.
3. Disable Vercel Deployment Protection on the backend and billing frontend
   production deployments. The app itself enforces login, so Vercel's interactive
   SSO redirect must not intercept requests.
4. After the first successful backend start creates the initial Admin, sign in at
   the frontend URL and manage additional accounts from **Users**.
5. To serve the app at `www.glowxautspa.in/billing`, add these rewrites to the
   Vercel project that currently owns `www.glowxautspa.in`, before its catch-all
   rewrite. Replace the destination with the billing frontend project's stable
   production domain:
   ```json
   "rewrites": [
     {
       "source": "/billing",
       "destination": "https://<billing-frontend-production-domain>"
     },
     {
       "source": "/billing/:path*",
       "destination": "https://<billing-frontend-production-domain>/:path*"
     }
   ]
   ```
   Add these entries before any catch-all rewrite in that project's existing
   `vercel.json`. The billing frontend deployment must be publicly reachable; the
   app's login screen handles user authentication.

## Notes
- Income counts only **Paid** bills. Pending bills are tracked separately.
- Bill numbers look like `GX-20261220-001` and are generated atomically per day.
- Never commit or share your `.env` file — it contains your database password.
- Atlas takes automatic backups only on paid tiers; on the free tier, export data periodically
  (Atlas → Collections → Export, or `mongodump`).
