// Cloudflare Pages Functions — Unified Backend + D1 Database Adapter
// Handles all /api/* routes when deployed to Cloudflare Pages with D1 binding `DB`.

import { generateTrackingToken, hashAdminPassword, hashTrackingToken, verifyAdminPassword } from '../../src/utils/security';

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(colName?: string): Promise<T | null>;
  all<T = unknown>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}
interface D1Result<T = unknown> {
  results?: T[];
  success: boolean;
  meta: { last_row_id?: number; changes?: number };
}

interface Env {
  DB: D1Database;
  ADMIN_TOKEN_SECRET?: string;
  ADMIN_INITIAL_EMAIL?: string;
  ADMIN_INITIAL_PASSWORD?: string;
}

const enc = new TextEncoder();

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function formatProduct(row: any) {
  const gallery = safeJsonParse<string[]>(row.gallery_json, []);
  const finalGallery = gallery.length > 0 ? gallery.slice(0, 5) : row.image_url ? [row.image_url] : [];
  return {
    ...row,
    image_url: finalGallery[0] || row.image_url || '',
    gallery: finalGallery,
    variants: safeJsonParse<string[]>(row.variants_json, []),
    specs: safeJsonParse<{ label: string; value: string }[]>(row.specs_json, []),
    benefits: safeJsonParse<string[]>(row.benefits_json, []),
    faqs: safeJsonParse<{ q: string; a: string }[]>(row.faqs_json, []),
  };
}

function formatOrder(row: any) {
  return {
    ...row,
    items: safeJsonParse<any[]>(row.items_json, []),
  };
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `item-${Date.now()}`
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let str = '';
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): string {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return atob(padded);
}

async function signToken(email: string, secret: string): Promise<string> {
  const payloadBytes = enc.encode(JSON.stringify({ email, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 }));
  const payload = toBase64Url(payloadBytes);
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(sigBuf))}`;
}

async function verifyToken(token: string, secret: string): Promise<{ email: string } | null> {
  try {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
    const expected = toBase64Url(new Uint8Array(sigBuf));
    if (sig !== expected) return null;
    const decoded = JSON.parse(fromBase64Url(payload));
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    return { email: decoded.email };
  } catch {
    return null;
  }
}

async function getSettingsMap(db: D1Database, includeSensitive = false): Promise<Record<string, string>> {
  const { results = [] } = await db.prepare('SELECT key, value FROM store_settings').all<{ key: string; value: string }>();
  const map: Record<string, string> = {};
  for (const r of results) {
    if (!includeSensitive && (r.key === 'admin_password' || r.key === 'admin_password_hash' || r.key === 'admin_email')) continue;
    map[r.key] = r.value;
  }
  return map;
}

export const onRequest = async (context: { request: Request; env: Env }) => {
  const { request, env } = context;
  const db = env.DB;
  const secret = env.ADMIN_TOKEN_SECRET || '';
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '');
  const method = request.method.toUpperCase();

  try {
    if (pathname === '/api/health' && method === 'GET') {
      return json({ ok: true, engine: 'cloudflare-d1-edge', version: 'grocery_v2' });
    }

    if (pathname === '/api/storefront' && method === 'GET') {
      const [cats, prods, bans, settings] = await Promise.all([
        db.prepare('SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').all(),
        db
          .prepare(
            `SELECT p.*, c.name as category_name, c.slug as category_slug
             FROM products p JOIN categories c ON p.category_id = c.id
             WHERE p.is_active = 1 AND c.is_active = 1
             ORDER BY p.is_featured DESC, p.id DESC`
          )
          .all(),
        db.prepare('SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order ASC, id ASC LIMIT 5').all(),
        getSettingsMap(db, false),
      ]);
      return json({
        categories: cats.results || [],
        products: (prods.results || []).map(formatProduct),
        banners: bans.results || [],
        settings,
      });
    }

    if (pathname === '/api/coupons/validate' && method === 'POST') {
      const body = (await request.json()) as any;
      const code = String(body?.code || '').trim().toUpperCase();
      const subtotal = Number(body?.subtotal || 0);
      if (!code) return json({ error: 'অনুগ্রহ করে একটি কুপন কোড লিখুন।' }, 400);
      const coupon = await db.prepare('SELECT * FROM coupons WHERE UPPER(code) = ? AND is_active = 1').bind(code).first<any>();
      if (!coupon) return json({ error: 'ভুল বা মেয়াদোত্তীর্ণ কুপন কোড।' }, 404);
      if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
        return json({ error: 'এই কুপনের মেয়াদ শেষ হয়ে গেছে।' }, 400);
      }
      if (coupon.used_count >= coupon.max_uses) return json({ error: 'এই কুপনের ব্যবহারের সীমা শেষ হয়েছে।' }, 400);
      if (subtotal < coupon.min_order) {
        return json({ error: `${coupon.code} ব্যবহার করতে ন্যূনতম ৳${coupon.min_order} টাকার অর্ডার করতে হবে।` }, 400);
      }
      const discountAmount =
        coupon.discount_type === 'percent'
          ? Math.round((subtotal * coupon.discount_value) / 100)
          : Math.min(subtotal, Math.round(coupon.discount_value));
      return json({
        valid: true,
        code: coupon.code,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value,
        discount_amount: discountAmount,
      });
    }

    if (pathname === '/api/orders' && method === 'POST') {
      const body = (await request.json()) as any;
      const customerName = String(body.customer_name || '').trim();
      const customerPhone = String(body.customer_phone || '').trim();
      const customerEmail = String(body.customer_email || '').trim();
      const division = String(body.division || '').trim();
      const district = String(body.district || '').trim();
      const address = String(body.address || '').trim();
      const deliveryZone = body.delivery_zone === 'outside' ? 'outside' : 'khulna';
      const paymentMethod = ['cod', 'bkash', 'nagad', 'rocket'].includes(body.payment_method) ? body.payment_method : 'cod';
      const paymentTrxId = String(body.payment_trx_id || '').trim();
      const couponCode = String(body.coupon_code || '').trim().toUpperCase();
      const notes = String(body.notes || '').trim();
      const requestedItems = Array.isArray(body.items) ? body.items : [];

      if (!customerName || !customerPhone || !division || !district || !address) {
        return json({ error: 'অনুগ্রহ করে নাম, মোবাইল নম্বর এবং ডেলিভারির সম্পূর্ণ ঠিকানা দিন।' }, 400);
      }
      if (requestedItems.length === 0) return json({ error: 'আপনার শপিং ব্যাগ খালি।' }, 400);
      if (paymentMethod !== 'cod' && !paymentTrxId) {
        return json({ error: 'অনুগ্রহ করে মোবাইল ব্যাংকিং ট্রানজেকশন আইডি (TrxID) লিখুন।' }, 400);
      }

      const settings = await getSettingsMap(db, false);
      const khulnaFee = Number(settings.dhaka_delivery_fee || 0);
      const outsideFee = Number(settings.outside_delivery_fee || 0);
      const freeMin = Number(settings.free_delivery_min || Number.POSITIVE_INFINITY);

      let subtotal = 0;
      const verifiedItems: any[] = [];
      const stockUpdates: D1PreparedStatement[] = [];

      for (const item of requestedItems) {
        const prod = await db.prepare('SELECT * FROM products WHERE id = ? AND is_active = 1').bind(Number(item.product_id)).first<any>();
        const qty = Math.max(1, Math.min(99, Number(item.quantity || 1)));
        if (!prod) return json({ error: 'নির্বাচিত পণ্যটি বর্তমানে পাওয়া যাচ্ছে না।' }, 400);
        if (prod.stock < qty) return json({ error: `"${prod.name}" এর স্টক সীমিত।` }, 400);
        subtotal += Number(prod.price) * qty;
        verifiedItems.push({
          product_id: prod.id,
          name: prod.name,
          name_bn: prod.name_bn,
          sku: prod.sku,
          variant: String(item.variant || '').trim(),
          price: Number(prod.price),
          quantity: qty,
          image_url: prod.image_url,
        });
        stockUpdates.push(
          db.prepare("UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ?").bind(qty, prod.id)
        );
      }

      const deliveryFee = subtotal >= freeMin ? 0 : deliveryZone === 'khulna' ? khulnaFee : outsideFee;
      let discountAmount = 0;
      let appliedCoupon = '';
      if (couponCode) {
        const coupon = await db.prepare('SELECT * FROM coupons WHERE UPPER(code) = ? AND is_active = 1').bind(couponCode).first<any>();
        if (coupon && subtotal >= coupon.min_order && coupon.used_count < coupon.max_uses) {
          discountAmount =
            coupon.discount_type === 'percent'
              ? Math.round((subtotal * coupon.discount_value) / 100)
              : Math.min(subtotal, Math.round(coupon.discount_value));
          appliedCoupon = coupon.code;
          stockUpdates.push(db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?').bind(coupon.id));
        }
      }

      const total = Math.max(0, subtotal + deliveryFee - discountAmount);
      const orderSuffix = Array.from(crypto.getRandomValues(new Uint8Array(9)))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
      const orderNumber = `PS-${new Date().getFullYear()}-${orderSuffix}`;
      const trackingToken = generateTrackingToken();
      const trackingTokenHash = await hashTrackingToken(trackingToken);

      const insertStmt = db
        .prepare(
          `INSERT INTO orders (
            order_number, customer_name, customer_phone, customer_email,
            division, district, address, delivery_zone,
            payment_method, payment_trx_id, subtotal, delivery_fee,
            discount_amount, coupon_code, total, status, notes, items_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
        )
        .bind(
          orderNumber,
          customerName,
          customerPhone,
          customerEmail,
          division,
          district,
          address,
          deliveryZone,
          paymentMethod,
          paymentTrxId,
          subtotal,
          deliveryFee,
          discountAmount,
          appliedCoupon,
          total,
          notes,
          JSON.stringify(verifiedItems)
        );
      const trackingTokenStmt = db
        .prepare('INSERT INTO order_tracking_tokens (order_number, token_hash) VALUES (?, ?)')
        .bind(orderNumber, trackingTokenHash);

      await db.batch([...stockUpdates, insertStmt, trackingTokenStmt]);
      const created = await db.prepare('SELECT * FROM orders WHERE order_number = ?').bind(orderNumber).first<any>();
      return json({ order: { ...formatOrder(created), tracking_token: trackingToken } }, 201);
    }

    if (pathname === '/api/orders/track' && method === 'POST') {
      const body = (await request.json()) as any;
      const orderNumber = String(body?.order_number || '').trim();
      const trackingToken = String(body?.tracking_token || '');
      if (!orderNumber || orderNumber.length > 64 || trackingToken.length < 40 || trackingToken.length > 128) {
        return json({ error: 'অর্ডার নম্বর অথবা ট্র্যাকিং কোড সঠিক নয়।' }, 400);
      }
      const tokenHash = await hashTrackingToken(trackingToken);
      const order = await db
        .prepare(
          `SELECT o.order_number, o.status, o.created_at, o.updated_at
           FROM orders o
           INNER JOIN order_tracking_tokens t ON t.order_number = o.order_number
           WHERE UPPER(o.order_number) = UPPER(?) AND t.token_hash = ?
           LIMIT 1`
        )
        .bind(orderNumber, tokenHash)
        .first();
      return json({ orders: order ? [order] : [] });
    }

    if (pathname === '/api/admin/login' && method === 'POST') {
      if (!secret) return json({ error: 'অ্যাডমিন লগইন কনফিগার করা হয়নি।' }, 503);
      const body = (await request.json()) as any;
      const email = String(body?.email || '').trim().toLowerCase();
      const password = String(body?.password || '');
      const settings = await getSettingsMap(db, true);
      const validEmail = (settings.admin_email || env.ADMIN_INITIAL_EMAIL || '').toLowerCase();
      let storedPasswordHash = settings.admin_password_hash || '';
      if (settings.admin_password) {
        storedPasswordHash = storedPasswordHash || (await hashAdminPassword(settings.admin_password));
        await db.batch([
          db.prepare('INSERT OR REPLACE INTO store_settings (key, value) VALUES (?, ?)').bind('admin_password_hash', storedPasswordHash),
          db.prepare("DELETE FROM store_settings WHERE key = 'admin_password'"),
        ]);
      }
      const legacyPassword = storedPasswordHash ? '' : env.ADMIN_INITIAL_PASSWORD || '';
      if (!validEmail || (!storedPasswordHash && !legacyPassword)) {
        return json({ error: 'অ্যাডমিন লগইন কনফিগার করা হয়নি।' }, 503);
      }
      if (email !== validEmail) {
        return json({ error: 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।' }, 401);
      }
      const validPassword = storedPasswordHash
        ? await verifyAdminPassword(password, storedPasswordHash)
        : password === legacyPassword;
      if (!validPassword) {
        return json({ error: 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।' }, 401);
      }
      return json({ token: await signToken(validEmail, secret), email: validEmail });
    }

    if (pathname.startsWith('/api/admin/')) {
      if (!secret) return json({ error: 'অ্যাডমিন লগইন কনফিগার করা হয়নি।' }, 503);
      const auth = request.headers.get('Authorization') || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
      const verified = await verifyToken(token, secret);
      if (!verified) return json({ error: 'অনুমোদন ব্যর্থ হয়েছে।' }, 401);

      if (pathname === '/api/admin/overview' && method === 'GET') {
        const [cats, prods, ords, bans, coups, settings] = await Promise.all([
          db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, id ASC').all(),
          db
            .prepare(
              `SELECT p.*, c.name as category_name, c.slug as category_slug
               FROM products p LEFT JOIN categories c ON p.category_id = c.id ORDER BY p.id DESC`
            )
            .all(),
          db.prepare('SELECT * FROM orders ORDER BY id DESC').all(),
          db.prepare('SELECT * FROM banners ORDER BY sort_order ASC, id ASC').all(),
          db.prepare('SELECT * FROM coupons ORDER BY id DESC').all(),
          getSettingsMap(db, false),
        ]);
        const categories = cats.results || [];
        const products = (prods.results || []).map(formatProduct);
        const orders = (ords.results || []).map(formatOrder);
        const validOrders = orders.filter((o: any) => o.status !== 'cancelled');
        const totalRevenue = validOrders.reduce((s: number, o: any) => s + Number(o.total || 0), 0);

        const categoryMap = new Map<number, { name: string; revenue: number; count: number }>();
        for (const c of categories as any[]) categoryMap.set(c.id, { name: c.name, revenue: 0, count: 0 });
        const prodCat = new Map<number, number>();
        for (const p of products as any[]) prodCat.set(p.id, p.category_id);
        for (const o of validOrders as any[]) {
          for (const item of o.items || []) {
            const cid = prodCat.get(item.product_id);
            if (cid && categoryMap.has(cid)) {
              const entry = categoryMap.get(cid)!;
              entry.revenue += Number(item.price || 0) * Number(item.quantity || 1);
              entry.count += Number(item.quantity || 1);
            }
          }
        }

        return json({
          stats: {
            totalRevenue,
            totalOrders: orders.length,
            pendingOrders: orders.filter((o: any) => o.status === 'pending').length,
            activeProducts: products.filter((p: any) => p.is_active === 1).length,
            lowStockProducts: products.filter((p: any) => p.stock <= 10).length,
            totalCategories: categories.length,
            revenueByCategory: Array.from(categoryMap.values()),
            recentOrders: orders.slice(0, 6),
          },
          categories,
          products,
          orders,
          banners: bans.results || [],
          coupons: coups.results || [],
          settings,
        });
      }

      if (pathname === '/api/admin/products' && method === 'POST') {
        const b = (await request.json()) as any;
        const galleryInput = Array.isArray(b.gallery)
          ? b.gallery.map((u: any) => String(u).trim()).filter(Boolean)
          : b.image_url
          ? [String(b.image_url).trim()]
          : [];
        if (galleryInput.length > 5) {
          return json({ error: 'একটি পণ্যে সর্বোচ্চ ৫টি ছবি যোগ করা যাবে।' }, 400);
        }
        const finalGallery = galleryInput;
        const slug = `${slugify(b.slug || b.name)}-${Date.now().toString().slice(-4)}`;
        const res = await db
          .prepare(
            `INSERT INTO products (
              slug, name, name_bn, category_id, price, compare_price, stock, sku, unit,
              short_desc, description, image_url, gallery_json, variants_json, specs_json, benefits_json, faqs_json, is_featured, is_active
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            slug,
            b.name,
            b.name_bn || b.name,
            Number(b.category_id),
            Number(b.price),
            b.compare_price ? Number(b.compare_price) : null,
            Number(b.stock ?? 0),
            b.sku || `PS-${Date.now().toString().slice(-5)}`,
            b.unit || '',
            b.short_desc || '',
            b.description || '',
            finalGallery[0] || '',
            JSON.stringify(finalGallery),
            JSON.stringify(Array.isArray(b.variants) ? b.variants : []),
            JSON.stringify(Array.isArray(b.specs) ? b.specs : []),
            JSON.stringify(Array.isArray(b.benefits) ? b.benefits : []),
            JSON.stringify(Array.isArray(b.faqs) ? b.faqs : []),
            b.is_featured ? 1 : 0,
            b.is_active === 0 ? 0 : 1
          )
          .run();
        const created = await db
          .prepare('SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.id = ?')
          .bind(res.meta.last_row_id)
          .first();
        return json({ product: formatProduct(created) }, 201);
      }

      const prodMatch = pathname.match(/^\/api\/admin\/products\/(\d+)$/);
      if (prodMatch) {
        const id = Number(prodMatch[1]);
        if (method === 'PUT') {
          const existing = await db.prepare('SELECT * FROM products WHERE id = ?').bind(id).first<any>();
          if (!existing) return json({ error: 'পণ্য খুঁজে পাওয়া যায়নি।' }, 404);
          const b = (await request.json()) as any;
          let nextGalleryJson = existing.gallery_json;
          let nextPrimaryImg = b.image_url ?? existing.image_url;
          if (Array.isArray(b.gallery)) {
            const cleaned = b.gallery.map((u: any) => String(u).trim()).filter(Boolean);
            if (cleaned.length > 5) {
              return json({ error: 'একটি পণ্যে সর্বোচ্চ ৫টি ছবি যোগ করা যাবে।' }, 400);
            }
            nextGalleryJson = JSON.stringify(cleaned);
            if (cleaned.length > 0) nextPrimaryImg = cleaned[0];
          }
          await db
            .prepare(
              `UPDATE products SET
                name = ?, name_bn = ?, category_id = ?, price = ?, compare_price = ?,
                stock = ?, sku = ?, unit = ?, short_desc = ?, description = ?,
                image_url = ?, gallery_json = ?, variants_json = ?, specs_json = ?, benefits_json = ?, faqs_json = ?,
                is_featured = ?, is_active = ?, updated_at = datetime('now')
               WHERE id = ?`
            )
            .bind(
              b.name ?? existing.name,
              b.name_bn ?? existing.name_bn,
              Number(b.category_id ?? existing.category_id),
              Number(b.price ?? existing.price),
              b.compare_price !== undefined ? (b.compare_price ? Number(b.compare_price) : null) : existing.compare_price,
              Number(b.stock ?? existing.stock),
              b.sku ?? existing.sku,
              b.unit ?? existing.unit,
              b.short_desc ?? existing.short_desc,
              b.description ?? existing.description,
              nextPrimaryImg,
              nextGalleryJson,
              b.variants !== undefined ? JSON.stringify(b.variants) : existing.variants_json,
              b.specs !== undefined ? JSON.stringify(b.specs) : existing.specs_json,
              b.benefits !== undefined ? JSON.stringify(b.benefits) : existing.benefits_json,
              b.faqs !== undefined ? JSON.stringify(b.faqs) : existing.faqs_json,
              b.is_featured !== undefined ? (b.is_featured ? 1 : 0) : existing.is_featured,
              b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active,
              id
            )
            .run();
          const updated = await db
            .prepare('SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.id = ?')
            .bind(id)
            .first();
          return json({ product: formatProduct(updated) });
        }
        if (method === 'DELETE') {
          await db.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
          return json({ ok: true });
        }
      }

      if (pathname === '/api/admin/categories' && method === 'POST') {
        const b = (await request.json()) as any;
        const res = await db
          .prepare('INSERT INTO categories (slug, name, name_bn, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(`${slugify(b.slug || b.name)}-${Date.now().toString().slice(-3)}`, b.name, b.name_bn || b.name, b.description || '', Number(b.sort_order ?? 10), b.is_active === 0 ? 0 : 1)
          .run();
        const category = await db.prepare('SELECT * FROM categories WHERE id = ?').bind(res.meta.last_row_id).first();
        return json({ category }, 201);
      }

      const catMatch = pathname.match(/^\/api\/admin\/categories\/(\d+)$/);
      if (catMatch) {
        const id = Number(catMatch[1]);
        if (method === 'PUT') {
          const existing = await db.prepare('SELECT * FROM categories WHERE id = ?').bind(id).first<any>();
          if (!existing) return json({ error: 'ক্যাটাগরি পাওয়া যায়নি।' }, 404);
          const b = (await request.json()) as any;
          await db
            .prepare('UPDATE categories SET name = ?, name_bn = ?, description = ?, sort_order = ?, is_active = ? WHERE id = ?')
            .bind(b.name ?? existing.name, b.name_bn ?? existing.name_bn, b.description ?? existing.description, Number(b.sort_order ?? existing.sort_order), b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active, id)
            .run();
          const category = await db.prepare('SELECT * FROM categories WHERE id = ?').bind(id).first();
          return json({ category });
        }
        if (method === 'DELETE') {
          const linked = await db.prepare('SELECT COUNT(*) as cnt FROM products WHERE category_id = ?').bind(id).first<{ cnt: number }>();
          if (linked && linked.cnt > 0) return json({ error: 'এই ক্যাটাগরির পণ্যগুলো আগে সরিয়ে নিন।' }, 400);
          await db.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
          return json({ ok: true });
        }
      }

      const orderStatusMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)\/status$/);
      if (orderStatusMatch && method === 'PUT') {
        const id = Number(orderStatusMatch[1]);
        const b = (await request.json()) as any;
        await db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").bind(b.status, id).run();
        const order = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first();
        return json({ order: formatOrder(order) });
      }

      const orderDelMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)$/);
      if (orderDelMatch && method === 'DELETE') {
        await db.prepare('DELETE FROM orders WHERE id = ?').bind(Number(orderDelMatch[1])).run();
        return json({ ok: true });
      }

      if (pathname === '/api/admin/banners' && method === 'POST') {
        const countRow = await db.prepare('SELECT COUNT(*) as cnt FROM banners').first<{ cnt: number }>();
        if (countRow && countRow.cnt >= 5) {
          return json({ error: 'সর্বোচ্চ ৫টি ব্যানার যোগ করা যাবে। নতুন ব্যানার যোগ করতে আগের একটি ডিলিট করুন।' }, 400);
        }
        const b = (await request.json()) as any;
        const res = await db
          .prepare('INSERT INTO banners (title, title_bn, subtitle, subtitle_bn, cta_text, cta_category, image_url, kicker_text, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(b.title || '', b.title_bn || b.title || '', b.subtitle || '', b.subtitle_bn || b.subtitle || '', b.cta_text || 'সকল পণ্য দেখুন', b.cta_category || 'all', b.image_url || '', b.kicker_text || '', b.is_active === 0 ? 0 : 1, Number(b.sort_order ?? 1))
          .run();
        const banner = await db.prepare('SELECT * FROM banners WHERE id = ?').bind(res.meta.last_row_id).first();
        return json({ banner }, 201);
      }

      const bannerMatch = pathname.match(/^\/api\/admin\/banners\/(\d+)$/);
      if (bannerMatch) {
        const id = Number(bannerMatch[1]);
        if (method === 'PUT') {
          const existing = await db.prepare('SELECT * FROM banners WHERE id = ?').bind(id).first<any>();
          if (!existing) return json({ error: 'ব্যানার পাওয়া যায়নি।' }, 404);
          const b = (await request.json()) as any;
          await db
            .prepare('UPDATE banners SET title = ?, title_bn = ?, subtitle = ?, subtitle_bn = ?, cta_text = ?, cta_category = ?, image_url = ?, kicker_text = ?, is_active = ?, sort_order = ? WHERE id = ?')
            .bind(b.title ?? existing.title, b.title_bn ?? existing.title_bn, b.subtitle ?? existing.subtitle, b.subtitle_bn ?? existing.subtitle_bn, b.cta_text ?? existing.cta_text, b.cta_category ?? existing.cta_category, b.image_url ?? existing.image_url, b.kicker_text ?? existing.kicker_text, b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active, Number(b.sort_order ?? existing.sort_order), id)
            .run();
          const banner = await db.prepare('SELECT * FROM banners WHERE id = ?').bind(id).first();
          return json({ banner });
        }
        if (method === 'DELETE') {
          await db.prepare('DELETE FROM banners WHERE id = ?').bind(id).run();
          return json({ ok: true });
        }
      }

      if (pathname === '/api/admin/coupons' && method === 'POST') {
        const b = (await request.json()) as any;
        const res = await db
          .prepare('INSERT INTO coupons (code, discount_type, discount_value, min_order, max_uses, is_active, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(String(b.code || '').toUpperCase(), b.discount_type === 'fixed' ? 'fixed' : 'percent', Number(b.discount_value || 0), Number(b.min_order || 0), Number(b.max_uses || 0), b.is_active === 0 ? 0 : 1, b.expires_at || null)
          .run();
        const coupon = await db.prepare('SELECT * FROM coupons WHERE id = ?').bind(res.meta.last_row_id).first();
        return json({ coupon }, 201);
      }

      const couponMatch = pathname.match(/^\/api\/admin\/coupons\/(\d+)$/);
      if (couponMatch) {
        const id = Number(couponMatch[1]);
        if (method === 'PUT') {
          const existing = await db.prepare('SELECT * FROM coupons WHERE id = ?').bind(id).first<any>();
          if (!existing) return json({ error: 'কুপন পাওয়া যায়নি।' }, 404);
          const b = (await request.json()) as any;
          await db
            .prepare('UPDATE coupons SET discount_type = ?, discount_value = ?, min_order = ?, max_uses = ?, is_active = ? WHERE id = ?')
            .bind(b.discount_type ?? existing.discount_type, Number(b.discount_value ?? existing.discount_value), Number(b.min_order ?? existing.min_order), Number(b.max_uses ?? existing.max_uses), b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active, id)
            .run();
          const coupon = await db.prepare('SELECT * FROM coupons WHERE id = ?').bind(id).first();
          return json({ coupon });
        }
        if (method === 'DELETE') {
          await db.prepare('DELETE FROM coupons WHERE id = ?').bind(id).run();
          return json({ ok: true });
        }
      }

      if (pathname === '/api/admin/settings' && method === 'PUT') {
        const b = (await request.json()) as any;
        const allowed = ['store_name', 'store_name_bn', 'tagline', 'announcement_text', 'announcement_active', 'helpline_phone', 'support_email', 'office_address', 'dhaka_delivery_fee', 'outside_delivery_fee', 'free_delivery_min', 'bkash_number', 'nagad_number', 'rocket_number', 'cod_enabled'];
        const stmts: D1PreparedStatement[] = [];
        for (const k of allowed) {
          if (b[k] !== undefined) stmts.push(db.prepare('INSERT OR REPLACE INTO store_settings (key, value) VALUES (?, ?)').bind(k, String(b[k])));
        }
        if (b.new_admin_password !== undefined && String(b.new_admin_password).trim()) {
          const newPassword = String(b.new_admin_password).trim();
          if (newPassword.length < 12) {
            return json({ error: 'নতুন পাসওয়ার্ড কমপক্ষে ১২ অক্ষরের হতে হবে।' }, 400);
          }
          const passwordHash = await hashAdminPassword(newPassword);
          stmts.push(
            db.prepare('INSERT OR REPLACE INTO store_settings (key, value) VALUES (?, ?)').bind('admin_password_hash', passwordHash),
            db.prepare("DELETE FROM store_settings WHERE key = 'admin_password'")
          );
        }
        if (stmts.length > 0) await db.batch(stmts);
        return json({ settings: await getSettingsMap(db, false) });
      }
    }

    return json({ error: 'Not found' }, 404);
  } catch (err: any) {
    return json({ error: err?.message || 'Internal edge error' }, 500);
  }
};
