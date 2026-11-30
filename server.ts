import crypto from 'crypto';
import Database from 'better-sqlite3';
import dotenv from 'dotenv';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { generateTrackingToken, hashAdminPassword, hashTrackingToken, verifyAdminPassword } from './src/utils/security';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const TOKEN_SECRET = process.env.ADMIN_TOKEN_SECRET || '';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const dbPath = path.join(dataDir, 'ponno_samoggri.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initDatabase() {
  const schemaPath = path.resolve(process.cwd(), 'd1/schema.sql');
  const seedPath = path.resolve(process.cwd(), 'd1/seed.sql');

  // Check if upgrading from v1 non-grocery schema
  let needsFreshGrocerySeed = false;
  try {
    const tbl = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='store_settings'")
      .get() as { name: string } | undefined;
    if (!tbl) {
      needsFreshGrocerySeed = true;
    } else {
      const ver = db.prepare("SELECT value FROM store_settings WHERE key = 'schema_version'").get() as
        | { value: string }
        | undefined;
      if (!ver || ver.value !== 'grocery_v2') {
        needsFreshGrocerySeed = true;
      }
    }
  } catch {
    needsFreshGrocerySeed = true;
  }

  if (needsFreshGrocerySeed) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      DROP TABLE IF EXISTS orders;
      DROP TABLE IF EXISTS products;
      DROP TABLE IF EXISTS categories;
      DROP TABLE IF EXISTS banners;
      DROP TABLE IF EXISTS coupons;
      DROP TABLE IF EXISTS store_settings;
      PRAGMA foreign_keys = ON;
    `);
  }

  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schemaSql);

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM categories').get() as { cnt: number };
  if (countRow.cnt === 0) {
    const seedSql = fs.readFileSync(seedPath, 'utf8');
    db.exec(seedSql);
  }
}

initDatabase();

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `item-${Date.now()}`
  );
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

function getSettingsMap(includeSensitive = false): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM store_settings').all() as { key: string; value: string }[];
  const map: Record<string, string> = {};
  for (const r of rows) {
    if (!includeSensitive && (r.key === 'admin_password' || r.key === 'admin_password_hash' || r.key === 'admin_email')) {
      continue;
    }
    map[r.key] = r.value;
  }
  return map;
}

function signToken(email: string): string {
  if (!TOKEN_SECRET) {
    throw new Error('ADMIN_TOKEN_SECRET must be set before admin login is available.');
  }
  const payload = Buffer.from(
    JSON.stringify({ email, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): { email: string } | null {
  if (!TOKEN_SECRET) return null;
  try {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    return { email: decoded.email };
  } catch {
    return null;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  const verified = verifyToken(token);
  if (!verified) {
    res.status(401).json({ error: 'অনুমোদন ব্যর্থ হয়েছে। অনুগ্রহ করে অ্যাডমিন প্যানেলে লগইন করুন।' });
    return;
  }
  next();
}

const app = express();
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, engine: 'sqlite-d1-compatible', version: 'grocery_v2' });
});

app.get('/api/storefront', (_req, res) => {
  try {
    const categories = db
      .prepare('SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
      .all();

    const productsRaw = db
      .prepare(
        `SELECT p.*, c.name as category_name, c.slug as category_slug
         FROM products p
         JOIN categories c ON p.category_id = c.id
         WHERE p.is_active = 1 AND c.is_active = 1
         ORDER BY p.is_featured DESC, p.id DESC`
      )
      .all();

    const banners = db
      .prepare('SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order ASC, id ASC LIMIT 5')
      .all();

    const settings = getSettingsMap(false);

    res.json({
      categories,
      products: productsRaw.map(formatProduct),
      banners,
      settings,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'স্টোরফ্রন্ট লোড করা যায়নি' });
  }
});

app.post('/api/coupons/validate', (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  const subtotal = Number(req.body?.subtotal || 0);
  if (!code) {
    res.status(400).json({ error: 'অনুগ্রহ করে একটি কুপন কোড লিখুন।' });
    return;
  }
  const coupon = db.prepare('SELECT * FROM coupons WHERE UPPER(code) = ? AND is_active = 1').get(code) as any;
  if (!coupon) {
    res.status(404).json({ error: 'ভুল বা মেয়াদোত্তীর্ণ কুপন কোড।' });
    return;
  }
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'এই কুপনের মেয়াদ শেষ হয়ে গেছে।' });
    return;
  }
  if (coupon.used_count >= coupon.max_uses) {
    res.status(400).json({ error: 'এই কুপনের ব্যবহারের সীমা শেষ হয়েছে।' });
    return;
  }
  if (subtotal < coupon.min_order) {
    res.status(400).json({ error: `${coupon.code} ব্যবহার করতে ন্যূনতম ৳${coupon.min_order} টাকার অর্ডার করতে হবে।` });
    return;
  }
  const discountAmount =
    coupon.discount_type === 'percent'
      ? Math.round((subtotal * coupon.discount_value) / 100)
      : Math.min(subtotal, Math.round(coupon.discount_value));

  res.json({
    valid: true,
    code: coupon.code,
    discount_type: coupon.discount_type,
    discount_value: coupon.discount_value,
    discount_amount: discountAmount,
  });
});

app.post('/api/orders', async (req, res) => {
  try {
    const body = req.body || {};
    const customerName = String(body.customer_name || '').trim();
    const customerPhone = String(body.customer_phone || '').trim();
    const customerEmail = String(body.customer_email || '').trim();
    const division = String(body.division || '').trim();
    const district = String(body.district || '').trim();
    const address = String(body.address || '').trim();
    const deliveryZone = body.delivery_zone === 'outside' ? 'outside' : 'khulna';
    const paymentMethod = ['cod', 'bkash', 'nagad', 'rocket'].includes(body.payment_method)
      ? body.payment_method
      : 'cod';
    const paymentTrxId = String(body.payment_trx_id || '').trim();
    const couponCode = String(body.coupon_code || '').trim().toUpperCase();
    const notes = String(body.notes || '').trim();
    const requestedItems = Array.isArray(body.items) ? body.items : [];

    if (!customerName || !customerPhone || !division || !district || !address) {
      res.status(400).json({ error: 'অনুগ্রহ করে নাম, মোবাইল নম্বর এবং ডেলিভারির সম্পূর্ণ ঠিকানা দিন।' });
      return;
    }
    if (requestedItems.length === 0) {
      res.status(400).json({ error: 'আপনার শপিং ব্যাগ খালি।' });
      return;
    }
    if (paymentMethod !== 'cod' && !paymentTrxId) {
      res.status(400).json({ error: 'অনুগ্রহ করে মোবাইল ব্যাংকিং ট্রানজেকশন আইডি (TrxID) লিখুন।' });
      return;
    }

    const trackingToken = generateTrackingToken();
    const trackingTokenHash = await hashTrackingToken(trackingToken);
    const createOrderTx = db.transaction(() => {
      const settings = getSettingsMap(false);
      const khulnaFee = Number(settings.dhaka_delivery_fee || 0);
      const outsideFee = Number(settings.outside_delivery_fee || 0);
      const freeMin = Number(settings.free_delivery_min || Number.POSITIVE_INFINITY);

      let subtotal = 0;
      const verifiedItems: any[] = [];

      for (const item of requestedItems) {
        const productId = Number(item.product_id);
        const qty = Math.max(1, Math.min(99, Number(item.quantity || 1)));
        const variant = String(item.variant || '').trim();

        const prod = db.prepare('SELECT * FROM products WHERE id = ? AND is_active = 1').get(productId) as any;
        if (!prod) {
          throw new Error('নির্বাচিত পণ্যটি বর্তমানে পাওয়া যাচ্ছে না।');
        }
        if (prod.stock < qty) {
          throw new Error(`"${prod.name}" এর স্টক সীমিত (মাত্র ${prod.stock}টি আছে)।`);
        }

        subtotal += Number(prod.price) * qty;
        verifiedItems.push({
          product_id: prod.id,
          name: prod.name,
          name_bn: prod.name_bn,
          sku: prod.sku,
          variant,
          price: Number(prod.price),
          quantity: qty,
          image_url: prod.image_url,
        });

        db.prepare("UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ?").run(
          qty,
          prod.id
        );
      }

      const deliveryFee = subtotal >= freeMin ? 0 : deliveryZone === 'khulna' ? khulnaFee : outsideFee;

      let discountAmount = 0;
      let appliedCoupon = '';
      if (couponCode) {
        const coupon = db
          .prepare('SELECT * FROM coupons WHERE UPPER(code) = ? AND is_active = 1')
          .get(couponCode) as any;
        if (
          coupon &&
          subtotal >= coupon.min_order &&
          coupon.used_count < coupon.max_uses &&
          (!coupon.expires_at || new Date(coupon.expires_at).getTime() >= Date.now())
        ) {
          discountAmount =
            coupon.discount_type === 'percent'
              ? Math.round((subtotal * coupon.discount_value) / 100)
              : Math.min(subtotal, Math.round(coupon.discount_value));
          appliedCoupon = coupon.code;
          db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?').run(coupon.id);
        }
      }

      const total = Math.max(0, subtotal + deliveryFee - discountAmount);
      const orderNumber = `PS-${new Date().getFullYear()}-${crypto.randomBytes(9).toString('hex').toUpperCase()}`;

      const info = db
        .prepare(
          `INSERT INTO orders (
            order_number, customer_name, customer_phone, customer_email,
            division, district, address, delivery_zone,
            payment_method, payment_trx_id, subtotal, delivery_fee,
            discount_amount, coupon_code, total, status, notes, items_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
        )
        .run(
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

      db.prepare('INSERT INTO order_tracking_tokens (order_number, token_hash) VALUES (?, ?)').run(
        orderNumber,
        trackingTokenHash
      );
      const created = db.prepare('SELECT * FROM orders WHERE id = ?').get(info.lastInsertRowid);
      return { ...formatOrder(created), tracking_token: trackingToken };
    });

    const order = createOrderTx();
    res.status(201).json({ order });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'অর্ডার সম্পন্ন করা যায়নি।' });
  }
});

app.post('/api/orders/track', async (req, res, next) => {
  const orderNumber = String(req.body?.order_number || '').trim();
  const trackingToken = String(req.body?.tracking_token || '');
  if (!orderNumber || orderNumber.length > 64 || trackingToken.length < 40 || trackingToken.length > 128) {
    res.status(400).json({ error: 'অর্ডার নম্বর অথবা ট্র্যাকিং কোড সঠিক নয়।' });
    return;
  }
  try {
    const tokenHash = await hashTrackingToken(trackingToken);
    const order = db
      .prepare(
        `SELECT o.order_number, o.status, o.created_at, o.updated_at
         FROM orders o
         INNER JOIN order_tracking_tokens t ON t.order_number = o.order_number
         WHERE UPPER(o.order_number) = UPPER(?) AND t.token_hash = ?
         LIMIT 1`
      )
      .get(orderNumber, tokenHash);
    res.json({ orders: order ? [order] : [] });
  } catch (error) {
    next(error);
  }
});

app.post('/api/admin/login', async (req, res, next) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const settings = getSettingsMap(true);
  const validEmail = (settings.admin_email || process.env.ADMIN_INITIAL_EMAIL || '').toLowerCase();
  let storedPasswordHash = settings.admin_password_hash || '';

  if (!TOKEN_SECRET) {
    res.status(503).json({ error: 'অ্যাডমিন লগইন কনফিগার করা হয়নি।' });
    return;
  }
  try {
    if (settings.admin_password) {
      storedPasswordHash = storedPasswordHash || (await hashAdminPassword(settings.admin_password));
      const migratePassword = db.transaction(() => {
        db.prepare('INSERT OR REPLACE INTO store_settings (key, value) VALUES (?, ?)').run(
          'admin_password_hash',
          storedPasswordHash
        );
        db.prepare("DELETE FROM store_settings WHERE key = 'admin_password'").run();
      });
      migratePassword();
    }
    const legacyPassword = storedPasswordHash ? '' : process.env.ADMIN_INITIAL_PASSWORD || '';
    if (!validEmail || (!storedPasswordHash && !legacyPassword)) {
      res.status(503).json({ error: 'অ্যাডমিন লগইন কনফিগার করা হয়নি।' });
      return;
    }
    if (email !== validEmail) {
      res.status(401).json({ error: 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।' });
      return;
    }
    const validPassword = storedPasswordHash
      ? await verifyAdminPassword(password, storedPasswordHash)
      : password === legacyPassword;
    if (!validPassword) {
      res.status(401).json({ error: 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।' });
      return;
    }
    const token = signToken(validEmail);
    res.json({ token, email: validEmail });
  } catch (error) {
    next(error);
  }
});

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  try {
    const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, id ASC').all();
    const productsRaw = db
      .prepare(
        `SELECT p.*, c.name as category_name, c.slug as category_slug
         FROM products p
         LEFT JOIN categories c ON p.category_id = c.id
         ORDER BY p.id DESC`
      )
      .all();
    const ordersRaw = db.prepare('SELECT * FROM orders ORDER BY id DESC').all();
    const banners = db.prepare('SELECT * FROM banners ORDER BY sort_order ASC, id ASC').all();
    const coupons = db.prepare('SELECT * FROM coupons ORDER BY id DESC').all();
    const settings = getSettingsMap(false);

    const products = productsRaw.map(formatProduct);
    const orders = ordersRaw.map(formatOrder);

    const validOrders = orders.filter((o: any) => o.status !== 'cancelled');
    const totalRevenue = validOrders.reduce((sum: number, o: any) => sum + Number(o.total || 0), 0);
    const pendingOrders = orders.filter((o: any) => o.status === 'pending').length;
    const activeProducts = products.filter((p: any) => p.is_active === 1).length;
    const lowStockProducts = products.filter((p: any) => p.stock <= 10).length;

    const categoryMap = new Map<number, { name: string; revenue: number; count: number }>();
    for (const c of categories as any[]) {
      categoryMap.set(c.id, { name: c.name, revenue: 0, count: 0 });
    }
    const productCatMap = new Map<number, number>();
    for (const p of products as any[]) {
      productCatMap.set(p.id, p.category_id);
    }
    for (const o of validOrders as any[]) {
      for (const item of o.items || []) {
        const catId = productCatMap.get(item.product_id);
        if (catId && categoryMap.has(catId)) {
          const entry = categoryMap.get(catId)!;
          entry.revenue += Number(item.price || 0) * Number(item.quantity || 1);
          entry.count += Number(item.quantity || 1);
        }
      }
    }

    res.json({
      stats: {
        totalRevenue,
        totalOrders: orders.length,
        pendingOrders,
        activeProducts,
        lowStockProducts,
        totalCategories: categories.length,
        revenueByCategory: Array.from(categoryMap.values()),
        recentOrders: orders.slice(0, 6),
      },
      categories,
      products,
      orders,
      banners,
      coupons,
      settings,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'অ্যাডমিন ডাটা লোড করা যায়নি' });
  }
});

// Admin Products CRUD (Max 5 images enforced)
app.post('/api/admin/products', requireAdmin, (req, res) => {
  try {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    const categoryId = Number(b.category_id);
    const price = Number(b.price);
    if (!name || !categoryId || Number.isNaN(price)) {
      res.status(400).json({ error: 'পণ্যের নাম, ক্যাটাগরি এবং দাম আবশ্যক।' });
      return;
    }

    const galleryInput = Array.isArray(b.gallery)
      ? b.gallery.map((u: any) => String(u).trim()).filter(Boolean)
      : b.image_url
      ? [String(b.image_url).trim()]
      : [];
    if (galleryInput.length > 5) {
      res.status(400).json({ error: 'একটি পণ্যে সর্বোচ্চ ৫টি ছবি যোগ করা যাবে।' });
      return;
    }
    const finalGallery = galleryInput;

    const baseSlug = slugify(b.slug || name);
    const existingSlug = db.prepare('SELECT id FROM products WHERE slug = ?').get(baseSlug);
    const finalSlug = existingSlug ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    const info = db
      .prepare(
        `INSERT INTO products (
          slug, name, name_bn, category_id, price, compare_price, stock, sku, unit,
          short_desc, description, image_url, gallery_json, variants_json, specs_json, benefits_json, faqs_json, is_featured, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        finalSlug,
        name,
        String(b.name_bn || name),
        categoryId,
        price,
        b.compare_price ? Number(b.compare_price) : null,
        Number(b.stock ?? 0),
        String(b.sku || `PS-${Date.now().toString().slice(-5)}`),
        String(b.unit || ''),
        String(b.short_desc || ''),
        String(b.description || ''),
        finalGallery[0] || '',
        JSON.stringify(finalGallery),
        JSON.stringify(Array.isArray(b.variants) ? b.variants : []),
        JSON.stringify(Array.isArray(b.specs) ? b.specs : []),
        JSON.stringify(Array.isArray(b.benefits) ? b.benefits : []),
        JSON.stringify(Array.isArray(b.faqs) ? b.faqs : []),
        b.is_featured ? 1 : 0,
        b.is_active === 0 ? 0 : 1
      );

    const created = db
      .prepare(
        `SELECT p.*, c.name as category_name, c.slug as category_slug
         FROM products p LEFT JOIN categories c ON p.category_id = c.id
         WHERE p.id = ?`
      )
      .get(info.lastInsertRowid);
    res.status(201).json({ product: formatProduct(created) });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'পণ্য তৈরি করা যায়নি' });
  }
});

app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as any;
    if (!existing) {
      res.status(404).json({ error: 'পণ্য খুঁজে পাওয়া যায়নি।' });
      return;
    }
    const b = req.body || {};

    let nextGalleryJson = existing.gallery_json;
    let nextPrimaryImg = b.image_url ?? existing.image_url;
    if (Array.isArray(b.gallery)) {
      const cleaned = b.gallery.map((u: any) => String(u).trim()).filter(Boolean);
      if (cleaned.length > 5) {
        res.status(400).json({ error: 'একটি পণ্যে সর্বোচ্চ ৫টি ছবি যোগ করা যাবে।' });
        return;
      }
      nextGalleryJson = JSON.stringify(cleaned);
      if (cleaned.length > 0) {
        nextPrimaryImg = cleaned[0];
      }
    }

    db.prepare(
      `UPDATE products SET
        name = ?, name_bn = ?, category_id = ?, price = ?, compare_price = ?,
        stock = ?, sku = ?, unit = ?, short_desc = ?, description = ?,
        image_url = ?, gallery_json = ?, variants_json = ?, specs_json = ?, benefits_json = ?, faqs_json = ?,
        is_featured = ?, is_active = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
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
    );

    const updated = db
      .prepare(
        `SELECT p.*, c.name as category_name, c.slug as category_slug
         FROM products p LEFT JOIN categories c ON p.category_id = c.id
         WHERE p.id = ?`
      )
      .get(id);
    res.json({ product: formatProduct(updated) });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'পণ্য আপডেট করা যায়নি' });
  }
});

app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM products WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// Admin Categories CRUD
app.post('/api/admin/categories', requireAdmin, (req, res) => {
  try {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'ক্যাটাগরির নাম আবশ্যক।' });
      return;
    }
    const baseSlug = slugify(b.slug || name);
    const existing = db.prepare('SELECT id FROM categories WHERE slug = ?').get(baseSlug);
    const finalSlug = existing ? `${baseSlug}-${Date.now().toString().slice(-3)}` : baseSlug;

    const info = db
      .prepare(
        `INSERT INTO categories (slug, name, name_bn, description, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        finalSlug,
        name,
        String(b.name_bn || name),
        String(b.description || ''),
        Number(b.sort_order ?? 10),
        b.is_active === 0 ? 0 : 1
      );
    const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ category });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'ক্যাটাগরি তৈরি করা যায়নি' });
  }
});

app.put('/api/admin/categories/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'ক্যাটাগরি পাওয়া যায়নি।' });
    return;
  }
  const b = req.body || {};
  db.prepare(
    `UPDATE categories SET name = ?, name_bn = ?, description = ?, sort_order = ?, is_active = ? WHERE id = ?`
  ).run(
    b.name ?? existing.name,
    b.name_bn ?? existing.name_bn,
    b.description ?? existing.description,
    Number(b.sort_order ?? existing.sort_order),
    b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active,
    id
  );
  const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  res.json({ category });
});

app.delete('/api/admin/categories/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const linked = db.prepare('SELECT COUNT(*) as cnt FROM products WHERE category_id = ?').get(id) as { cnt: number };
  if (linked.cnt > 0) {
    res.status(400).json({ error: `এই ক্যাটাগরিতে ${linked.cnt}টি পণ্য রয়েছে। আগে সেগুলো সরিয়ে নিন।` });
    return;
  }
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Admin Orders Management
app.put('/api/admin/orders/:id/status', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || '');
  const allowed = ['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];
  if (!allowed.includes(status)) {
    res.status(400).json({ error: 'সঠিক স্ট্যাটাস নির্বাচন করুন।' });
    return;
  }
  db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, id);
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  res.json({ order: formatOrder(order) });
});

app.delete('/api/admin/orders/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM orders WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// Admin Banners Management (Max 5 banners strictly enforced)
app.post('/api/admin/banners', requireAdmin, (req, res) => {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM banners').get() as { cnt: number };
  if (countRow.cnt >= 5) {
    res.status(400).json({ error: 'সর্বোচ্চ ৫টি ব্যানার যোগ করা যাবে। নতুন ব্যানার যোগ করতে আগের একটি ডিলিট করুন।' });
    return;
  }
  const b = req.body || {};
  const info = db
    .prepare(
      `INSERT INTO banners (title, title_bn, subtitle, subtitle_bn, cta_text, cta_category, image_url, kicker_text, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(b.title || 'নতুন ব্যানার'),
      String(b.title_bn || b.title || ''),
      String(b.subtitle || ''),
      String(b.subtitle_bn || b.subtitle || ''),
      String(b.cta_text || 'সকল পণ্য দেখুন'),
      String(b.cta_category || 'all'),
      String(b.image_url || ''),
      String(b.kicker_text || ''),
      b.is_active === 0 ? 0 : 1,
      Number(b.sort_order ?? 1)
    );
  const banner = db.prepare('SELECT * FROM banners WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ banner });
});

app.put('/api/admin/banners/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM banners WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'ব্যানার পাওয়া যায়নি।' });
    return;
  }
  const b = req.body || {};
  db.prepare(
    `UPDATE banners SET
      title = ?, title_bn = ?, subtitle = ?, subtitle_bn = ?,
      cta_text = ?, cta_category = ?, image_url = ?, kicker_text = ?,
      is_active = ?, sort_order = ?
     WHERE id = ?`
  ).run(
    b.title ?? existing.title,
    b.title_bn ?? existing.title_bn,
    b.subtitle ?? existing.subtitle,
    b.subtitle_bn ?? existing.subtitle_bn,
    b.cta_text ?? existing.cta_text,
    b.cta_category ?? existing.cta_category,
    b.image_url ?? existing.image_url,
    b.kicker_text ?? existing.kicker_text,
    b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active,
    Number(b.sort_order ?? existing.sort_order),
    id
  );
  const banner = db.prepare('SELECT * FROM banners WHERE id = ?').get(id);
  res.json({ banner });
});

app.delete('/api/admin/banners/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM banners WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// Admin Coupons Management
app.post('/api/admin/coupons', requireAdmin, (req, res) => {
  try {
    const b = req.body || {};
    const code = String(b.code || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'কুপন কোড লিখুন।' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO coupons (code, discount_type, discount_value, min_order, max_uses, is_active, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        b.discount_type === 'fixed' ? 'fixed' : 'percent',
        Number(b.discount_value || 0),
        Number(b.min_order || 0),
        Number(b.max_uses || 0),
        b.is_active === 0 ? 0 : 1,
        b.expires_at || null
      );
    const coupon = db.prepare('SELECT * FROM coupons WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ coupon });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'কুপন তৈরি করা যায়নি' });
  }
});

app.put('/api/admin/coupons/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM coupons WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'কুপন পাওয়া যায়নি।' });
    return;
  }
  const b = req.body || {};
  db.prepare(
    `UPDATE coupons SET discount_type = ?, discount_value = ?, min_order = ?, max_uses = ?, is_active = ? WHERE id = ?`
  ).run(
    b.discount_type ?? existing.discount_type,
    Number(b.discount_value ?? existing.discount_value),
    Number(b.min_order ?? existing.min_order),
    Number(b.max_uses ?? existing.max_uses),
    b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active,
    id
  );
  const coupon = db.prepare('SELECT * FROM coupons WHERE id = ?').get(id);
  res.json({ coupon });
});

app.delete('/api/admin/coupons/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM coupons WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// Admin Store Settings
app.put('/api/admin/settings', requireAdmin, async (req, res, next) => {
  const b = req.body || {};
  const newPassword = b.new_admin_password === undefined ? '' : String(b.new_admin_password).trim();
  if (newPassword && newPassword.length < 12) {
    res.status(400).json({ error: 'নতুন পাসওয়ার্ড কমপক্ষে ১২ অক্ষরের হতে হবে।' });
    return;
  }
  try {
    const passwordHash = newPassword ? await hashAdminPassword(newPassword) : '';
    const allowedKeys = [
      'store_name',
      'store_name_bn',
      'tagline',
      'announcement_text',
      'announcement_active',
      'helpline_phone',
      'support_email',
      'office_address',
      'dhaka_delivery_fee',
      'outside_delivery_fee',
      'free_delivery_min',
      'bkash_number',
      'nagad_number',
      'rocket_number',
      'cod_enabled',
    ];
    const stmt = db.prepare('INSERT OR REPLACE INTO store_settings (key, value) VALUES (?, ?)');
    const tx = db.transaction(() => {
      for (const k of allowedKeys) {
        if (b[k] !== undefined) {
          stmt.run(k, String(b[k]));
        }
      }
      if (passwordHash) {
        stmt.run('admin_password_hash', passwordHash);
        db.prepare("DELETE FROM store_settings WHERE key = 'admin_password'").run();
      }
    });
    tx();
    res.json({ settings: getSettingsMap(false) });
  } catch (error) {
    next(error);
  }
});

app.get('/api/admin/export-sql', requireAdmin, (_req, res) => {
  const esc = (val: any) => {
    if (val === null || val === undefined) return 'NULL';
    if (typeof val === 'number') return String(val);
    return `'${String(val).replace(/'/g, "''")}'`;
  };
  const lines: string[] = ['-- Ponno Samoggri Live D1 Database Export', ''];

  const cats = db.prepare('SELECT * FROM categories').all() as any[];
  for (const c of cats) {
    lines.push(
      `INSERT OR REPLACE INTO categories (id, slug, name, name_bn, description, sort_order, is_active) VALUES (${c.id}, ${esc(c.slug)}, ${esc(c.name)}, ${esc(c.name_bn)}, ${esc(c.description)}, ${c.sort_order}, ${c.is_active});`
    );
  }
  lines.push('');
  const prods = db.prepare('SELECT * FROM products').all() as any[];
  for (const p of prods) {
    lines.push(
      `INSERT OR REPLACE INTO products (id, slug, name, name_bn, category_id, price, compare_price, stock, sku, unit, short_desc, description, image_url, gallery_json, variants_json, specs_json, benefits_json, faqs_json, is_featured, is_active, created_at, updated_at) VALUES (${p.id}, ${esc(p.slug)}, ${esc(p.name)}, ${esc(p.name_bn)}, ${p.category_id}, ${p.price}, ${esc(p.compare_price)}, ${p.stock}, ${esc(p.sku)}, ${esc(p.unit)}, ${esc(p.short_desc)}, ${esc(p.description)}, ${esc(p.image_url)}, ${esc(p.gallery_json)}, ${esc(p.variants_json)}, ${esc(p.specs_json)}, ${esc(p.benefits_json)}, ${esc(p.faqs_json)}, ${p.is_featured}, ${p.is_active}, ${esc(p.created_at)}, ${esc(p.updated_at)});`
    );
  }
  lines.push('');
  const banners = db.prepare('SELECT * FROM banners').all() as any[];
  for (const b of banners) {
    lines.push(
      `INSERT OR REPLACE INTO banners (id, title, title_bn, subtitle, subtitle_bn, cta_text, cta_category, image_url, kicker_text, is_active, sort_order) VALUES (${b.id}, ${esc(b.title)}, ${esc(b.title_bn)}, ${esc(b.subtitle)}, ${esc(b.subtitle_bn)}, ${esc(b.cta_text)}, ${esc(b.cta_category)}, ${esc(b.image_url)}, ${esc(b.kicker_text)}, ${b.is_active}, ${b.sort_order});`
    );
  }
  lines.push('');
  const settings = db.prepare('SELECT * FROM store_settings').all() as any[];
  for (const s of settings) {
    lines.push(`INSERT OR REPLACE INTO store_settings (key, value) VALUES (${esc(s.key)}, ${esc(s.value)});`);
  }

  res.setHeader('Content-Type', 'application/sql; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ponno-samoggri-d1-backup.sql"');
  res.send(lines.join('\n'));
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '7d' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ponno Samoggri server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
