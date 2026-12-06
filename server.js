// Shopverse — multi-vendor marketplace (inspired by MERN Marketplace). Run: node server.js
const { createApp, openDb, USERS_SQL, mountAuth, seedUser, need, fail, page } = require('./lib/core');
const paystack = require('./lib/paystack');
const images = require('./images.json');

const db = openDb(__dirname, USERS_SQL + `
CREATE TABLE IF NOT EXISTS shops (id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, description TEXT, image TEXT, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY, shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL, description TEXT, category TEXT NOT NULL, price REAL NOT NULL CHECK(price >= 0),
  quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0), image TEXT, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES users(id),
  customer_name TEXT, address TEXT NOT NULL, phone TEXT NOT NULL, total REAL NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'cod', payment_status TEXT NOT NULL DEFAULT 'unpaid', payment_ref TEXT UNIQUE, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS order_items (id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER, shop_id INTEGER NOT NULL, name TEXT NOT NULL, image TEXT, price REAL NOT NULL, qty INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'Not processed');
CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id), rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5), comment TEXT,
  created_at TEXT DEFAULT (datetime('now')), UNIQUE(product_id, user_id));
`);

const app = createApp({ dir: __dirname, name: 'Shopverse', port: 3001, images });
mountAuth(app, db, { roles: ['buyer', 'seller'] });
const STATUSES = ['Not processed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

const ownShop = (req, id) => {
  const s = db.get('SELECT * FROM shops WHERE id = ?', id) || fail(404, 'Shop not found');
  if (s.owner_id !== req.user.id) fail(403, 'This is not your shop');
  return s;
};
const PRODUCT_SELECT = `SELECT p.*, s.name AS shop_name,
  (SELECT ROUND(AVG(rating),1) FROM reviews r WHERE r.product_id = p.id) AS rating,
  (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) AS reviews
  FROM products p JOIN shops s ON s.id = p.shop_id`;

// ----- catalogue -----
app.get('/products', (req) => {
  const { q, category, shop, sort } = req.query; const { limit, offset } = page(req.query, 24);
  const where = []; const args = [];
  if (q) { where.push('(p.name LIKE ? OR p.description LIKE ?)'); args.push(`%${q}%`, `%${q}%`); }
  if (category) { where.push('p.category = ?'); args.push(category); }
  if (shop) { where.push('p.shop_id = ?'); args.push(shop); }
  if (req.query.min) { where.push('p.price >= ?'); args.push(Number(req.query.min)); }
  if (req.query.max) { where.push('p.price <= ?'); args.push(Number(req.query.max)); }
  const order = { price_asc: 'p.price ASC', price_desc: 'p.price DESC', rating: 'rating DESC NULLS LAST' }[sort] || 'p.created_at DESC, p.id DESC';
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  return { items: db.all(`${PRODUCT_SELECT}${w} ORDER BY ${order} LIMIT ? OFFSET ?`, ...args, limit, offset),
    total: db.get(`SELECT COUNT(*) n FROM products p${w}`, ...args).n };
});
app.get('/categories', () => db.all('SELECT category AS name, COUNT(*) AS count FROM products GROUP BY category ORDER BY count DESC'));
app.get('/products/:id', (req) => {
  const p = db.get(`${PRODUCT_SELECT} WHERE p.id = ?`, req.params.id) || fail(404, 'Product not found');
  p.reviewList = db.all('SELECT r.*, u.name AS user_name FROM reviews r JOIN users u ON u.id = r.user_id WHERE product_id = ? ORDER BY r.id DESC', p.id);
  p.related = db.all(`${PRODUCT_SELECT} WHERE p.category = ? AND p.id != ? LIMIT 4`, p.category, p.id);
  return p;
});
app.post('/products/:id/reviews', app.auth(), (req) => {
  need(req.body, ['rating']);
  const rating = Math.round(Number(req.body.rating)); if (rating < 1 || rating > 5) fail(400, 'Rating must be 1 to 5');
  const bought = db.get(`SELECT 1 FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.customer_id = ? AND i.product_id = ? AND i.status != 'Cancelled'`, req.user.id, req.params.id);
  if (!bought) fail(403, 'You can review products you have ordered');
  db.run('INSERT INTO reviews (product_id, user_id, rating, comment) VALUES (?,?,?,?) ON CONFLICT(product_id, user_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment',
    req.params.id, req.user.id, rating, req.body.comment || '');
  return app.created({ ok: true });
});

// ----- shops -----
app.get('/shops', () => db.all(`SELECT s.*, u.name AS owner_name, (SELECT COUNT(*) FROM products p WHERE p.shop_id = s.id) AS products
  FROM shops s JOIN users u ON u.id = s.owner_id ORDER BY s.id`));
app.get('/shops/:id', (req) => {
  const s = db.get('SELECT s.*, u.name AS owner_name FROM shops s JOIN users u ON u.id = s.owner_id WHERE s.id = ?', req.params.id) || fail(404, 'Shop not found');
  s.products = db.all(`${PRODUCT_SELECT} WHERE p.shop_id = ? ORDER BY p.id DESC`, s.id);
  return s;
});
app.get('/my/shops', app.auth('seller'), (req) => db.all(`SELECT s.*, (SELECT COUNT(*) FROM products p WHERE p.shop_id = s.id) AS products,
  (SELECT COALESCE(SUM(i.price*i.qty),0) FROM order_items i WHERE i.shop_id = s.id AND i.status != 'Cancelled') AS revenue
  FROM shops s WHERE owner_id = ? ORDER BY id`, req.user.id));
app.post('/shops', app.auth('seller'), (req) => {
  need(req.body, ['name']);
  const r = db.run('INSERT INTO shops (owner_id, name, description, image) VALUES (?,?,?,?)', req.user.id, req.body.name, req.body.description || '', app.saveUpload(req.body.image));
  return app.created(db.get('SELECT * FROM shops WHERE id = ?', r.lastInsertRowid));
});
app.put('/shops/:id', app.auth('seller'), (req) => {
  const s = ownShop(req, req.params.id); const b = req.body;
  db.run('UPDATE shops SET name = ?, description = ?, image = ? WHERE id = ?', b.name || s.name, b.description ?? s.description, b.image ? app.saveUpload(b.image) : s.image, s.id);
  return db.get('SELECT * FROM shops WHERE id = ?', s.id);
});
app.del('/shops/:id', app.auth('seller'), (req) => { ownShop(req, req.params.id); db.run('DELETE FROM shops WHERE id = ?', req.params.id); return { ok: true }; });

// ----- products (seller) -----
function productFields(b, old = {}) {
  const price = b.price !== undefined ? Number(b.price) : old.price;
  const quantity = b.quantity !== undefined ? parseInt(b.quantity, 10) : old.quantity;
  if (!(price >= 0)) fail(400, 'Price must be 0 or more');
  if (!(quantity >= 0)) fail(400, 'Quantity must be 0 or more');
  return { name: b.name || old.name, description: b.description ?? old.description ?? '', category: b.category || old.category, price, quantity };
}
app.post('/shops/:id/products', app.auth('seller'), (req) => {
  const s = ownShop(req, req.params.id); need(req.body, ['name', 'category', 'price', 'quantity']);
  const f = productFields(req.body);
  const r = db.run('INSERT INTO products (shop_id, name, description, category, price, quantity, image) VALUES (?,?,?,?,?,?,?)',
    s.id, f.name, f.description, f.category, f.price, f.quantity, app.saveUpload(req.body.image));
  return app.created(db.get('SELECT * FROM products WHERE id = ?', r.lastInsertRowid));
});
app.put('/products/:id', app.auth('seller'), (req) => {
  const p = db.get('SELECT * FROM products WHERE id = ?', req.params.id) || fail(404, 'Product not found');
  ownShop(req, p.shop_id); const f = productFields(req.body, p);
  db.run('UPDATE products SET name=?, description=?, category=?, price=?, quantity=?, image=? WHERE id=?',
    f.name, f.description, f.category, f.price, f.quantity, req.body.image ? app.saveUpload(req.body.image) : p.image, p.id);
  return db.get('SELECT * FROM products WHERE id = ?', p.id);
});
app.del('/products/:id', app.auth('seller'), (req) => {
  const p = db.get('SELECT * FROM products WHERE id = ?', req.params.id) || fail(404, 'Product not found');
  ownShop(req, p.shop_id); db.run('DELETE FROM products WHERE id = ?', p.id); return { ok: true };
});

// ----- orders -----
app.post('/orders', app.auth(), async (req) => {
  const { items, address, phone } = req.body; need(req.body, ['address', 'phone']);
  const method = req.body.payment_method === 'paystack' ? 'paystack' : 'cod';
  if (!Array.isArray(items) || !items.length) fail(400, 'Your cart is empty');
  if (method === 'paystack' && !paystack.enabled()) fail(503, 'Card / mobile money payment is not set up yet. Choose pay on delivery.');
  const ref = method === 'paystack' ? paystack.newReference('SV') : null;
  const order = db.tx(() => {
    let total = 0; const lines = [];
    for (const it of items) {
      const qty = parseInt(it.qty, 10); if (!(qty > 0)) fail(400, 'Invalid quantity');
      const p = db.get('SELECT * FROM products WHERE id = ?', it.product_id) || fail(400, 'A product in your cart no longer exists');
      if (p.quantity < qty) fail(409, `Only ${p.quantity} left of "${p.name}"`);
      db.run('UPDATE products SET quantity = quantity - ? WHERE id = ?', qty, p.id);
      total += p.price * qty; lines.push({ p, qty });
    }
    total = Math.round(total * 100) / 100;
    const name = db.get('SELECT name FROM users WHERE id = ?', req.user.id).name;
    const o = db.run('INSERT INTO orders (customer_id, customer_name, address, phone, total, payment_method, payment_ref) VALUES (?,?,?,?,?,?,?)',
      req.user.id, name, address, phone, total, method, ref);
    for (const { p, qty } of lines) db.run('INSERT INTO order_items (order_id, product_id, shop_id, name, image, price, qty) VALUES (?,?,?,?,?,?,?)', o.lastInsertRowid, p.id, p.shop_id, p.name, p.image, p.price, qty);
    return { id: Number(o.lastInsertRowid), total };
  });
  if (method === 'paystack') {
    const email = db.get('SELECT email FROM users WHERE id = ?', req.user.id).email;
    try {
      const init = await paystack.initialize({ email, amount: order.total, reference: ref, callbackPath: '/api/paystack/callback', metadata: { order_id: order.id } });
      return app.created({ ...order, authorization_url: init.authorization_url });
    } catch (e) { cancelOrder(order.id); throw e; }
  }
  return app.created(order);
});
function cancelOrder(orderId) {
  db.tx(() => {
    for (const it of db.all("SELECT * FROM order_items WHERE order_id = ? AND status != 'Cancelled'", orderId)) {
      db.run("UPDATE order_items SET status = 'Cancelled' WHERE id = ?", it.id);
      if (it.product_id) db.run('UPDATE products SET quantity = quantity + ? WHERE id = ?', it.qty, it.product_id);
    }
    db.run("UPDATE orders SET payment_status = 'failed' WHERE id = ? AND payment_status != 'paid'", orderId);
  });
}
// Pay again for an unpaid Paystack order
app.post('/orders/:id/pay', app.auth(), async (req) => {
  const o = db.get('SELECT o.*, u.email FROM orders o JOIN users u ON u.id = o.customer_id WHERE o.id = ? AND o.customer_id = ?', req.params.id, req.user.id) || fail(404, 'Order not found');
  if (o.payment_status === 'paid') fail(409, 'This order is already paid');
  if (db.get("SELECT 1 FROM order_items WHERE order_id = ? AND status = 'Cancelled'", o.id)) fail(409, 'This order was cancelled');
  const ref = paystack.newReference('SV');
  db.run("UPDATE orders SET payment_ref = ?, payment_method = 'paystack' WHERE id = ?", ref, o.id);
  const init = await paystack.initialize({ email: o.email, amount: o.total, reference: ref, callbackPath: '/api/paystack/callback', metadata: { order_id: o.id } });
  return { authorization_url: init.authorization_url };
});
paystack.mount(app, {
  settle(ref, tx) {
    const o = db.get('SELECT * FROM orders WHERE payment_ref = ?', ref); if (!o) return null;
    if (Number(tx.amount) !== Math.round(o.total * 100)) { console.error(`Amount mismatch on ${ref}`); return null; }
    db.run("UPDATE orders SET payment_status = 'paid' WHERE id = ?", o.id);
    return '/orders?new=' + o.id;
  },
  fallback: () => '/orders',
});
app.get('/orders/mine', app.auth(), (req) => db.all('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC', req.user.id)
  .map((o) => ({ ...o, items: db.all('SELECT i.*, s.name AS shop_name FROM order_items i JOIN shops s ON s.id = i.shop_id WHERE order_id = ?', o.id) })));
app.get('/shops/:id/orders', app.auth('seller'), (req) => {
  ownShop(req, req.params.id);
  return db.all(`SELECT i.*, o.customer_name, o.address, o.phone, o.created_at, o.payment_method, o.payment_status FROM order_items i JOIN orders o ON o.id = i.order_id
    WHERE i.shop_id = ? ORDER BY o.id DESC`, req.params.id);
});
app.put('/order-items/:id/status', app.auth(), (req) => {
  const it = db.get('SELECT i.*, o.customer_id FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.id = ?', req.params.id) || fail(404, 'Order item not found');
  const { status } = req.body; if (!STATUSES.includes(status)) fail(400, 'Unknown status');
  const shop = db.get('SELECT owner_id FROM shops WHERE id = ?', it.shop_id);
  const isSeller = shop && shop.owner_id === req.user.id;
  const isBuyerCancel = it.customer_id === req.user.id && status === 'Cancelled' && it.status === 'Not processed';
  if (!isSeller && !isBuyerCancel) fail(403, 'You cannot change this order');
  if (it.status === 'Cancelled') fail(409, 'This item was already cancelled');
  db.tx(() => {
    db.run('UPDATE order_items SET status = ? WHERE id = ?', status, it.id);
    if (status === 'Cancelled' && it.product_id) db.run('UPDATE products SET quantity = quantity + ? WHERE id = ?', it.qty, it.product_id);
  });
  return { ok: true };
});

// ----- seed -----
if (db.fresh) db.tx(() => {
  const ama = seedUser(db, 'Ama Mensah', 'seller@shopverse.test', 'password', 'seller');
  const kojo = seedUser(db, 'Kojo Asante', 'kojo@shopverse.test', 'password', 'seller');
  seedUser(db, 'Efua Owusu', 'buyer@shopverse.test', 'password', 'buyer');
  const s1 = db.run('INSERT INTO shops (owner_id, name, description, image) VALUES (?,?,?,?)', ama, 'Stride Lab', 'Sneakers and everyday running shoes.', '/img/shop-stride.jpg').lastInsertRowid;
  const s2 = db.run('INSERT INTO shops (owner_id, name, description, image) VALUES (?,?,?,?)', kojo, 'Glow Theory', 'Skincare, fragrance and self-care essentials.', '/img/shop-glow.jpg').lastInsertRowid;
  const s3 = db.run('INSERT INTO shops (owner_id, name, description, image) VALUES (?,?,?,?)', ama, 'Tick & Tone', 'Smart watches and gadgets.', '/img/shop-tick.jpg').lastInsertRowid;
  const P = [
    [s1, 'Crimson Runner', 'Lightweight daily trainer with a breathable mesh upper.', 'Shoes', 620, 14, 'p-red-sneaker'],
    [s1, 'Cloud Grey Racer', 'Responsive foam and a grippy outsole for long runs.', 'Shoes', 710, 9, 'p-grey-runner'],
    [s1, 'Forest Leather Low', 'Hand-finished green leather with a cushioned insole.', 'Shoes', 840, 5, 'p-green-shoe'],
    [s1, 'Sunset Court Pair', 'White and orange court classic, built for everyday wear.', 'Shoes', 560, 20, 'p-court-pair'],
    [s1, 'Maroon Canvas Plimsoll', 'Simple canvas plimsoll that goes with everything.', 'Shoes', 290, 30, 'p-maroon'],
    [s2, 'Driftwood Botanical Oil', 'Cold-pressed face oil with baobab and shea.', 'Beauty', 185, 40, 'p-bottle-driftwood'],
    [s2, 'Petal Eau de Parfum', 'A soft floral scent with hibiscus notes.', 'Fragrance', 450, 12, 'p-perfume-flower'],
    [s2, 'Gold Duo Fragrance Set', 'Two signature scents in a gift-ready set.', 'Fragrance', 690, 6, 'p-perfume-duo'],
    [s2, 'Clear Skin Serum', 'Niacinamide serum for an even, bright complexion.', 'Beauty', 210, 25, 'p-serum'],
    [s2, 'Stacked Care Trio', 'Cleanser, toner and moisturiser in matching jars.', 'Beauty', 330, 18, 'p-jars'],
    [s3, 'Space Grey Smartwatch', 'Fitness tracking, notifications and a 2-day battery.', 'Gadgets', 2400, 7, 'p-watch'],
  ];
  for (const [shop, name, desc, cat, price, qty, img] of P)
    db.run('INSERT INTO products (shop_id, name, description, category, price, quantity, image) VALUES (?,?,?,?,?,?,?)', shop, name, desc, cat, price, qty, `/img/${img}.jpg`);
});

app.listen();
