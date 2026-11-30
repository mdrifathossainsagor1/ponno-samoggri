# Cloudflare Workers deployment

The storefront is deployed as a Cloudflare Worker with Static Assets. The
Worker serves the Vite build from `dist`, routes `/api/*` to the D1-backed API,
and stores product, category, order, banner, coupon, and store metadata in D1.
Images are bundled static assets; R2 is not configured.

## Initialize D1

```sh
npx wrangler d1 execute ponno-samoggri-db --remote --file=./d1/schema.sql
npx wrangler d1 execute ponno-samoggri-db --remote --file=./d1/seed.sql
```

The D1 database UUID and `DB` binding are configured in `wrangler.toml`.
For an existing database, create the private tracking-token table before
deploying the updated Worker:

```sh
npx wrangler d1 execute ponno-samoggri-db --remote --command="CREATE TABLE IF NOT EXISTS order_tracking_tokens (order_number TEXT PRIMARY KEY, token_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (order_number) REFERENCES orders(order_number) ON DELETE CASCADE);"
```

## Configure admin secrets

Set these as encrypted Worker secrets for the `ponno-samoggri` Worker:

- `ADMIN_TOKEN_SECRET`: a unique random signing secret
- `ADMIN_INITIAL_EMAIL`: the initial admin email
- `ADMIN_INITIAL_PASSWORD`: a strong initial password

Do not set these only on the separate Pages project. Updating admin credentials
in the admin Settings page stores a salted PBKDF2 hash in D1; use at least 12
characters for a new password. A legacy plaintext password row is converted
to a hash and removed on the next admin login attempt, without returning the
password value.

Order tracking requires both the order number and the secret tracking code
shown once after checkout. Only a SHA-256 hash of that code is stored, and the
public tracking response contains status and timestamps only.

## Build and deploy

For Cloudflare Workers Builds, set:

- Root directory: `/`
- Build command: `bun run build`
- Deploy command: `npx wrangler deploy`
- Remove the `SKIP_DEPENDENCY_INSTALL` build variable so the configured
  frozen Bun install runs normally from `bun.lock`.

For local deployment:

```sh
npm ci
npm run build
npx wrangler deploy
```

The Worker Static Assets and `/api/*` handler are configured in `wrangler.toml`
and `worker.ts`. Wrangler prints the deployed Worker URL.
