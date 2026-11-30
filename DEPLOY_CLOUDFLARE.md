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

## Configure admin secrets

Set these as encrypted Worker secrets for the `ponno-samoggri` Worker:

- `ADMIN_TOKEN_SECRET`: a unique random signing secret
- `ADMIN_INITIAL_EMAIL`: the initial admin email
- `ADMIN_INITIAL_PASSWORD`: a strong initial password

Do not set these only on the separate Pages project. Updating admin credentials
in the admin Settings page stores the new values in D1.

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
