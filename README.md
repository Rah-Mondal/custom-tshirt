# Custom T‑Shirt Ecommerce

A complete, production‑shaped custom t‑shirt store:

| App | Stack | Port | What it is |
| --- | --- | --- | --- |
| `backend` | Node + Express + TypeScript + MySQL | **5000** | REST API, Razorpay payments, invoice/label PDFs, Socket.io |
| `frontend/user-ui` | Next.js 15 (App Router) + TypeScript + Tailwind | **3000** | Customer storefront and the t‑shirt design editor |
| `frontend/admin-ui` | Next.js 15 (App Router) + TypeScript + Tailwind | **3001** | Admin panel: catalog, orders, invoices, delivery tracking |

Shoppers browse ready‑made designs, buy them as‑is, **or** open the editor and change
everything — search the artwork library, upload their own image, add text, drag/resize/rotate
on front **and** back. They sign in at checkout, pay through Razorpay (or choose COD), and the
admin panel gets a live notification, prints a shipping label, and updates tracking.

---

## 1. Prerequisites

- **Node.js 20+** (tested on 24)
- **MySQL 5.7+ / MariaDB 10.4+** — anything your phpMyAdmin sits on (XAMPP, WAMP, Laragon, standalone MySQL)
- A **Razorpay** account for online payments (test keys are fine). Without keys the store still
  works end‑to‑end using Cash on Delivery.

---

## 2. Set up the database

1. Start MySQL, then open **phpMyAdmin**.
2. Go to **Import → Choose File → `backend/database/schema.sql` → Go**.

   The script creates the `custom_tshirt` database itself, builds all 24 tables, and seeds
   categories, 6 t‑shirts (with colours, sizes and stock), 15 design artworks, 10 ready‑made
   designs, 3 coupons and two logins.

> Re‑importing the file **drops every table first** — it is a clean reset, not a migration.

**Seeded logins** (change them immediately):

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@teeverse.test` | `Admin@12345` |
| Customer | `customer@teeverse.test` | `Admin@12345` |

---

## 3. Configure the environment

Three `.env` files. The ones that ship are ready for local development — you only have to fill
in the values marked `<<< FILL`.

### `backend/.env`

| Key | What to put |
| --- | --- |
| `DB_HOST` `DB_PORT` `DB_USER` `DB_PASSWORD` `DB_NAME` | Your MySQL details. **Set `DB_PASSWORD` if your root user has one.** |
| `RAZORPAY_KEY_ID` `RAZORPAY_KEY_SECRET` | **`<<< FILL`** — Razorpay Dashboard → Account & Settings → API Keys. Start with `rzp_test_…`. |
| `RAZORPAY_WEBHOOK_SECRET` | **`<<< FILL`** — any strong string; paste the *same* one into Razorpay → Settings → Webhooks. |
| `JWT_ACCESS_SECRET` `JWT_REFRESH_SECRET` | Already generated for you. Regenerate for production with:<br>`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `SHIPPING_FLAT_RATE` `FREE_SHIPPING_ABOVE` `TAX_PERCENT` `ENABLE_COD` `COD_FEE` | Your pricing rules. **These drive the real maths** — the admin Settings page only changes what is *displayed*. |
| `STORE_*` | Name, address and GSTIN printed on invoices and shipping labels. |
| `SMTP_*` | Optional. Leave blank and password‑reset links are printed to the backend console instead. |

### `frontend/user-ui/.env.local`

| Key | What to put |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:5000` |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | **`<<< FILL`** — the *same* `rzp_…` key id as the backend (the public half only). |
| `NEXT_PUBLIC_STORE_NAME` etc. | Branding shown in the header, footer and page titles. |

### `frontend/admin-ui/.env.local`

Points at the API and the storefront. No secrets.

---

## 4. Install and run

From the project root:

```bash
npm run install:all      # installs all three apps
npm run seed             # writes the sample artwork + syncs the admin password
```

Then open **three terminals**:

```bash
npm run dev:backend      # http://localhost:5000
npm run dev:user         # http://localhost:3000
npm run dev:admin        # http://localhost:3001
```

Or run each app directly (`cd backend && npm run dev`, etc.).

`npm run seed` writes the 15 sample SVG designs into `backend/uploads/designs/`. **Run it after
importing the SQL** — without it the seeded designs point at files that do not exist yet.

### Checking it works

- `http://localhost:5000/health` → `{"success":true,"status":"ok",…}`
- `http://localhost:3000` → storefront with ready‑made designs on the home page
- `http://localhost:3001` → admin login

---

## 5. Razorpay

1. Put `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET` in `backend/.env`, and the **key id** in
   `frontend/user-ui/.env.local`.
2. **Webhook** — Razorpay Dashboard → Settings → Webhooks → Add:
   - URL: `https://<your-public-url>/api/payments/webhook`
   - Secret: the same string as `RAZORPAY_WEBHOOK_SECRET`
   - Events: `payment.captured`, `payment.failed`, `refund.processed`

   Locally, expose port 5000 with something like `ngrok http 5000` and use that URL.

**How payment is secured:** the browser never decides that an order is paid. The frontend sends
Razorpay's response to `/api/payments/verify`, the server re‑computes the HMAC signature, then
*re‑fetches the payment from Razorpay* and compares the amount before marking the order paid.
The webhook is an independent second path, so an order still confirms even if the shopper
closes the tab mid‑redirect. Both paths are idempotent.

Without Razorpay keys the checkout page automatically hides the online option and falls back to
Cash on Delivery, so you can test the whole flow before you have an account.

---

## 6. How the design editor works

The thing that makes this app non‑trivial is that a design must look identical in the editor, on
a 120px cart thumbnail, on the order page, in the admin panel, and on the print floor.

Every layer stores its geometry as a **percentage of the printable area**, not pixels:

```json
{
  "id": "l1", "type": "image", "side": "front",
  "x": 50, "y": 45, "width": 46, "height": 46,
  "rotation": 0, "opacity": 1, "zIndex": 1,
  "designId": 1, "src": "uploads/designs/sample-flower.svg"
}
```

`x`/`y` are the layer's **centre**; `width`/`height` are its size — all as a % of the print area,
which is itself a % of the mockup (`products.print_area_front`). So one saved canvas renders
correctly at any size, and the admin can hand the print team exact placement numbers.

The same `TshirtCanvas` component renders it everywhere. When a colourway has no uploaded mockup
photo, both apps fall back to a built‑in SVG tee tinted with the colour's hex — which is why the
catalog looks right out of the box with zero image assets.

Text layers store `fontSize` as a % of the print‑area width, so they scale with everything else.

---

## 7. The order lifecycle

```
pending ─▶ confirmed ─▶ processing ─▶ printing ─▶ packed ─▶ shipped ─▶ out_for_delivery ─▶ delivered
   │            │            │            │           │
   └────────────┴────────────┴────────────┴───────────┴──▶ cancelled ─▶ refunded
```

- **`pending`** — order created, payment not completed. **No stock is deducted**, so an abandoned
  Razorpay window never locks inventory.
- **`confirmed`** — payment captured (or COD placed). Stock is deducted, the cart is emptied, the
  coupon use is counted, and the admin bell fires over Socket.io.
- Cancelling a confirmed order **puts the stock back**.
- Marking a COD order **`delivered`** also marks it **paid**.

Illegal jumps are rejected server‑side (`order.constants.ts` owns the allowed transitions), so a
packed order cannot silently become `pending`.

---

## 8. Invoices and shipping labels

Admin → open an order → **Generate invoice & label**. You get a single A4 PDF:

- **Page 1 — shipping label.** Big "COLLECT ON DELIVERY ₹…" or "PREPAID — DO NOT COLLECT CASH"
  banner, the delivery address, a **scannable Code 39 barcode of the order number**, the return
  address, a packing list, and per‑item print instructions. Cut it out and tape it to the parcel.
- **Page 2 — tax invoice.** Store details with GSTIN, bill‑to/ship‑to, line items, discount,
  shipping, GST and the grand total.

Invoice numbers are **sequential and gap‑free per calendar year** (`INV-2026-000001`), allocated
through a `counters` row inside a transaction. Re‑generating a PDF **keeps the original number** —
an invoice number is never reused.

"Print label & invoice" opens the PDF in a new tab so you can use the browser's print dialog.
Select several orders in the list and hit **Generate invoices & labels** before a courier pickup.

Customers can download their own invoice from their order page.

---

## 9. Project layout

```
backend/
  database/schema.sql          ← import this into phpMyAdmin
  src/
    config/                    env + MySQL pool, query helpers, transactions
    middleware/                auth, zod validation, uploads, rate limits, errors
    services/                  pricing, Razorpay, Socket.io, notifications, Code 39
    modules/
      auth/ addresses/ users/
      catalog/                 products, designs, templates (public + admin routes)
      customization/           saved canvases + server-side pricing of artwork
      cart/                    guest + account carts, coupons
      orders/                  checkout, status machine, tracking, invoice PDF
      payments/                Razorpay session, verify, webhook, refunds
      admin/                   dashboard stats, customers, coupons, settings
      uploads/
    seed/                      sample SVG artwork + admin seeder
frontend/user-ui/src/
  app/                         home, shop, product, design, customize, cart,
                               checkout, orders, track, account, auth pages
  components/tshirt/           the shared t-shirt renderer
  components/customizer/       canvas stage, design search, text, layers
  lib/ store/                  API client (auto token refresh), zustand stores
frontend/admin-ui/src/
  app/                         dashboard, orders, products, templates, designs,
                               categories, customers, coupons, settings
  components/                  shell, SVG revenue chart, product form, composer
```

---

## 10. Notable implementation details

- **Money is never trusted from the client.** Cart totals, customisation surcharges and order
  totals are all recomputed server‑side from live catalog data at checkout (`services/pricing.ts`).
- **Stock is re‑checked inside the checkout transaction** with `SELECT … FOR UPDATE`, so two
  shoppers cannot oversell the last tee.
- **Guest → account handover.** Guests get a cart UUID in `localStorage`. On sign‑in the cart is
  merged into the account and any designs they made are claimed, so nothing is lost between
  customising and paying.
- **Token refresh** is handled transparently by the API client — one in‑flight refresh is shared
  by concurrent 401s, and the original request is replayed.
- **The admin panel rejects customer logins** at a separate endpoint (`/api/auth/admin/login`),
  not just by hiding UI.
- **Razorpay webhooks** are verified against the **raw request bytes** (that one route keeps a
  raw body parser), because HMAC over re‑serialised JSON would not match.
- **Passwords** are bcrypt‑hashed; changing one revokes every refresh token on other devices.
- **Public order tracking** requires the order number *plus* a matching email or phone, so order
  numbers cannot be enumerated.

---

## 11. Building for production

```bash
npm run build          # compiles the API and both Next.js apps
```

Then:

```bash
cd backend && npm start                  # node dist/server.js
cd frontend/user-ui && npm start         # next start -p 3000
cd frontend/admin-ui && npm start        # next start -p 3001
```

Before going live:

- Set `NODE_ENV=production` and regenerate both JWT secrets.
- Replace the `rzp_test_…` keys with live keys, and point the webhook at your real domain.
- Set `API_PUBLIC_URL`, `USER_APP_URL`, `ADMIN_APP_URL` and `CORS_ORIGINS` to your real domains —
  in production CORS only allows the origins listed there.
- Change both seeded passwords.
- Serve `backend/uploads` and `backend/invoices` from persistent storage (they are not in git).

---

## 12. Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Cannot reach the database` on boot | MySQL is not running, or `DB_*` in `backend/.env` is wrong. The exact cause is printed. |
| Storefront loads but is empty | Import `schema.sql`, then run `npm run seed`. |
| Designs show as broken images | `npm run seed` has not been run — the SVG files live in `backend/uploads/designs/`. |
| "Online payments are not configured" at checkout | `RAZORPAY_KEY_ID`/`KEY_SECRET` are blank in `backend/.env`. COD still works. |
| Razorpay popup never opens | `NEXT_PUBLIC_RAZORPAY_KEY_ID` is missing from `frontend/user-ui/.env.local`. |
| Admin login says "does not have access" | That account is a customer. Use `admin@teeverse.test`, or run `npm run seed`. |
| `Invoice is not available yet` | Invoices can only be raised once an order leaves `pending` (i.e. is paid or COD‑confirmed). |
| Admin bell shows "Offline" | The API is down, or `NEXT_PUBLIC_SOCKET_URL` does not match the backend. |
