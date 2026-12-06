const { api, html, raw, toast, modal, money, date, formData, fileToDataUrl, authView, actions, shell, requireUser } = UI;

// ---------- cart (localStorage) ----------
const Cart = {
  get items() { try { return JSON.parse(localStorage.getItem('sv-cart')) || []; } catch { return []; } },
  save(items) { localStorage.setItem('sv-cart', JSON.stringify(items)); Cart.badge(); },
  add(p, qty = 1) {
    const items = Cart.items; const ex = items.find((i) => i.product_id === p.id);
    if (ex) ex.qty = Math.min(ex.qty + qty, p.quantity); else items.push({ product_id: p.id, name: p.name, price: p.price, image: p.image, shop_name: p.shop_name, max: p.quantity, qty });
    Cart.save(items); toast(`Added ${p.name} to cart`);
  },
  badge() { document.getElementById('cartCount').textContent = Cart.items.reduce((s, i) => s + i.qty, 0); },
};
Cart.badge();

const stars = (r) => r ? html`<span class="stars" aria-label="${r} out of 5">${'★'.repeat(Math.round(r))}${'☆'.repeat(5 - Math.round(r))}</span>` : '';
const heart = '<svg width="13" height="13" viewBox="0 0 24 24" fill="#e01e26"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 5.3 3.1 1.7-1.9 3.2-3.1 5.3-3.1 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z"/></svg>';
const arrowR = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const card = (p) => html`<a class="pcard" href="#/product/${p.id}">
  <div class="pcard__img"><img loading="lazy" src="${p.image || '/img/hero.jpg'}" alt="${p.name}">${p.quantity === 0 ? html`<span class="badge err pcard__sold">Sold out</span>` : ''}</div>
  <div class="pcard__name"><span>${p.name}</span><span class="dots" aria-hidden="true">···</span></div>
  <div class="pcard__row"><span class="price">${money(p.price)}</span><span class="likes">${raw(heart)} ${p.reviews || 0}</span></div>
  <span class="pcard__shop">${p.shop_name}</span></a>`;
const CAT_BLURB = { Shoes: ['Step', 'In Style'], Beauty: ['Glow', 'Every Day'], Fragrance: ['Signature', 'Scents'], Gadgets: ['Smarter', 'Living'], Fashion: ['Fresh', 'Looks'], Home: ['Cosy', 'Spaces'], Books: ['Read', 'More'] };

// ---------- pages ----------
async function home(_, q) {
  const [cats, list, all] = await Promise.all([api('/categories'), api('/products?' + new URLSearchParams(q)), api('/products?limit=40')]);
  const firstImg = (cat) => all.items.find((p) => p.category === cat)?.image || '/img/hero.jpg';
  const landing = !q.q && !q.category && !q.sort;
  return html`
  ${landing ? html`<section class="hero">
      <div class="hero__copy"><p class="hero__kick">Discover. Shop. Upgrade.</p><h1>Latest Picks<br><span>From Local Stores</span></h1>
        <p>Sneakers, skincare, fragrance and gadgets from independent sellers. One cart, one checkout.</p>
        <div class="row"><a class="btn primary" href="#/?sort=rating">Shop Now ${raw(arrowR)}</a><a class="btn outline" href="#/shops">Browse Stores</a></div>
        <div class="hero__perks"><span>🇬🇭 Nationwide delivery</span><span>🔒 Paystack checkout</span><span>🚚 Fast dispatch</span></div></div>
      <div class="hero__art"><span class="hero__red"></span>
        <img class="hi hi--1" src="${firstImg('Gadgets')}" alt=""><img class="hi hi--2" src="${firstImg('Shoes')}" alt=""><img class="hi hi--3" src="${firstImg('Fragrance')}" alt="">
        <span class="hero__badge">New<br>Arrivals</span></div></section>
    <section class="cattiles">${cats.slice(0, 5).map((c) => html`<a class="cattile" href="#/?category=${encodeURIComponent(c.name)}"><img src="${firstImg(c.name)}" alt=""><span><b>${c.name}</b><small>${(CAT_BLURB[c.name] || [c.count + ' items', ''])[0]}<br>${(CAT_BLURB[c.name] || ['', ''])[1]}</small></span><i>${raw(arrowR)}</i></a>`)}</section>` : ''}
  <div class="section-title"><h2>${q.q ? `Results for “${q.q}”` : q.category || (q.sort ? 'All products' : 'Trending Products')}</h2>
    <div class="row"><select aria-label="Sort" style="width:auto" onchange="location.hash='#/?'+new URLSearchParams({...${raw(JSON.stringify(q).replace(/</g, ''))}, sort:this.value})">
      ${[['', 'Newest'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'], ['rating', 'Top rated']].map(([v, l]) => html`<option value="${v}" ${q.sort === v ? 'selected' : ''}>${l}</option>`)}
    </select>${landing ? html`<a class="viewall" href="#/?sort=rating">View all</a>` : ''}</div></div>
  ${landing ? '' : html`<div class="row mb"><a class="chip ${!q.category ? 'on' : ''}" href="#/">All</a>${cats.map((c) => html`<a class="chip ${q.category === c.name ? 'on' : ''}" href="#/?category=${encodeURIComponent(c.name)}">${c.name} <span class="muted">${c.count}</span></a>`)}</div>`}
  ${list.items.length ? html`<div class="pgrid">${(landing ? list.items.slice(0, 6) : list.items).map(card)}</div>` : html`<div class="empty"><h3>No products match</h3><a class="btn" href="#/">Clear filters</a></div>`}
  ${landing ? html`<section class="perks">${[['🚚', 'Nationwide Delivery', 'Fast dispatch across Ghana'], ['🛡️', 'Secure Payments', 'Card & mobile money via Paystack'], ['↺', 'Easy Returns', 'Cancel before processing'], ['🎧', 'Seller Support', 'Talk to the store directly']].map(([i, t, d]) => html`<div><span>${i}</span><p><b>${t}</b><small>${d}</small></p></div>`)}</section>
    <section class="promo2"><div class="deal"><span class="deal__ic">🎁</span><div><h3>Exclusive Deals for You!</h3><p>Top-rated picks from Ghana's independent stores, handpicked for you.</p><a class="btn" href="#/?sort=rating">Shop Deals ${raw(arrowR)}</a></div></div>
      <form class="news" onsubmit="event.preventDefault();UI.toast('Thanks! You are on the list.');this.reset()"><h3>Get the Latest Drops &amp; Deals</h3><p class="muted">Join our newsletter and never miss a new arrival.</p><div class="row"><input type="email" required placeholder="Enter your email" aria-label="Email"><button class="btn primary">Subscribe</button></div></form></section>` : ''}`;
}

async function product({ id }, _, el) {
  const p = await api('/products/' + id);
  el.innerHTML = String(html`<p><a href="#/shop/${p.shop_id}">← ${p.shop_name}</a></p>
  <section class="product">
    <div class="media"><img src="${p.image}" alt="${p.name}"></div>
    <div class="stack" style="align-content:start">
      <span class="badge info">${p.category}</span><h1>${p.name}</h1>
      ${p.rating ? html`<div>${stars(p.rating)} <span class="muted small">${p.rating} · ${p.reviews} reviews</span></div>` : ''}
      <div class="price" style="font-size:1.6rem">${money(p.price)}</div>
      <p class="muted">${p.description}</p>
      <p class="small">${p.quantity > 0 ? html`<span class="badge ok">In stock</span> ${p.quantity} left` : html`<span class="badge err">Sold out</span>`}</p>
      ${p.quantity > 0 ? html`<div class="row"><div class="qty"><button data-act="dec" aria-label="Less">−</button><input id="qty" type="number" min="1" max="${p.quantity}" value="1" aria-label="Quantity"><button data-act="inc" aria-label="More">+</button></div>
        <button class="btn primary grow" data-act="add">Add to cart</button></div>` : ''}
    </div></section>
  <section class="mt"><h2>Reviews</h2>
    ${p.reviewList.length ? p.reviewList.map((r) => html`<div class="card mb"><div class="row between"><strong>${r.user_name}</strong>${stars(r.rating)}</div><p class="muted" style="margin:6px 0 0">${r.comment}</p></div>`) : html`<p class="muted">No reviews yet.</p>`}
    ${UI.user ? html`<form id="rev" class="card stack"><h3>Write a review</h3><label>Rating<select name="rating">${[5, 4, 3, 2, 1].map((n) => html`<option>${n}</option>`)}</select></label><label>Comment<textarea name="comment"></textarea></label><button class="btn">Post review</button></form>` : ''}
  </section>
  ${p.related.length ? html`<div class="section-title"><h2>You may also like</h2></div><div class="grid">${p.related.map(card)}</div>` : ''}`);
  const qty = el.querySelector('#qty');
  actions(el, {
    inc: () => (qty.value = Math.min(+qty.value + 1, p.quantity)), dec: () => (qty.value = Math.max(+qty.value - 1, 1)),
    add: () => Cart.add(p, Math.max(1, Math.min(+qty.value, p.quantity))),
  });
  el.querySelector('#rev')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api.post(`/products/${id}/reviews`, formData(e.target)); toast('Thanks for your review'); product({ id }, _, el); } catch (err) { toast(err.message, 'err'); }
  });
}

async function cart(_, __, el) {
  const pay = await api('/paystack/config').catch(() => ({ enabled: false }));
  const draw = () => {
    const items = Cart.items; const total = items.reduce((s, i) => s + i.price * i.qty, 0);
    el.innerHTML = String(items.length ? html`<h1>Your cart</h1><div class="cols-2">
      <div class="card">${items.map((i, ix) => html`<div class="line"><img src="${i.image}" alt=""><div><strong>${i.name}</strong><div class="muted small">${i.shop_name} · ${money(i.price)}</div></div>
        <div class="qty"><button data-act="dec" data-i="${ix}" aria-label="Less">−</button><input value="${i.qty}" readonly aria-label="Quantity"><button data-act="inc" data-i="${ix}" aria-label="More">+</button></div>
        <button class="btn sm ghost danger" data-act="rm" data-i="${ix}">Remove</button></div>`)}</div>
      <form class="card stack" id="checkout" style="align-self:start"><h3>Checkout</h3>
        <div class="row between"><span>Total</span><span class="price">${money(total)}</span></div>
        ${UI.user ? html`<label>Delivery address<textarea name="address" required placeholder="House no., street, city"></textarea></label><label>Phone<input name="phone" required type="tel"></label>
          <fieldset class="stack" style="border:0;padding:0;margin:0"><legend class="small" style="font-weight:600;margin-bottom:6px">Payment</legend>
            <label class="row" style="font-weight:500"><input type="radio" name="payment_method" value="paystack" ${pay.enabled ? 'checked' : 'disabled'}> Card or mobile money (Paystack)${pay.enabled ? '' : html` <span class="muted small">— not set up yet</span>`}</label>
            <label class="row" style="font-weight:500"><input type="radio" name="payment_method" value="cod" ${pay.enabled ? '' : 'checked'}> Pay on delivery</label></fieldset>
          <button class="btn primary block">Place order</button>`
          : html`<a class="btn primary block" href="#/login">Log in to check out</a>`}</form></div>`
      : html`<div class="empty"><h3>Your cart is empty</h3><a class="btn primary" href="#/">Start shopping</a></div>`);
    el.querySelector('#checkout')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const o = await api.post('/orders', { ...formData(e.target), items: Cart.items }); Cart.save([]);
        if (o.authorization_url) { toast('Redirecting to Paystack…'); location.href = o.authorization_url; return; }
        toast('Order placed!'); location.hash = '#/orders?new=' + o.id;
      }
      catch (err) { toast(err.message, 'err'); }
    });
  };
  const change = (ix, d) => { const items = Cart.items; items[ix].qty = Math.max(1, Math.min(items[ix].qty + d, items[ix].max || 99)); Cart.save(items); draw(); };
  actions(el, { inc: (b) => change(+b.dataset.i, 1), dec: (b) => change(+b.dataset.i, -1), rm: (b) => { const items = Cart.items; items.splice(+b.dataset.i, 1); Cart.save(items); draw(); } });
  draw();
}

const statusBadge = (s) => html`<span class="badge ${{ Delivered: 'ok', Cancelled: 'err', Shipped: 'info', Processing: 'warn' }[s] || ''}">${s}</span>`;
const payBadge = (o) => o.payment_status === 'paid' ? html`<span class="badge ok">Paid</span>` : o.payment_method === 'cod' ? html`<span class="badge">Pay on delivery</span>` : html`<span class="badge warn">${o.payment_status === 'failed' ? 'Payment failed' : 'Awaiting payment'}</span>`;
async function orders(_, q, el) {
  requireUser();
  if (q.payment === 'success') toast('Payment received — thank you!'); else if (q.payment === 'failed') toast('Payment was not completed. You can try again.', 'err');
  const list = await api('/orders/mine');
  el.innerHTML = String(html`<h1>My orders</h1>${list.length ? list.map((o) => html`<div class="card mb"><div class="row between"><strong>Order #${o.id}</strong><span class="row small"><span class="muted">${date(o.created_at)} · ${money(o.total)}</span> ${payBadge(o)}
      ${o.payment_method === 'paystack' && o.payment_status !== 'paid' && !o.items.some((i) => i.status === 'Cancelled') ? html`<button class="btn sm primary" data-act="pay" data-id="${o.id}">Pay now</button>` : ''}</span></div>
    ${o.items.map((i) => html`<div class="line" style="grid-template-columns:46px 1fr auto auto"><img class="thumb" src="${i.image}" alt=""><div>${i.name}<div class="muted small">${i.shop_name} · ${i.qty} × ${money(i.price)}</div></div>${statusBadge(i.status)}
      ${i.status === 'Not processed' ? html`<button class="btn sm ghost danger" data-act="cancel" data-id="${i.id}">Cancel</button>` : html`<span></span>`}</div>`)}</div>`)
    : html`<div class="empty"><h3>No orders yet</h3><a class="btn primary" href="#/">Browse products</a></div>`}`);
  actions(el, {
    cancel: async (b) => { await api.put(`/order-items/${b.dataset.id}/status`, { status: 'Cancelled' }); toast('Item cancelled'); orders(_, {}, el); },
    pay: async (b) => { const r = await api.post(`/orders/${b.dataset.id}/pay`); location.href = r.authorization_url; },
  });
}

async function shops() {
  const list = await api('/shops');
  return html`<h1>Stores</h1><div class="grid">${list.map((s) => html`<a class="tile" href="#/shop/${s.id}"><div class="media"><img loading="lazy" src="${s.image || '/img/hero.jpg'}" alt=""></div>
    <div class="body"><strong>${s.name}</strong><span class="muted small">${s.description}</span><span class="small">${s.products} products · by ${s.owner_name}</span></div></a>`)}</div>`;
}
async function shopPage({ id }) {
  const s = await api('/shops/' + id);
  return html`<div class="shop-head mb"><img src="${s.image || '/img/hero.jpg'}" alt=""><div><h1 style="margin:0">${s.name}</h1><p class="muted" style="margin:0">${s.description}</p><span class="small">Run by ${s.owner_name}</span></div></div>
  ${s.products.length ? html`<div class="grid">${s.products.map(card)}</div>` : html`<p class="muted">No products yet.</p>`}`;
}

// ---------- seller hub ----------
const CATS = ['Shoes', 'Beauty', 'Fragrance', 'Gadgets', 'Fashion', 'Home', 'Books'];
function shopForm(s = {}) {
  return html`<form class="stack" id="shopForm"><h2>${s.id ? 'Edit store' : 'Open a store'}</h2>
    <label>Store name<input name="name" required value="${s.name || ''}"></label>
    <label>Description<textarea name="description">${s.description || ''}</textarea></label>
    <label>Logo / cover image<input name="file" type="file" accept="image/*"></label><button class="btn primary">Save</button></form>`;
}
function productForm(p = {}) {
  return html`<form class="stack" id="prodForm"><h2>${p.id ? 'Edit product' : 'Add product'}</h2>
    <label>Name<input name="name" required value="${p.name || ''}"></label>
    <label>Description<textarea name="description">${p.description || ''}</textarea></label>
    <div class="row"><label class="grow">Category<select name="category">${CATS.map((c) => html`<option ${p.category === c ? 'selected' : ''}>${c}</option>`)}</select></label>
    <label class="grow">Price (GHS)<input name="price" type="number" min="0" step="0.01" required value="${p.price ?? ''}"></label>
    <label class="grow">Stock<input name="quantity" type="number" min="0" required value="${p.quantity ?? 1}"></label></div>
    <label>Image<input name="file" type="file" accept="image/*"></label><button class="btn primary">Save</button></form>`;
}
function bindForm(sel, submit) {
  return (m, close) => m.querySelector(sel).addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target; const d = formData(f); delete d.file;
    try { const img = await fileToDataUrl(f.file.files[0]); if (img) d.image = img; await submit(d); close(); } catch (err) { toast(err.message, 'err'); }
  });
}

async function seller(_, q, el) {
  requireUser('seller');
  const myShops = await api('/my/shops');
  const current = myShops.find((s) => String(s.id) === q.shop) || myShops[0];
  const tab = q.tab || 'products';
  let body = '';
  if (current) {
    const detail = await api('/shops/' + current.id);
    if (tab === 'products') body = html`<div class="row between mb"><h3 style="margin:0">${detail.products.length} products</h3><button class="btn primary" data-act="addProduct">+ Add product</button></div>
      <div class="card flush table-wrap"><table><thead><tr><th></th><th>Product</th><th>Price</th><th>Stock</th><th></th></tr></thead><tbody>
      ${detail.products.map((p) => html`<tr><td><img class="thumb" src="${p.image || '/img/hero.jpg'}" alt=""></td><td><a href="#/product/${p.id}">${p.name}</a><div class="muted small">${p.category}</div></td><td>${money(p.price)}</td>
        <td>${p.quantity ? p.quantity : html`<span class="badge err">0</span>`}</td><td class="right"><button class="btn sm" data-act="editProduct" data-id="${p.id}">Edit</button> <button class="btn sm ghost danger" data-act="delProduct" data-id="${p.id}">Delete</button></td></tr>`)}
      </tbody></table></div>`;
    else {
      const items = await api(`/shops/${current.id}/orders`);
      body = items.length ? html`<div class="card flush table-wrap"><table><thead><tr><th>Order</th><th>Item</th><th>Customer</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead><tbody>
        ${items.map((i) => html`<tr><td>#${i.order_id}<div class="muted small">${date(i.created_at)}</div></td><td>${i.name} × ${i.qty}</td><td>${i.customer_name}<div class="muted small">${i.phone} · ${i.address}</div></td><td>${money(i.price * i.qty)}</td><td>${payBadge(i)}</td>
          <td>${i.status === 'Cancelled' ? statusBadge(i.status) : html`<select data-status="${i.id}" aria-label="Status">${['Not processed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].map((s) => html`<option ${s === i.status ? 'selected' : ''}>${s}</option>`)}</select>`}</td></tr>`)}
        </tbody></table></div>` : html`<div class="empty">No orders yet for this store.</div>`;
    }
  }
  el.innerHTML = String(html`<div class="row between mb"><h1 style="margin:0">Seller hub</h1><button class="btn primary" data-act="newShop">+ New store</button></div>
  ${myShops.length ? html`<div class="grid mb" style="--min:200px">${myShops.map((s) => html`<a class="card stat" href="#/seller?shop=${s.id}" style="color:inherit;${s.id === current.id ? 'border-color:var(--primary)' : ''}"><span>${s.name}</span><b>${money(s.revenue)}</b><span>${s.products} products</span></a>`)}</div>
    <div class="row between"><div class="tabs grow"><a class="${tab === 'products' ? 'on' : ''}" href="#/seller?shop=${current.id}&tab=products">Products</a><a class="${tab === 'orders' ? 'on' : ''}" href="#/seller?shop=${current.id}&tab=orders">Orders</a></div>
    <div class="row mb"><button class="btn sm" data-act="editShop">Edit store</button><button class="btn sm ghost danger" data-act="delShop">Delete store</button></div></div>${body}`
    : html`<div class="empty"><h3>You don't have a store yet</h3><button class="btn primary" data-act="newShop">Open your first store</button></div>`}`);
  const reload = () => seller(_, q, el);
  actions(el, {
    newShop: () => modal(String(shopForm()), { onMount: bindForm('#shopForm', async (d) => { const s = await api.post('/shops', d); toast('Store created'); location.hash = '#/seller?shop=' + s.id; }) }),
    editShop: () => modal(String(shopForm(current)), { onMount: bindForm('#shopForm', async (d) => { await api.put('/shops/' + current.id, d); toast('Store updated'); reload(); }) }),
    delShop: async () => { if (!confirm(`Delete ${current.name} and all its products?`)) return; await api.del('/shops/' + current.id); toast('Store deleted'); location.hash = '#/seller'; reload(); },
    addProduct: () => modal(String(productForm()), { onMount: bindForm('#prodForm', async (d) => { await api.post(`/shops/${current.id}/products`, d); toast('Product added'); reload(); }) }),
    editProduct: async (b) => { const p = await api('/products/' + b.dataset.id); modal(String(productForm(p)), { onMount: bindForm('#prodForm', async (d) => { await api.put('/products/' + p.id, d); toast('Product saved'); reload(); }) }); },
    delProduct: async (b) => { if (!confirm('Delete this product?')) return; await api.del('/products/' + b.dataset.id); toast('Product deleted'); reload(); },
  });
  el.querySelectorAll('[data-status]').forEach((s) => s.addEventListener('change', async () => {
    try { await api.put(`/order-items/${s.dataset.status}/status`, { status: s.value }); toast('Status updated'); if (s.value === 'Cancelled') reload(); } catch (e) { toast(e.message, 'err'); }
  }));
}

async function profile() {
  const u = requireUser();
  return html`<section class="auth-card card"><div class="row">${UI.avatar(u, 56)}<div><h2 style="margin:0">${u.name}</h2><span class="muted">${u.email}</span> <span class="badge info">${u.role}</span></div></div></section>`;
}

UI.router({
  '/': home, '/product/:id': product, '/cart': cart, '/orders': orders, '/shops': shops, '/shop/:id': shopPage, '/seller': seller, '/profile': profile,
  '/login': () => authView({ title: 'Welcome back to Shopverse', demo: [{ label: 'Buyer', email: 'buyer@shopverse.test' }, { label: 'Seller', email: 'seller@shopverse.test' }], onDone: () => (location.hash = UI.user.role === 'seller' ? '#/seller' : '#/') }),
  '/register': () => authView({ mode: 'register', roles: [{ value: 'buyer', label: 'Shopper' }, { value: 'seller', label: 'Seller (open a store)' }], onDone: () => (location.hash = UI.user.role === 'seller' ? '#/seller' : '#/') }),
}, { before: shell });
