# Deploying Teeverse

| URL | What | Served by |
|---|---|---|
| https://teeverse.in | Storefront (`frontend/user-ui`) | Next.js |
| https://admin.teeverse.in | Admin panel (`frontend/admin-ui`) | Next.js |
| https://api.teeverse.in | API, uploaded images, invoices, live updates | Express |

Everything runs from one `docker-compose.yml` on a single Linux server (any VPS, 2 GB RAM or more).
Caddy sits in front, gets free HTTPS certificates automatically, and routes by domain.
The folder layout is unchanged.

## 1. DNS

At your domain registrar, create **A records** pointing to the server's public IP:

```
teeverse.in          A   <server-ip>
www.teeverse.in      A   <server-ip>
admin.teeverse.in    A   <server-ip>
api.teeverse.in      A   <server-ip>
```

Wait until they resolve (`nslookup api.teeverse.in`) before starting, or certificate issuance will fail.

## 2. Server setup (Ubuntu example)

```bash
curl -fsSL https://get.docker.com | sh
sudo ufw allow 22,80,443/tcp && sudo ufw allow 443/udp && sudo ufw enable
git clone <your-repo-url> teeverse && cd teeverse
```

## 3. Configure

```bash
cp .env.example .env
nano .env
```

Fill in at least: `ACME_EMAIL`, `DB_PASSWORD`, `DB_ROOT_PASSWORD`, both `JWT_*` secrets,
the Razorpay **live** keys, `RAZORPAY_WEBHOOK_SECRET`, and `SEED_ADMIN_PASSWORD`.

## 4. Start

```bash
docker compose up -d --build
docker compose ps          # every service should be "running" / "healthy"
docker compose logs -f backend
```

On first start MySQL imports `backend/database/schema.sql` into an empty volume.
It never re-imports once data exists, so redeploys do not wipe the database.

## 5. Create the real admin account (first time only)

```bash
docker compose exec backend npm run seed:prod
```

This writes the sample artwork and creates the admin from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.

**Then remove the demo accounts that ship with the schema.** Their password is public (`Admin@12345`):

```bash
docker compose exec db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" custom_tshirt -e \
  "DELETE FROM users WHERE email IN (\"admin@teeverse.test\",\"customer@teeverse.test\");"'
```

Log in at https://admin.teeverse.in with your new admin email and password.
(If your `SEED_ADMIN_EMAIL` is `admin@teeverse.test`, skip the admin part of that delete and just set a strong password.)

## 6. Razorpay

1. Razorpay Dashboard → Settings → API Keys → generate **live** keys → put them in `.env`.
2. Settings → Webhooks → add `https://api.teeverse.in/api/payments/webhook`,
   secret = `RAZORPAY_WEBHOOK_SECRET`, events: `payment.captured`, `payment.failed`, `refund.processed`.
3. Rebuild after changing the key id (it is baked into the storefront): `docker compose up -d --build user-ui`.

## Day-to-day

| Task | Command |
|---|---|
| Deploy new code | `git pull && docker compose up -d --build` |
| Logs | `docker compose logs -f backend` |
| Restart | `docker compose restart backend` |
| Backup database | `docker compose exec db sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" custom_tshirt' > backup.sql` |
| Backup uploads | `docker run --rm -v teeverse_uploads:/d -v $PWD:/b alpine tar czf /b/uploads.tgz -C /d .` |

Changing any `NEXT_PUBLIC_*`-driven value (domains, store name, Razorpay key id) needs a rebuild of the frontends,
because Next.js bakes them into the browser bundle. Backend-only values just need `docker compose up -d`.

## Notes

- Uploaded images and invoices live in Docker volumes (`teeverse_uploads`, `teeverse_invoices`) and survive redeploys.
- MySQL is not exposed to the internet; only ports 80/443 are open.
- `.env` holds secrets. It is no longer git-ignored in this project, so **never push this repo to a public or shared remote with a real `.env` in it**.
- Cookies are `Secure` + `SameSite=None` in production, which works across the three subdomains over HTTPS.
