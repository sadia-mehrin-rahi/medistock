# MediStock

A medicine inventory system for a hospital pharmacy. It tracks medicines by batch and expiry date, dispenses stock first-expiry-first-out, warns about low stock and expiring batches, and reports monthly usage.

**Live demo:** [medistock-pharma.vercel.app](https://medistock-pharma.vercel.app)

Log in with `admin@medistock.local` / `admin1234`. The free server sleeps when idle, so the first load can take up to a minute.

**Stack:** React, TypeScript, Vite, Redux Toolkit + RTK Query, Recharts · Express, Prisma, PostgreSQL (Docker), JWT, Zod

## Features

- Sign up / log in with JWT. The first account becomes Admin; later accounts are Pharmacists.
- Admins add, edit and delete medicines. Everyone can receive and dispense stock.
- Stock is tracked per batch, each with its own expiry date.
- Dispensing uses FEFO (first expiry, first out) and skips expired batches.
- Every stock change is written to an append-only history (who, what, when, which batch).
- Dashboard with low-stock and expiring-soon lists, refreshed every 30 seconds.
- Server-side pagination, search and category filter.
- Monthly received-vs-dispensed chart and a CSV stock report.
- Admins can correct a batch number or expiry date; every correction is logged with the old value, new value and reason.
- Admins can remove damaged, lost or missing stock through a stock adjustment with a fixed reason, kept in the same history.
- Login is rate-limited (5 failed attempts per IP per 15 minutes) to slow down password guessing.

## Run it locally

Requirements: Node.js 20+, Docker.

```bash
# 1. Database
docker compose up -d

# 2. API
cd server
cp .env.example .env          # then set JWT_SECRET to a long random string
npm install
npx prisma migrate dev --name init
npm run db:seed
npm run dev                   # http://localhost:4000

# 3. Frontend (new terminal)
cd client
npm install
npm run dev                   # http://localhost:5173
```

Demo logins after seeding:

| Role | Email | Password |
|---|---|---|
| Admin | admin@medistock.local | admin1234 |
| Pharmacist | pharmacist@medistock.local | pharma1234 |

## API

All routes except register/login need `Authorization: Bearer <token>`.

| Method | Route | What it does |
|---|---|---|
| POST | /api/auth/register | Create account |
| POST | /api/auth/login | Get a token |
| GET | /api/auth/me | Current user |
| GET | /api/medicines?page&pageSize&search&category | Paginated list with usable stock |
| GET | /api/medicines/categories | Distinct categories |
| GET | /api/medicines/:id | One medicine with its batches |
| POST / PATCH / DELETE | /api/medicines(/:id) | Admin only |
| POST | /api/stock/in | Receive a batch |
| POST | /api/stock/out | Dispense (FEFO) |
| GET | /api/stock/movements?page&pageSize&medicineId&type | Stock history |
| GET | /api/reports/summary | Dashboard numbers |
| GET | /api/reports/low-stock | Below reorder level |
| GET | /api/reports/expiring?days=30 | Batches expiring soon |
| GET | /api/reports/monthly-usage?months=6 | Chart data |
| GET | /api/reports/stock.csv | CSV download |

## Design decisions

**Stock is never stored on the medicine.** It is always the sum of its batches. A separate `stock` column could drift out of sync with the batches; with one source of truth that can't happen.

**Expired stock is not usable stock.** Totals, low-stock checks and dispensing all ignore expired batches, so the numbers match what can actually be given to a patient.

**Dispensing is one transaction.** If a request needs stock from two batches, both updates and both history rows commit together or not at all. Each batch update is conditional (`quantity >= taken`), so if two pharmacists dispense the same batch at the same moment, the second one fails cleanly instead of pushing stock below zero.

**History is append-only.** Stock changes only through `/stock/in` and `/stock/out`, and both write a `StockMovement` row. A medicine with history can't be deleted, so the audit trail stays complete.

**Validation at the edge, errors in one place.** Every request body and query is parsed with Zod before it touches the database. One error handler turns Zod errors, Prisma errors (duplicate, not found, still referenced) and app errors into consistent JSON with the right status code. Internal errors are logged, not sent to the client.

**Reports run in SQL.** Low stock, monthly usage and the CSV use grouped SQL queries, so the database does the aggregation instead of loading every row into Node. Monthly usage uses `generate_series` so months with no activity still show as zero.

**Cache invalidation with RTK Query tags.** Receiving or dispensing stock invalidates the medicine, the list, the history and the reports, so every screen shows fresh numbers without manual refetching.

**Quantity can't be edited directly.** Stock only changes through receiving, dispensing or an adjustment with a reason, so every unit is accounted for in the history. Batch number and expiry date can be corrected, because typos happen at receiving time, but each correction writes a log row with the old and new value.

## What I would add next

- Tests for the FEFO dispense logic and the auth middleware
- PDF and Excel export
- Refresh tokens instead of a single long-lived access token
