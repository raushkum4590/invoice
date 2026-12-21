# Freelance Invoice Manager — Raushan Kumar

Invoicing, payments, expenses and revenue reports for freelance work (client: Nueva Asha Foundation).

```
invoice generator/
├── server/   Express + TypeScript REST API, Drizzle ORM, Neon PostgreSQL, PDF generation
└── client/   Angular 21 (standalone components, reactive forms) + Tailwind CSS v4
```

The frontend only talks to `/api`. The Neon connection string lives in `server/.env` and never reaches the browser.

## Setup

**Requirements:** Node 22.12 or later (Angular 21). If you upgrade to Node 22.22 or later, you can move to Angular 22.

Run every command from the project root (`invoice generator/`).

```bash
npm run setup                 # installs root, server and client dependencies
# put your Neon DATABASE_URL in server/.env.local (or server/.env)
npm run db:migrate            # creates the tables in Neon
npm run db:seed               # adds NAF + the 3 services (no prices, no GST data)
```

### Run it

| Mode | Command | Open |
|---|---|---|
| Development (live reload) | `npm run dev` | http://localhost:4200 (the API runs on :4000) |
| Production (one server) | `npm run build` then `npm start` | http://localhost:4000. Express serves the app and `/api` together |

### First-run checklist (in the app)

1. **Settings.** Add your address, PAN, bank/UPI details and signature image. Turn on GST and enter your GSTIN **only if you are registered**.
2. **Clients → NAF.** Add NAF's billing address, state and GSTIN (if it has one).
3. **Services.** Set default prices if you want them. Otherwise you can enter prices on each invoice.

## Features

| Area | Notes |
|---|---|
| Dashboard | Invoiced, received, outstanding, overdue and net figures, a 12-month collections chart, and recent invoices |
| Clients and services | Full CRUD. You can't delete a client that has invoices (mark it inactive instead). Invoice lines keep their own copy of a service, so editing a service never changes past invoices |
| Invoices | Auto-numbered `PREFIX-YYYY-NNNN`. The number is reserved inside a DB transaction, and numbers already in use are skipped. Line descriptions are editable, with quantity and unit price per line |
| Tax | None, IGST, or CGST+SGST (the combined rate is split evenly). The rate, label and default are set in Settings. The PDF says "TAX INVOICE" only when you are GST-registered and tax applies |
| Payments | Partial or full payments. Overpayment is rejected, and a row lock stops two payments being recorded at once. Status changes automatically: draft → sent → partially paid → paid |
| Expenses | CRUD with categories, vendor, method and date filters |
| PDF / print | The server generates an A4 PDF (`GET /api/invoices/:id/pdf`). The browser print view uses an A4 HTML sheet with the same layout |
| Reports | This FY, last FY, last 12 months, or a custom range. Shows monthly totals, totals by client, by service and by expense category, a tax summary, and a CSV export |

## How the money is calculated

- The **server** calculates every total in `server/src/lib/money.ts`, using integer paise (no floats). The client's totals panel calls `POST /api/invoices/calculate`, so the preview always matches what gets saved.
- Line amount = qty × unit price, rounded to the nearest paisa. Tax is applied to the subtotal.
- Amounts are written in words using the Indian numbering system (lakh/crore).
- Run the calculation tests with `cd server && npm test`.

## Database migrations

The schema is in `server/src/db/schema.ts`. After changing it:

```bash
npm run db:generate -- --name describe_change   # writes SQL into server/drizzle/
npm run db:migrate                              # applies it to Neon
```

Review the generated SQL before running `db:migrate` against your production database. If you want to experiment, use a Neon branch.

## API reference (all under `/api`)

`settings` GET/PUT · `clients` CRUD · `services` CRUD · `invoices` list/get/create/update/delete, `PATCH :id/status`, `GET :id/pdf`, `POST calculate`, `GET next-number`, `POST :id/payments` · `payments` list, `DELETE :id` · `expenses` CRUD, `GET categories` · `reports/dashboard`, `reports/revenue?from&to`

## Before deploying publicly

The API has **no authentication** yet, because this is a single-user tool meant to run locally. Before you put it on the internet, add login or put it behind an access gateway such as Cloudflare Access, and set `CORS_ORIGIN` to your real frontend URL. For production, set `client/src/environments/environment.ts` → `apiBase` to the deployed API URL.
