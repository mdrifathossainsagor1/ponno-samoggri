# Cloudflare Pages deployment

The storefront and `/api/*` backend deploy together to Cloudflare Pages. Store
metadata (products, categories, orders, banners, coupons, and settings) is kept
in D1. Image files are shipped as static assets with the frontend; R2 is not
configured.

## 1. Create and initialize D1

```sh
npx wrangler login
npx wrangler d1 create ponno-samoggri-db
```

Copy the returned database UUID into `wrangler.toml` as `database_id`, then run:

```sh
npx wrangler d1 execute ponno-samoggri-db --remote --file=./d1/schema.sql
npx wrangler d1 execute ponno-samoggri-db --remote --file=./d1/seed.sql
```

## 2. Create the Pages project and configure admin secrets

```sh
npx wrangler pages project create ponno-samoggri --production-branch main
npx wrangler pages secret put ADMIN_TOKEN_SECRET --project-name=ponno-samoggri
npx wrangler pages secret put ADMIN_INITIAL_EMAIL --project-name=ponno-samoggri
npx wrangler pages secret put ADMIN_INITIAL_PASSWORD --project-name=ponno-samoggri
```

Use a unique random token secret and a strong initial password. Do not commit
secret values. `ADMIN_INITIAL_EMAIL` and `ADMIN_INITIAL_PASSWORD` are only the
initial login values; updating admin credentials in Settings stores them in D1.

## 3. Build and deploy

```sh
npm ci
npm run build
npx wrangler pages deploy dist --project-name=ponno-samoggri
```

The D1 binding in `wrangler.toml` connects the Pages Functions API to the
database. The deployment URL is printed by Wrangler.
