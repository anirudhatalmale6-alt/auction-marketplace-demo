// Demo engine: all marketplace rules live here.
// In the real platform this logic runs in Node.js + PostgreSQL (transactions + row locks)
// and is pushed to browsers over WebSockets. In this demo it runs in the browser and
// syncs between open tabs, so you can test bidding from two tabs as two different users.

const KEY = 'subastahub_demo_v1';
const SESSION = 'subastahub_session';
const MIN = 60 * 1000;

const uid = (p) => p + Math.random().toString(36).slice(2, 9);
export const round2 = (n) => Math.round(n * 100) / 100;

function seed() {
  const now = Date.now();
  const users = [
    { id: 'u_admin', name: 'Administrador', email: 'admin@demo.com', password: 'admin123', role: 'admin', available: 0, held: 0, active: true, createdAt: now },
    { id: 'u_seller1', name: 'Laura Gómez', email: 'vendedor@demo.com', password: 'demo123', role: 'seller', storeId: 's_tecno', available: 120, held: 0, active: true, createdAt: now },
    { id: 'u_seller2', name: 'Marc Dubois', email: 'vintage@demo.com', password: 'demo123', role: 'seller', storeId: 's_vintage', available: 0, held: 0, active: true, createdAt: now },
    { id: 'u_buyer1', name: 'Pedro Ruiz', email: 'comprador@demo.com', password: 'demo123', role: 'buyer', available: 500, held: 0, active: true, createdAt: now },
    { id: 'u_buyer2', name: 'Ana Souza', email: 'comprador2@demo.com', password: 'demo123', role: 'buyer', available: 500, held: 0, active: true, createdAt: now },
    { id: 'u_bot1', name: 'Carlos M.', email: 'carlos@demo.com', password: 'x', role: 'buyer', available: 5000, held: 0, active: true, bot: true, createdAt: now },
    { id: 'u_bot2', name: 'Julie R.', email: 'julie@demo.com', password: 'x', role: 'buyer', available: 5000, held: 0, active: true, bot: true, createdAt: now },
  ];
  const stores = [
    { id: 's_tecno', ownerId: 'u_seller1', name: 'TecnoShop', description: 'Electrónica nueva y reacondicionada con garantía.', color: '#2563eb', icon: '💻' },
    { id: 's_vintage', ownerId: 'u_seller2', name: 'Vintage House', description: 'Relojes, cámaras y objetos de colección.', color: '#b45309', icon: '⌚' },
  ];
  const P = (o) => ({ id: uid('p_'), bids: [], status: 'active', createdAt: now, image: null, ...o });
  const products = [
    P({ storeId: 's_tecno', title: 'iPhone 14 Pro 256GB', description: 'Reacondicionado grado A, batería 92%. Incluye cargador.', category: 'electronics', icon: '📱', type: 'auction', startPrice: 300, increment: 5, endsAt: now + 4 * MIN }),
    P({ storeId: 's_vintage', title: 'Reloj Omega Seamaster 1968', description: 'Automático, funcionando, caja original.', category: 'collectibles', icon: '⌚', type: 'auction', startPrice: 450, increment: 10, endsAt: now + 9 * MIN }),
    P({ storeId: 's_tecno', title: 'PlayStation 5 + 2 mandos', description: 'Edición disco, como nueva.', category: 'electronics', icon: '🎮', type: 'auction', startPrice: 220, increment: 5, endsAt: now + 25 * MIN }),
    P({ storeId: 's_vintage', title: 'Cámara Leica M3', description: 'Con lente Summicron 50mm. Coleccionable.', category: 'collectibles', icon: '📷', type: 'auction', startPrice: 900, increment: 20, endsAt: now + 3 * 60 * MIN }),
    P({ storeId: 's_tecno', title: 'MacBook Air M2', description: '8GB / 256GB, color medianoche.', category: 'electronics', icon: '💻', type: 'fixed', price: 780, stock: 3 }),
    P({ storeId: 's_tecno', title: 'AirPods Pro 2', description: 'Nuevos, sellados.', category: 'electronics', icon: '🎧', type: 'fixed', price: 185, stock: 10 }),
    P({ storeId: 's_vintage', title: 'Vinilo Abbey Road 1969', description: 'Primera edición UK.', category: 'collectibles', icon: '💿', type: 'fixed', price: 140, stock: 1 }),
    P({ storeId: 's_vintage', title: 'Bicicleta clásica Peugeot', description: 'Restaurada, talla M.', category: 'sports', icon: '🚲', type: 'auction', startPrice: 150, increment: 5, endsAt: now + 40 * MIN }),
  ];
  // Some existing bids so auctions look alive
  const s = { users, stores, products, orders: [], txs: [], notices: [], settings: { commissionPct: 10, withdrawFeePct: 5 }, platform: { commission: 0, withdrawFees: 0 }, rev: 1 };
  const deposit = (u, amt) => s.txs.push({ id: uid('t_'), userId: u, type: 'deposit', amount: amt, at: now - 3600e3, ref: 'Binance Pay' });
  ['u_buyer1', 'u_buyer2'].forEach((u) => deposit(u, 500));
  deposit('u_seller1', 120);
  placeBidRaw(s, products[0].id, 'u_bot1', 305, now - 5 * MIN);
  placeBidRaw(s, products[1].id, 'u_bot2', 460, now - 4 * MIN);
  placeBidRaw(s, products[3].id, 'u_bot1', 920, now - 30 * MIN);
  return s;
}

// ---------- persistence + cross-tab sync ----------
let chan = null;
const listeners = new Set();
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach((f) => f()); }

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  const s = seed();
  save(s, true);
  return s;
}
function save(s, silent) {
  s.rev = (s.rev || 0) + 1;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* quota */ }
  if (!silent) { chan && chan.postMessage('sync'); emit(); }
}
export function initSync() {
  if (typeof window === 'undefined') return;
  try { chan = new BroadcastChannel('subastahub'); chan.onmessage = () => emit(); } catch (e) { /* old browser */ }
  window.addEventListener('storage', (e) => { if (e.key === KEY) emit(); });
}
export function resetDemo() { localStorage.removeItem(KEY); localStorage.removeItem(SESSION); const s = seed(); save(s); }

// Every mutation: re-read the latest state, apply, save. (Server: one DB transaction.)
function mutate(fn) {
  const s = load();
  const r = fn(s);
  if (r && r.error) return r;
  save(s);
  return r || { ok: true };
}

// ---------- session ----------
export function currentUserId() { try { return sessionStorage.getItem(SESSION) || localStorage.getItem(SESSION); } catch (e) { return null; } }
export function login(email, password) {
  const s = load();
  const u = s.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase() && x.password === password && !x.bot);
  if (!u) return { error: 'badLogin' };
  if (!u.active) return { error: 'blocked' };
  sessionStorage.setItem(SESSION, u.id); localStorage.setItem(SESSION, u.id); emit();
  return { ok: true, user: u };
}
export function logout() { sessionStorage.removeItem(SESSION); localStorage.removeItem(SESSION); emit(); }
export function register({ name, email, password, role, storeName }) {
  const r = mutate((s) => {
    if (!name || !email || !password) return { error: 'required' };
    if (s.users.some((x) => x.email.toLowerCase() === email.trim().toLowerCase())) return { error: 'emailTaken' };
    const u = { id: uid('u_'), name, email: email.trim(), password, role, available: 0, held: 0, active: true, createdAt: Date.now() };
    if (role === 'seller') {
      const st = { id: uid('s_'), ownerId: u.id, name: storeName || name, description: '', color: ['#7c3aed', '#059669', '#db2777', '#0891b2'][s.stores.length % 4], icon: '🏪' };
      s.stores.push(st); u.storeId = st.id;
    }
    s.users.push(u);
    return { ok: true, id: u.id };
  });
  if (r.ok) { sessionStorage.setItem(SESSION, r.id); localStorage.setItem(SESSION, r.id); emit(); }
  return r;
}

// ---------- helpers ----------
export function minNextBid(p) { return p.bids.length ? round2(p.currentBid + p.increment) : p.startPrice; }
function tx(s, userId, type, amount, ref) { s.txs.unshift({ id: uid('t_'), userId, type, amount: round2(amount), at: Date.now(), ref: ref || '' }); }
function notify(s, userId, key, vars) { s.notices.unshift({ id: uid('n_'), userId, key, vars: vars || {}, at: Date.now(), read: false }); if (s.notices.length > 300) s.notices.length = 300; }
const userById = (s, id) => s.users.find((u) => u.id === id);

// ---------- bidding: amount is HELD from the bidder's balance ----------
function placeBidRaw(s, productId, userId, amount, at) {
  const p = s.products.find((x) => x.id === productId);
  const u = userById(s, userId);
  if (!p || p.type !== 'auction') return { error: 'notFound' };
  if (p.status !== 'active' || Date.now() >= p.endsAt) return { error: 'ended' };
  const store = s.stores.find((x) => x.id === p.storeId);
  if (store && store.ownerId === userId) return { error: 'ownAuction' };
  amount = round2(Number(amount));
  if (!(amount >= minNextBid(p))) return { error: 'tooLow', vars: { min: minNextBid(p) } };
  const alreadyHeld = p.leaderId === userId ? p.currentBid : 0;
  const need = round2(amount - alreadyHeld);
  if (u.available < need) return { error: 'noFunds', vars: { need } };
  // release previous leader
  if (p.leaderId && p.leaderId !== userId) {
    const prev = userById(s, p.leaderId);
    prev.held = round2(prev.held - p.currentBid); prev.available = round2(prev.available + p.currentBid);
    tx(s, prev.id, 'bid_release', p.currentBid, p.title);
    notify(s, prev.id, 'nOutbid', { title: p.title, amount, pid: p.id });
  }
  u.available = round2(u.available - need); u.held = round2(u.held + need);
  tx(s, userId, 'bid_hold', -need, p.title);
  p.currentBid = amount; p.leaderId = userId;
  p.bids.unshift({ userId, amount, at: at || Date.now() });
  // anti-sniping: a bid in the last 60s extends the auction by 60s
  if (p.endsAt - Date.now() < MIN) { p.endsAt = Date.now() + MIN; p.extended = (p.extended || 0) + 1; }
  return { ok: true };
}
export function placeBid(productId, userId, amount) { return mutate((s) => placeBidRaw(s, productId, userId, amount)); }

// ---------- automatic close + winner ----------
export function closeDueAuctions(force) {
  const s = load();
  const due = s.products.filter((p) => p.type === 'auction' && p.status === 'active' && (Date.now() >= p.endsAt || p.id === force));
  if (!due.length) return;
  mutate((st) => {
    st.products.forEach((p) => {
      if (p.type !== 'auction' || p.status !== 'active' || !(Date.now() >= p.endsAt || p.id === force)) return;
      if (p.id === force) p.endsAt = Date.now();
      if (!p.leaderId) { p.status = 'ended'; notify(st, st.stores.find((x) => x.id === p.storeId).ownerId, 'nNoBids', { title: p.title }); return; }
      p.status = 'sold'; p.winnerId = p.leaderId;
      const w = userById(st, p.leaderId);
      // held bid becomes escrow for the order (stays with the platform until delivery is confirmed)
      w.held = round2(w.held - p.currentBid);
      tx(st, w.id, 'escrow', -p.currentBid, p.title);
      const store = st.stores.find((x) => x.id === p.storeId);
      const o = { id: 'ORD-' + Math.floor(1000 + Math.random() * 9000), productId: p.id, title: p.title, buyerId: w.id, sellerId: store.ownerId, storeId: store.id, amount: p.currentBid, kind: 'auction', status: 'paid', createdAt: Date.now() };
      st.orders.unshift(o);
      notify(st, w.id, 'nWon', { title: p.title, amount: p.currentBid });
      notify(st, store.ownerId, 'nSoldAuction', { title: p.title, amount: p.currentBid, buyer: w.name });
    });
  });
}

// ---------- fixed-price purchase ----------
export function buyNow(productId, userId) {
  return mutate((s) => {
    const p = s.products.find((x) => x.id === productId); const u = userById(s, userId);
    if (!p || p.type !== 'fixed' || p.status !== 'active' || p.stock < 1) return { error: 'notAvailable' };
    const store = s.stores.find((x) => x.id === p.storeId);
    if (store.ownerId === userId) return { error: 'ownAuction' };
    if (u.available < p.price) return { error: 'noFunds', vars: { need: p.price } };
    u.available = round2(u.available - p.price);
    tx(s, userId, 'escrow', -p.price, p.title);
    p.stock -= 1; if (p.stock === 0) p.status = 'sold';
    const o = { id: 'ORD-' + Math.floor(1000 + Math.random() * 9000), productId: p.id, title: p.title, buyerId: userId, sellerId: store.ownerId, storeId: store.id, amount: p.price, kind: 'fixed', status: 'paid', createdAt: Date.now() };
    s.orders.unshift(o);
    notify(s, store.ownerId, 'nSold', { title: p.title, amount: p.price, buyer: u.name });
    return { ok: true, order: o.id };
  });
}

// ---------- order lifecycle: paid (escrow) -> shipped -> completed (seller paid minus commission) ----------
export function markShipped(orderId, sellerId, tracking) {
  return mutate((s) => {
    const o = s.orders.find((x) => x.id === orderId);
    if (!o || o.sellerId !== sellerId || o.status !== 'paid') return { error: 'notAvailable' };
    o.status = 'shipped'; o.tracking = tracking || ''; o.shippedAt = Date.now();
    notify(s, o.buyerId, 'nShipped', { title: o.title });
  });
}
function releaseEscrow(s, o) {
  const pct = s.settings.commissionPct;
  const fee = round2(o.amount * pct / 100); const net = round2(o.amount - fee);
  const seller = userById(s, o.sellerId);
  seller.available = round2(seller.available + net);
  tx(s, seller.id, 'sale', net, `${o.title} (−${pct}%)`);
  s.platform.commission = round2(s.platform.commission + fee);
  o.status = 'completed'; o.commission = fee; o.completedAt = Date.now();
  notify(s, seller.id, 'nPaid', { title: o.title, amount: net });
}
export function confirmReceived(orderId, buyerId) {
  return mutate((s) => {
    const o = s.orders.find((x) => x.id === orderId);
    if (!o || o.buyerId !== buyerId || !['paid', 'shipped'].includes(o.status)) return { error: 'notAvailable' };
    releaseEscrow(s, o);
  });
}
export function adminResolve(orderId, action) {
  return mutate((s) => {
    const o = s.orders.find((x) => x.id === orderId);
    if (!o || !['paid', 'shipped'].includes(o.status)) return { error: 'notAvailable' };
    if (action === 'release') return releaseEscrow(s, o);
    const b = userById(s, o.buyerId);
    b.available = round2(b.available + o.amount); tx(s, b.id, 'refund', o.amount, o.title);
    o.status = 'refunded'; notify(s, b.id, 'nRefund', { title: o.title, amount: o.amount });
  });
}

// ---------- wallet ----------
export function deposit(userId, amount, txid) {
  return mutate((s) => {
    amount = round2(Number(amount)); if (!(amount > 0)) return { error: 'amount' };
    const u = userById(s, userId); u.available = round2(u.available + amount);
    tx(s, userId, 'deposit', amount, 'Binance Pay ' + txid);
  });
}
export function withdraw(userId, amount, address) {
  return mutate((s) => {
    amount = round2(Number(amount)); const u = userById(s, userId);
    if (!(amount >= 10)) return { error: 'minWithdraw' };
    if (!address || address.length < 6) return { error: 'address' };
    if (u.available < amount) return { error: 'noFunds', vars: { need: amount } };
    const fee = round2(amount * s.settings.withdrawFeePct / 100);
    u.available = round2(u.available - amount);
    tx(s, userId, 'withdraw', -round2(amount - fee), address);
    tx(s, userId, 'withdraw_fee', -fee, `${s.settings.withdrawFeePct}%`);
    s.platform.withdrawFees = round2(s.platform.withdrawFees + fee);
    return { ok: true, fee, net: round2(amount - fee) };
  });
}

// ---------- seller products ----------
export function createProduct(userId, data) {
  return mutate((s) => {
    const u = userById(s, userId); if (!u || !u.storeId) return { error: 'notAvailable' };
    if (!data.title) return { error: 'required' };
    const p = { id: uid('p_'), storeId: u.storeId, title: data.title, description: data.description || '', category: data.category, icon: '📦', image: data.image || null, type: data.type, bids: [], status: 'active', createdAt: Date.now() };
    if (data.type === 'auction') {
      p.startPrice = round2(Number(data.startPrice)); p.increment = round2(Number(data.increment) || 1);
      p.endsAt = Date.now() + Number(data.minutes) * MIN;
      if (!(p.startPrice > 0) || !(Number(data.minutes) > 0)) return { error: 'required' };
    } else {
      p.price = round2(Number(data.price)); p.stock = Math.max(1, parseInt(data.stock, 10) || 1);
      if (!(p.price > 0)) return { error: 'required' };
    }
    s.products.unshift(p);
    return { ok: true, id: p.id };
  });
}
export function removeProduct(productId) {
  return mutate((s) => {
    const p = s.products.find((x) => x.id === productId); if (!p) return { error: 'notFound' };
    if (p.type === 'auction' && p.status === 'active' && p.leaderId) {
      const l = userById(s, p.leaderId); l.held = round2(l.held - p.currentBid); l.available = round2(l.available + p.currentBid);
      tx(s, l.id, 'bid_release', p.currentBid, p.title);
    }
    p.status = 'removed';
  });
}
export function updateStore(storeId, data) { return mutate((s) => { const st = s.stores.find((x) => x.id === storeId); Object.assign(st, data); }); }

// ---------- admin ----------
export function setSettings(data) { return mutate((s) => { s.settings.commissionPct = Number(data.commissionPct); s.settings.withdrawFeePct = Number(data.withdrawFeePct); }); }
export function toggleUser(userId) { return mutate((s) => { const u = userById(s, userId); if (u.role !== 'admin') u.active = !u.active; }); }
export function markNoticesRead(userId) { return mutate((s) => { s.notices.forEach((n) => { if (n.userId === userId) n.read = true; }); }); }

// ---------- simulated other bidders (so the demo feels live) ----------
const BOT_LOCK = 'subastahub_botlock';
export function botTick() {
  const me = currentTabId();
  const lock = JSON.parse(localStorage.getItem(BOT_LOCK) || 'null');
  if (lock && lock.tab !== me && Date.now() - lock.at < 6000) return; // another tab runs the bots
  localStorage.setItem(BOT_LOCK, JSON.stringify({ tab: me, at: Date.now() }));
  relistIfEmpty();
  if (Math.random() > 0.04) return;
  const s = load();
  const live = s.products.filter((p) => p.type === 'auction' && p.status === 'active' && p.endsAt - Date.now() > 20e3 && p.endsAt - Date.now() < 60 * MIN);
  if (!live.length) return;
  const p = live[Math.floor(Math.random() * live.length)];
  if (p.leaderId && userById(s, p.leaderId).bot) return; // bots only answer humans or open auctions
  if (p.bids.length > 14 || minNextBid(p) > p.startPrice * 1.6) return;
  const bot = Math.random() < 0.5 ? 'u_bot1' : 'u_bot2';
  placeBid(p.id, bot, minNextBid(p));
}
let tabId = null;
function currentTabId() { if (!tabId) tabId = uid('tab_'); return tabId; }

// keep the demo alive: if fewer than 3 auctions are running, re-list a finished demo auction
function relistIfEmpty() {
  const s = load();
  const active = s.products.filter((p) => p.type === 'auction' && p.status === 'active').length;
  if (active >= 3) return;
  const done = s.products.filter((p) => p.type === 'auction' && p.status !== 'active' && p.status !== 'removed' && ['s_tecno', 's_vintage'].includes(p.storeId) && !p.relisted);
  if (!done.length) return;
  mutate((st) => {
    const src = st.products.find((x) => x.id === done[0].id); src.relisted = true;
    st.products.unshift({ id: uid('p_'), storeId: src.storeId, title: src.title, description: src.description, category: src.category, icon: src.icon, image: src.image, type: 'auction', startPrice: src.startPrice, increment: src.increment, endsAt: Date.now() + (6 + Math.floor(Math.random() * 20)) * MIN, bids: [], status: 'active', createdAt: Date.now() });
  });
}
