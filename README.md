# পণ্য সামগ্রী

Vite + React storefront with a Cloudflare Pages API and Cloudflare D1 database.
Product, category, order, banner, coupon, and store metadata live in D1. Store
images are bundled as static assets; this setup does not use R2.

## Local development

```sh
npm ci
```

Copy `.env.example` to `.env` and set unique values for the admin secrets, then
run:

```sh
npm run dev
```

## Cloudflare deployment

See [DEPLOY_CLOUDFLARE.md](./DEPLOY_CLOUDFLARE.md) for D1 initialization,
secret configuration, and Pages deployment steps.
