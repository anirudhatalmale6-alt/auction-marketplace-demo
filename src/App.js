'use client';
import { useEffect, useMemo, useState, useCallback } from 'react';
import * as S from './store';
import { T, LANGS } from './i18n';

const money = (n) => `${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`;
const mask = (name) => (name ? name.slice(0, 2) + '***' : '—');

function useHashRoute() {
  const get = () => (typeof window === 'undefined' ? '/' : window.location.hash.replace(/^#/, '') || '/');
  const [r, setR] = useState(get());
  useEffect(() => { const f = () => { setR(get()); window.scrollTo(0, 0); }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return r;
}
const go = (path) => { window.location.hash = path; };

function fmtLeft(ms, t) {
  if (ms <= 0) return t('ended');
  const s = Math.floor(ms / 1000); const d = Math.floor(s / 86400); const h = Math.floor((s % 86400) / 3600); const m = Math.floor((s % 3600) / 60); const sec = s % 60;
  if (d) return `${d}d ${h}h ${m}m`;
  if (h) return `${h}h ${m}m ${sec}s`;
  return `${m}m ${String(sec).padStart(2, '0')}s`;
}

const CATS = ['electronics', 'watches', 'collectibles', 'fashion', 'home', 'sports', 'vehicles', 'machinery', 'other'];
const flag = (c) => ({ ES: '🇪🇸', US: '🇺🇸', MX: '🇲🇽', CO: '🇨🇴', BR: '🇧🇷', FR: '🇫🇷', AR: '🇦🇷', VN: '🇻🇳' }[c] || '🌐');

export default function App() {
  const [, force] = useState(0);
  const [lang, setLang] = useState(() => { try { return localStorage.getItem('lang') || 'es'; } catch (e) { return 'es'; } });
  const [region, setRegion] = useState('all');
  const [toast, setToast] = useState(null);
  const route = useHashRoute();

  useEffect(() => {
    S.initSync();
    const un = S.subscribe(() => force((x) => x + 1));
    const iv = setInterval(() => { S.closeDueAuctions(); S.botTick(); force((x) => x + 1); }, 1000);
    return () => { un(); clearInterval(iv); };
  }, []);

  const t = useCallback((k, v) => {
    let str = (T[lang] && T[lang][k]) || T.es[k] || k;
    if (v) Object.keys(v).forEach((key) => { str = str.split(`{${key}}`).join(['amount', 'need', 'min', 'net', 'fee', 'price'].includes(key) ? money(v[key]) : v[key]); });
    return str;
  }, [lang]);
  const changeLang = (l) => { setLang(l); try { localStorage.setItem('lang', l); } catch (e) { /* */ } };
  const flash = (msg, kind = 'ok') => { setToast({ msg, kind }); setTimeout(() => setToast(null), 3500); };
  const result = (r, okMsg) => { if (r && r.error) { flash(t('e_' + r.error, r.vars), 'err'); return false; } if (okMsg) flash(okMsg); return true; };

  const s = S.load();
  const me = s.users.find((u) => u.id === S.currentUserId()) || null;
  const ctx = { s, me, t, lang, flash, result, now: Date.now(), region };

  const [path, qs] = route.split('?');
  const params = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean);
  let page;
  switch (parts[0]) {
    case undefined: page = <Home {...ctx} />; break;
    case 'explore': page = <Explore {...ctx} params={params} key={route} />; break;
    case 'auctions': page = <Explore {...ctx} params={new URLSearchParams('type=auction')} key={route} />; break;
    case 'shop': page = <Explore {...ctx} params={new URLSearchParams('type=fixed')} key={route} />; break;
    case 'stores': page = <Stores {...ctx} />; break;
    case 'store': page = <StorePage {...ctx} id={parts[1]} />; break;
    case 'product': page = <ProductPage {...ctx} id={parts[1]} />; break;
    case 'login': page = <Login {...ctx} />; break;
    case 'register': page = <Register {...ctx} />; break;
    case 'wallet': page = me ? <Wallet {...ctx} /> : <NeedLogin t={t} />; break;
    case 'account': page = me ? <Account {...ctx} /> : <NeedLogin t={t} />; break;
    case 'seller': page = me && me.role === 'seller' ? <SellerPanel {...ctx} tab={parts[1] || 'overview'} /> : <NeedLogin t={t} />; break;
    case 'admin': page = me && me.role === 'admin' ? <AdminPanel {...ctx} tab={parts[1] || 'overview'} /> : <NeedLogin t={t} />; break;
    default: page = <Home {...ctx} />;
  }

  return (
    <div className="app">
      <Header {...ctx} route={route} params={params} changeLang={changeLang} setRegion={setRegion} />
      <div className="demo-bar">{t('demoBar')}</div>
      <main className="container">{page}</main>
      <footer className="footer">
        <div className="container fgrid">
          <div><div className="logo light"><span className="logo-mark">S</span>SubastaHub</div><p className="muted small">{t('footer')}</p></div>
          <div><b>{t('navExplore')}</b><a href="#/shop">{t('navShop')}</a><a href="#/auctions">{t('navAuctions')}</a><a href="#/stores">{t('navStores')}</a></div>
          <div><b>{t('sellHere')}</b><a href="#/register">{t('openStore')}</a><a href="#/seller/plan">{t('plans')}</a></div>
          <div><b>USDT</b><span className="muted small">Binance Pay · BEP20 · TRC20 · ERC20</span><button className="link" onClick={() => { if (confirm(t('resetConfirm'))) { S.resetDemo(); go('/'); } }}>{t('resetDemo')}</button></div>
        </div>
      </footer>
      {toast && <div className={'toast ' + toast.kind}>{toast.msg}</div>}
    </div>
  );
}

function NeedLogin({ t }) { return <div className="card center"><p>{t('needLogin')}</p><a className="btn" href="#/login">{t('login')}</a></div>; }

// ---------------- header ----------------
function Header({ s, me, t, lang, changeLang, route, params, region, setRegion }) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [q, setQ] = useState(params.get('q') || '');
  const [cat, setCat] = useState(params.get('cat') || 'all');
  const notes = me ? s.notices.filter((n) => n.userId === me.id) : [];
  const unread = notes.filter((n) => !n.read).length;
  const search = (e) => { e.preventDefault(); const p = new URLSearchParams(); if (q) p.set('q', q); if (cat !== 'all') p.set('cat', cat); go('/explore?' + p.toString()); };
  const act = (p) => (route === p || route.startsWith(p + '/') || route.startsWith(p + '?') ? 'active' : '');
  return (
    <header className="header">
      <div className="topbar"><div className="container trow">
        <span className="tb-green">🛡 {t('topCustody')}</span>
        <div className="tb-right">
          <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="region"><option value="all">🌐 Global ({t('all')})</option>{S.COUNTRIES.map((c) => <option key={c} value={c}>{flag(c)} {t('c_' + c)}</option>)}</select>
          <select value={lang} onChange={(e) => changeLang(e.target.value)} aria-label="language">{LANGS.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.name}</option>)}</select>
        </div>
      </div></div>
      <div className="container hrow">
        <a href="#/" className="logo"><span className="logo-mark">S</span><span>SubastaHub<small>GLOBAL COMMERCE &amp; AUCTIONS</small></span></a>
        <form className="searchbar" onSubmit={search}>
          <select value={cat} onChange={(e) => setCat(e.target.value)}><option value="all">{t('allCats')}</option>{CATS.map((c) => <option key={c} value={c}>{t('cat_' + c)}</option>)}</select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPh')} />
          <button>🔍 <span>{t('searchBtn')}</span></button>
        </form>
        <div className="hright">
          {me ? (
            <>
              {me.role !== 'admin' && <a href="#/wallet" className="wallet-pill" title={t('available')}>◆ {money(me.available)}</a>}
              <div className="bell-wrap">
                <button className="bell" onClick={() => { setOpen(!open); if (!open) S.markNoticesRead(me.id); }}>🔔{unread > 0 && <span className="badge">{unread}</span>}</button>
                {open && (
                  <div className="dropdown" onClick={() => setOpen(false)}>
                    {notes.length === 0 && <div className="muted p">{t('noNotices')}</div>}
                    {notes.slice(0, 12).map((n) => (
                      <a key={n.id} className="note" href={n.vars.pid ? '#/product/' + n.vars.pid : (me.role === 'seller' ? '#/seller/orders' : '#/account')}>{t(n.key, n.vars)}<small>{new Date(n.at).toLocaleTimeString()}</small></a>
                    ))}
                  </div>
                )}
              </div>
              <a href={me.role === 'admin' ? '#/admin' : me.role === 'seller' ? '#/seller' : '#/account'} className="avatar" title={me.name}>{me.name[0]}</a>
              <button className="link small hide-sm" onClick={() => { S.logout(); go('/'); }}>{t('logout')}</button>
            </>
          ) : (
            <>
              <a className="btn outline small" href="#/login">{t('login')}</a>
              <a className="btn small hide-sm" href="#/register">{t('register')}</a>
            </>
          )}
          <button className="burger" onClick={() => setMenu(!menu)} aria-label="menu">☰</button>
        </div>
      </div>
      <div className="catbar"><div className={'container nav ' + (menu ? 'open' : '')} onClick={() => setMenu(false)}>
        <a className={'pillnav ' + (route === '/' ? 'on' : '')} href="#/">{t('navExplore')}</a>
        <a className={act('/shop')} href="#/shop">🏷 {t('navShopUp')}</a>
        <a className={act('/auctions')} href="#/auctions">🔨 {t('navAuctionsUp')}</a>
        <a className={act('/stores')} href="#/stores">🏪 {t('navStores')}</a>
        {me && me.role === 'seller' && <a className={'hl ' + act('/seller')} href="#/seller">{t('navSeller')}</a>}
        {me && me.role === 'admin' && <a className={'hl ' + act('/admin')} href="#/admin">{t('navAdmin')}</a>}
        <span className="sep" />
        {['electronics', 'watches', 'machinery', 'vehicles', 'home', 'fashion'].map((c) => <a key={c} className="catlink" href={'#/explore?cat=' + c}>{t('cat_' + c)}</a>)}
        {me && me.role !== 'admin' && <a className="mobile-only" href="#/wallet">{t('wallet')}</a>}
        {me && me.role === 'buyer' && <a className="mobile-only" href="#/account">{t('myAccount')}</a>}
        {!me && <a className="mobile-only" href="#/register">{t('register')}</a>}
        {me && <a className="mobile-only" href="#/" onClick={() => S.logout()}>{t('logout')}</a>}
      </div></div>
    </header>
  );
}

// ---------------- cards ----------------
function Thumb({ p, s, big }) {
  const st = s.stores.find((x) => x.id === p.storeId);
  if (p.image) return <div className={'thumb ' + (big ? 'big' : '')}><img src={p.image} alt={p.title} loading="lazy" /></div>;
  return <div className={'thumb ' + (big ? 'big' : '')} style={{ background: `linear-gradient(135deg, ${st ? st.color : '#334155'}22, ${st ? st.color : '#334155'}55)` }}><span>{p.icon}</span></div>;
}
function ProductCard({ p, s, t, now, me, result }) {
  const st = s.stores.find((x) => x.id === p.storeId);
  const left = p.endsAt - now;
  const leader = p.leaderId && s.users.find((u) => u.id === p.leaderId);
  const quickBid = (e) => { e.preventDefault(); if (!me) return go('/login'); result(S.placeBid(p.id, me.id, S.minNextBid(p)), t('bidOk', { amount: S.minNextBid(p) })); };
  const live = p.type === 'auction' && p.status === 'active';
  return (
    <a className={'pcard ' + (S.isFeatured(p) ? 'feat' : '')} href={'#/product/' + p.id}>
      <div className="pimg">
        <Thumb p={p} s={s} />
        {p.type === 'auction' ? <span className={'timer ' + (live && left < 5 * 60e3 ? 'red' : '')}>🕒 {live ? fmtLeft(left, t) : t('ended')}</span> : null}
        <span className={'ribbon ' + (p.type === 'auction' ? 'blue' : 'green')}>{p.type === 'auction' ? (live ? t('liveAuction') : t('ended')) : t('buyNowTag')}</span>
        {S.isFeatured(p) && <span className="star">★ {t('featured')}</span>}
      </div>
      <div className="pbody">
        <div className="storeline"><span>🏬 {st && st.name}{st && st.verified ? ' ✔' : ''}</span><span className="muted">{st && t('c_' + st.country)}</span></div>
        <div className="ptitle">{p.title}</div>
        <div className="muted small clamp">{p.description}</div>
        {p.type === 'auction' ? (
          <div className="bidbox">
            <div><div className="muted xs">{p.bids.length ? t('currentBid') : t('startPrice')}</div><div className="mono">{money(p.bids.length ? p.currentBid : p.startPrice)}</div>{leader && <div className="leader">{t('leader')}: {mask(leader.name)}</div>}</div>
            <div className="right"><div className="muted xs">{t('minOffer')}</div><div className="mono blue">{money(S.minNextBid(p))}</div><div className="muted xs">+{p.increment} USDT inc.</div></div>
          </div>
        ) : (
          <div className="bidbox"><div><div className="muted xs">{t('price')}</div><div className="mono">{money(p.price)}</div></div><div className="right"><div className="muted xs">{t('condition')}</div><div className="small">{t('cond_' + (p.condition || 'new'))} · {p.stock} {t('inStock')}</div></div></div>
        )}
        {live ? <button className="btn dark full" onClick={quickBid}>🔨 {t('bidNow')}</button> : p.type === 'fixed' && p.status === 'active' ? <span className="btn dark full">🛒 {t('viewBuy')}</span> : null}
      </div>
    </a>
  );
}

// ---------------- pages ----------------
function Home(ctx) {
  const { s, t, region } = ctx;
  const inRegion = (p) => region === 'all' || (s.stores.find((x) => x.id === p.storeId) || {}).country === region;
  const active = s.products.filter((p) => p.status === 'active' && inRegion(p));
  const auctions = active.filter((p) => p.type === 'auction').sort((a, b) => (S.isFeatured(b) - S.isFeatured(a)) || a.endsAt - b.endsAt);
  const fixed = active.filter((p) => p.type === 'fixed').sort((a, b) => S.isFeatured(b) - S.isFeatured(a));
  return (
    <>
      <section className="hero">
        <div>
          <h1>{t('heroTitleA')} <span>{t('heroTitleB')}</span></h1>
          <p>{t('heroSub')}</p>
          <div className="row gap wrap">
            <a className="btn big" href="#/shop">{t('exploreDirect')} ({fixed.length})</a>
            <a className="btn white big" href="#/auctions">{t('seeLiveAuctions')} ({auctions.length})</a>
          </div>
        </div>
        <div className="hero-side">
          <div className="hstat"><span>{t('activeStores')}</span><b>{s.stores.length}</b></div>
          <div className="hstat"><span>{t('liveAuctions')}</span><b>{auctions.length}</b></div>
          <div className="onchain">🔒 {t('onchainNote')}</div>
        </div>
      </section>
      <div className="explore">
        <Filters {...ctx} f={{}} onChange={(f) => { const p = new URLSearchParams(); Object.entries(f).forEach(([k, v]) => v && v !== 'all' && p.set(k, v)); go('/explore?' + p.toString()); }} />
        <div>
          <SectionTitle title={<><span className="dot" />{t('endingSoon')}</>} sub={t('endingSoonSub')} link="#/auctions" t={t} />
          <div className="grid g2">{auctions.slice(0, 4).map((p) => <ProductCard key={p.id} p={p} {...ctx} />)}</div>
          <SectionTitle title={t('buyNow')} link="#/shop" t={t} />
          <div className="grid g3">{fixed.slice(0, 6).map((p) => <ProductCard key={p.id} p={p} {...ctx} />)}</div>
        </div>
      </div>
      <SectionTitle title={t('navStores')} link="#/stores" t={t} />
      <div className="grid stores">{s.stores.map((st) => <StoreCard key={st.id} st={st} s={s} t={t} />)}</div>
    </>
  );
}
function SectionTitle({ title, sub, link, t }) { return <div className="sectitle"><div><h2>{title}</h2>{sub && <div className="muted small">{sub}</div>}</div>{link && <a href={link}>{t('seeAll')} →</a>}</div>; }
function StoreCard({ st, s, t }) {
  const count = s.products.filter((p) => p.storeId === st.id && p.status === 'active').length;
  return (
    <a className="scard" href={'#/store/' + st.id}>
      <div className="sicon" style={{ background: st.color }}>{st.icon}</div>
      <div><b>{st.name}{st.verified ? ' ✔' : ''}</b><div className="muted small">{flag(st.country)} {t('c_' + st.country)} · {count} {t('listings')}</div></div>
    </a>
  );
}

function Filters({ s, t, f, onChange }) {
  const [x, setX] = useState({ cat: 'all', store: 'all', country: 'all', cond: 'all', type: 'all', min: '', max: '', feat: '', ...f });
  const set = (k, v) => { const n = { ...x, [k]: v }; setX(n); onChange(n); };
  return (
    <aside className="filters-box">
      <div className="row between"><b>☰ {t('advFilters')}</b><button className="link blue" onClick={() => { const n = { cat: 'all', store: 'all', country: 'all', cond: 'all', type: 'all', min: '', max: '', feat: '' }; setX(n); onChange(n); }}>{t('clear')}</button></div>
      <label>{t('category')}<select value={x.cat} onChange={(e) => set('cat', e.target.value)}><option value="all">{t('allCats')}</option>{CATS.map((c) => <option key={c} value={c}>{t('cat_' + c)}</option>)}</select></label>
      <label>{t('type')}<select value={x.type} onChange={(e) => set('type', e.target.value)}><option value="all">{t('all')}</option><option value="auction">{t('kindAuction')}</option><option value="fixed">{t('kindFixed')}</option></select></label>
      <label>{t('storeSeller')}<select value={x.store} onChange={(e) => set('store', e.target.value)}><option value="all">{t('allStores')}</option>{s.stores.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}</select></label>
      <label>{t('countryOrigin')}<select value={x.country} onChange={(e) => set('country', e.target.value)}><option value="all">{t('allCountries')}</option>{S.COUNTRIES.map((c) => <option key={c} value={c}>{flag(c)} {t('c_' + c)}</option>)}</select></label>
      <div className="lbl">{t('condition')}</div>
      <div className="seg">{['all', 'new', 'used'].map((c) => <button key={c} className={x.cond === c ? 'on' : ''} onClick={() => set('cond', c)}>{c === 'all' ? t('all') : t('cond_' + c)}</button>)}</div>
      <div className="lbl">{t('priceRange')} (USDT)</div>
      <div className="two tight"><input placeholder="Min" type="number" value={x.min} onChange={(e) => set('min', e.target.value)} /><input placeholder="Max" type="number" value={x.max} onChange={(e) => set('max', e.target.value)} /></div>
      <label className="check"><input type="checkbox" checked={!!x.feat} onChange={(e) => set('feat', e.target.checked ? '1' : '')} /> {t('onlyFeatured')}</label>
    </aside>
  );
}

function Explore(ctx) {
  const { s, t, params, region } = ctx;
  const init = Object.fromEntries(params.entries());
  const [f, setF] = useState({ cat: 'all', store: 'all', country: 'all', cond: 'all', type: 'all', min: '', max: '', feat: '', ...init });
  const [sort, setSort] = useState(init.type === 'auction' ? 'ending' : 'featured');
  const q = (init.q || '').toLowerCase();
  const storeOf = (p) => s.stores.find((x) => x.id === p.storeId) || {};
  const priceOf = (p) => (p.type === 'auction' ? (p.bids.length ? p.currentBid : p.startPrice) : p.price);
  let list = s.products.filter((p) => p.status === 'active'
    && (!q || (p.title + ' ' + p.description + ' ' + storeOf(p).name).toLowerCase().includes(q))
    && (f.cat === 'all' || p.category === f.cat) && (f.type === 'all' || p.type === f.type)
    && (f.store === 'all' || p.storeId === f.store) && (f.country === 'all' || storeOf(p).country === f.country)
    && (region === 'all' || storeOf(p).country === region)
    && (f.cond === 'all' || (p.condition || 'new') === f.cond)
    && (!f.min || priceOf(p) >= Number(f.min)) && (!f.max || priceOf(p) <= Number(f.max)) && (!f.feat || S.isFeatured(p)));
  const sorters = { featured: (a, b) => S.isFeatured(b) - S.isFeatured(a) || b.createdAt - a.createdAt, ending: (a, b) => (a.endsAt || 9e15) - (b.endsAt || 9e15), priceUp: (a, b) => priceOf(a) - priceOf(b), priceDown: (a, b) => priceOf(b) - priceOf(a) };
  list = list.sort(sorters[sort]);
  const title = f.type === 'auction' ? t('navAuctions') : f.type === 'fixed' ? t('navShop') : q ? `${t('resultsFor')} "${init.q}"` : t('navExplore');
  return (
    <div className="explore mt">
      <Filters {...ctx} f={f} onChange={setF} />
      <div>
        <div className="row between wrap gap"><div><h1 className="m0">{title}</h1><div className="muted small">{list.length} {t('results')}</div></div>
          <select className="sortsel" value={sort} onChange={(e) => setSort(e.target.value)}><option value="featured">{t('sortFeatured')}</option><option value="ending">{t('sortEnding')}</option><option value="priceUp">{t('sortPriceUp')}</option><option value="priceDown">{t('sortPriceDown')}</option></select></div>
        {list.length === 0 ? <div className="card center muted mt">{t('nothing')}</div> : <div className="grid g3 mt">{list.map((p) => <ProductCard key={p.id} p={p} {...ctx} />)}</div>}
      </div>
    </div>
  );
}

function Stores(ctx) {
  return (<><h1>{ctx.t('navStores')}</h1><div className="grid stores">{ctx.s.stores.map((st) => <StoreCard key={st.id} st={st} s={ctx.s} t={ctx.t} />)}</div></>);
}
function StorePage(ctx) {
  const { s, t, id } = ctx;
  const st = s.stores.find((x) => x.id === id);
  if (!st) return <div className="card">{t('nothing')}</div>;
  const items = s.products.filter((p) => p.storeId === id && p.status === 'active');
  const sold = s.orders.filter((o) => o.storeId === id && o.status === 'completed').length;
  return (
    <>
      <div className="storehead" style={{ borderColor: st.color }}>
        <div className="sicon lg" style={{ background: st.color }}>{st.icon}</div>
        <div><h1>{st.name}{st.verified ? <span className="verified">✔ {t('verified')}</span> : null}</h1><p className="muted">{st.description || '—'}</p><div className="small">{flag(st.country)} {t('c_' + st.country)} · {items.length} {t('listings')} · {sold} {t('completedSales')} · ⭐ 4.9</div></div>
      </div>
      <div className="grid g4">{items.map((p) => <ProductCard key={p.id} p={p} {...ctx} />)}</div>
    </>
  );
}

function ProductPage(ctx) {
  const { s, t, me, id, now, result, flash } = ctx;
  const p = s.products.find((x) => x.id === id);
  const [amount, setAmount] = useState('');
  if (!p) return <div className="card">{t('nothing')}</div>;
  const st = s.stores.find((x) => x.id === p.storeId);
  const name = (uid) => { const u = s.users.find((x) => x.id === uid); return u ? u.name : '?'; };
  const left = p.endsAt - now;
  const min = p.type === 'auction' ? S.minNextBid(p) : 0;
  const isOwner = me && st && st.ownerId === me.id;
  const leading = me && p.leaderId === me.id;
  const iBid = me && p.bids.some((b) => b.userId === me.id);

  const bid = (val) => {
    if (!me) return go('/login');
    const r = S.placeBid(p.id, me.id, val || amount);
    if (result(r, t('bidOk', { amount: Number(val || amount) }))) setAmount('');
  };
  const buy = () => {
    if (!me) return go('/login');
    const r = S.buyNow(p.id, me.id);
    if (result(r, t('buyOk'))) go('/account');
  };

  return (
    <div className="pdp">
      <div><Thumb p={p} s={s} big /></div>
      <div>
        <a className="muted small" href={'#/store/' + st.id}>🏬 {st.name}{st.verified ? ' ✔' : ''} · {flag(st.country)} {t('c_' + st.country)}</a>
        <h1 className="mt0">{p.title}</h1>
        <div className="row gap wrap small"><span className="pill">{t('cond_' + (p.condition || 'new'))}</span><span className="pill">{t('cat_' + p.category)}</span>{S.isFeatured(p) && <span className="pill o-paid">★ {t('featured')}</span>}</div>
        <p className="muted">{p.description}</p>
        {p.type === 'auction' ? (
          <div className="card">
            <div className="row between">
              <div><div className="muted xs">{p.bids.length ? t('currentBid') : t('startPrice')}</div><div className="price">{money(p.bids.length ? p.currentBid : p.startPrice)}</div></div>
              <div className="right"><div className="muted xs">{p.status === 'active' ? t('endsIn') : t('status')}</div><div className={'count ' + (left < 60e3 && p.status === 'active' ? 'red' : '')}>{p.status === 'active' ? fmtLeft(left, t) : t('ended')}</div></div>
            </div>
            {p.extended > 0 && p.status === 'active' && <div className="info xs">{t('extended')}</div>}
            {p.status === 'active' && !isOwner && (
              <>
                {leading && <div className="ok-box">✔ {t('youLead', { amount: p.currentBid })}</div>}
                {!leading && iBid && <div className="warn-box">{t('youOutbid')}</div>}
                <div className="bidrow">
                  <input type="number" min={min} step="0.01" placeholder={t('minBid', { min })} value={amount} onChange={(e) => setAmount(e.target.value)} />
                  <button className="btn" onClick={() => bid()}>{t('placeBid')}</button>
                </div>
                <div className="row gap quick">
                  {[0, 2, 5].map((k) => { const v = Math.round((min + k * p.increment) * 100) / 100; return <button key={k} className="chip" onClick={() => bid(v)}>{money(v)}</button>; })}
                </div>
                <div className="muted xs">🔒 {t('holdNote')}{me ? ' ' + t('yourAvailable', { amount: me.available }) : ''}</div>
              </>
            )}
            {isOwner && <div className="info">{t('ownListing')}</div>}
            {p.status === 'sold' && <div className="ok-box">🏆 {t('wonBy', { name: mask(name(p.winnerId)), amount: p.currentBid })}{me && p.winnerId === me.id ? ' — ' + t('thatsYou') : ''}</div>}
            {p.status === 'ended' && <div className="info">{t('noBidsEnded')}</div>}
          </div>
        ) : (
          <div className="card">
            <div className="muted xs">{t('price')}</div><div className="price">{money(p.price)}</div>
            <div className="muted small">{p.stock} {t('inStock')}</div>
            {p.status === 'active' && !isOwner && <button className="btn big full mt" onClick={buy}>{t('buyWithUsdt')}</button>}
            {isOwner && <div className="info">{t('ownListing')}</div>}
            <div className="muted xs mt">🔒 {t('escrowNote')}</div>
          </div>
        )}
        {p.type === 'auction' && (
          <div className="card">
            <h3>{t('bidHistory')} ({p.bids.length})</h3>
            {p.bids.length === 0 && <div className="muted">{t('noBidsYet')}</div>}
            <ul className="bids">{p.bids.slice(0, 15).map((b, i) => (
              <li key={i} className={i === 0 ? 'top' : ''}><span>{me && b.userId === me.id ? t('you') : mask(name(b.userId))}</span><b>{money(b.amount)}</b><small>{new Date(b.at).toLocaleTimeString()}</small></li>
            ))}</ul>
          </div>
        )}
        {me && me.role === 'admin' && p.status === 'active' && (
          <div className="row gap">
            {p.type === 'auction' && <button className="btn ghost small" onClick={() => { S.closeDueAuctions(p.id); flash(t('closedNow')); }}>{t('closeNow')}</button>}
            <button className="btn danger small" onClick={() => { S.removeProduct(p.id); flash(t('removed')); }}>{t('remove')}</button>
          </div>
        )}
      </div>
    </div>
  );
}

function Login({ t, result }) {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const doLogin = (e, p) => { const r = S.login(e, p); if (result(r)) { const u = r.user; go(u.role === 'admin' ? '/admin' : u.role === 'seller' ? '/seller' : '/'); } };
  const demos = [['comprador@demo.com', 'demo123', 'roleBuyer'], ['comprador2@demo.com', 'demo123', 'roleBuyer'], ['vendedor@demo.com', 'demo123', 'roleSeller'], ['admin@demo.com', 'admin123', 'roleAdmin']];
  return (
    <div className="auth">
      <div className="card">
        <h1>{t('login')}</h1>
        <form onSubmit={(e) => { e.preventDefault(); doLogin(email, pw); }}>
          <label>{t('email')}<input value={email} onChange={(e) => setEmail(e.target.value)} type="email" /></label>
          <label>{t('password')}<input value={pw} onChange={(e) => setPw(e.target.value)} type="password" /></label>
          <button className="btn full">{t('login')}</button>
        </form>
        <p className="small center">{t('noAccount')} <a href="#/register">{t('register')}</a></p>
      </div>
      <div className="card">
        <h3>{t('demoAccounts')}</h3>
        <p className="muted small">{t('demoAccountsSub')}</p>
        {demos.map(([e, p, r]) => (
          <button key={e} className="demo-acc" onClick={() => doLogin(e, p)}><b>{t(r)}</b><span>{e}</span></button>
        ))}
      </div>
    </div>
  );
}

function Register({ t, result }) {
  const [f, setF] = useState({ name: '', email: '', password: '', role: 'buyer', storeName: '', country: 'ES' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = (e) => { e.preventDefault(); const r = S.register(f); if (result(r, t('welcome'))) go(f.role === 'seller' ? '/seller' : '/wallet'); };
  return (
    <div className="auth single">
      <div className="card">
        <h1>{t('register')}</h1>
        <div className="roles">
          {['buyer', 'seller'].map((r) => (
            <button key={r} type="button" className={'role ' + (f.role === r ? 'on' : '')} onClick={() => setF({ ...f, role: r })}>
              <span>{r === 'buyer' ? '🛒' : '🏪'}</span><b>{t(r === 'buyer' ? 'iBuy' : 'iSell')}</b><small>{t(r === 'buyer' ? 'iBuySub' : 'iSellSub')}</small>
            </button>
          ))}
        </div>
        <form onSubmit={submit}>
          <label>{t('fullName')}<input value={f.name} onChange={set('name')} /></label>
          <label>{t('email')}<input type="email" value={f.email} onChange={set('email')} /></label>
          <label>{t('password')}<input type="password" value={f.password} onChange={set('password')} /></label>
          {f.role === 'seller' && <label>{t('storeName')}<input value={f.storeName} onChange={set('storeName')} /></label>}
          <label>{t('country')}<select value={f.country} onChange={set('country')}>{S.COUNTRIES.map((c) => <option key={c} value={c}>{flag(c)} {t('c_' + c)}</option>)}</select></label>
          <button className="btn full">{t('createAccount')}</button>
        </form>
      </div>
    </div>
  );
}

// ---------------- wallet ----------------
function Wallet(ctx) {
  const { s, me, t, result } = ctx;
  const [dep, setDep] = useState(100); const [pay, setPay] = useState(null);
  const [wd, setWd] = useState(''); const [addr, setAddr] = useState('');
  const escrow = s.orders.filter((o) => o.buyerId === me.id && ['paid', 'shipped'].includes(o.status)).reduce((a, o) => a + o.amount, 0);
  const txs = s.txs.filter((x) => x.userId === me.id);
  const feePct = s.settings.withdrawFeePct;
  const fee = Math.round((Number(wd) || 0) * feePct) / 100;
  const startPay = () => { if (!(Number(dep) > 0)) return; setPay({ amount: Number(dep), id: 'BP' + Date.now().toString().slice(-8), stage: 'qr' }); };
  useEffect(() => {
    if (!pay || pay.stage !== 'paying') return undefined;
    const tm = setTimeout(() => { S.deposit(me.id, pay.amount, pay.id); setPay({ ...pay, stage: 'done' }); }, 2200);
    return () => clearTimeout(tm);
  }, [pay, me.id]);
  return (
    <>
      <h1>{t('wallet')}</h1>
      <div className="stats">
        <Stat label={t('available')} value={money(me.available)} accent />
        <Stat label={t('heldBids')} value={money(me.held)} hint={t('heldBidsHint')} />
        {me.role !== 'seller' && <Stat label={t('inEscrow')} value={money(escrow)} hint={t('inEscrowHint')} />}
      </div>
      <div className="two">
        <div className="card">
          <h3>⬇ {t('deposit')}</h3>
          <p className="muted small">{t('depositSub')}</p>
          <div className="row gap wrap">{[50, 100, 250, 500].map((v) => <button key={v} className={'chip ' + (Number(dep) === v ? 'on' : '')} onClick={() => setDep(v)}>{v} USDT</button>)}</div>
          <div className="bidrow"><input type="number" value={dep} onChange={(e) => setDep(e.target.value)} /><button className="btn binance-btn" onClick={startPay}>◆ {t('payBinance')}</button></div>
        </div>
        <div className="card">
          <h3>⬆ {t('withdraw')}</h3>
          <p className="muted small">{t('withdrawSub', { pct: feePct })}</p>
          <label>{t('amount')}<input type="number" value={wd} onChange={(e) => setWd(e.target.value)} placeholder="0.00" /></label>
          <label>{t('walletAddress')}<input value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="TRC20 / BEP20 / Binance ID" /></label>
          {Number(wd) > 0 && <div className="feebox"><span>{t('fee')} ({feePct}%)</span><b>−{money(fee)}</b><span>{t('youReceive')}</span><b>{money(Number(wd) - fee)}</b></div>}
          <button className="btn full" onClick={() => { const r = S.withdraw(me.id, wd, addr); if (result(r, r.ok ? t('withdrawOk', { net: r.net, fee: r.fee }) : '')) { setWd(''); } }}>{t('withdraw')}</button>
        </div>
      </div>
      <div className="card">
        <h3>{t('transactions')}</h3>
        <TxTable txs={txs} t={t} />
      </div>
      {pay && (
        <div className="modal" onClick={() => pay.stage !== 'paying' && setPay(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="bp-head">◆ Binance Pay</div>
            {pay.stage === 'qr' && (<>
              <div className="center"><div className="muted small">{t('payAmount')}</div><div className="price">{money(pay.amount)}</div></div>
              <FakeQR seed={pay.id} />
              <div className="muted xs center">{t('scanQr')}<br />Order: {pay.id}</div>
              <button className="btn binance-btn full mt" onClick={() => setPay({ ...pay, stage: 'paying' })}>{t('simulatePay')}</button>
            </>)}
            {pay.stage === 'paying' && <div className="center p"><div className="spinner" /> {t('waitingConfirm')}</div>}
            {pay.stage === 'done' && <div className="center p"><div className="bigok">✔</div><b>{t('depositOk', { amount: pay.amount })}</b><button className="btn full mt" onClick={() => setPay(null)}>OK</button></div>}
          </div>
        </div>
      )}
    </>
  );
}
function FakeQR({ seed }) {
  const cells = useMemo(() => { let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0; const out = []; for (let i = 0; i < 441; i++) { h = (h * 1103515245 + 12345) >>> 0; out.push((h >> 16) & 1); } return out; }, [seed]);
  const finder = (x, y) => [[0, 0], [14, 0], [0, 14]].some(([fx, fy]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7);
  return (
    <svg viewBox="0 0 21 21" className="qr">{cells.map((c, i) => { const x = i % 21, y = Math.floor(i / 21); if (finder(x, y)) { const fx = x < 7 ? 0 : 14, fy = y < 7 ? 0 : 14; const dx = x - fx, dy = y - fy; const on = dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx > 1 && dx < 5 && dy > 1 && dy < 5); return on ? <rect key={i} x={x} y={y} width="1" height="1" /> : null; } return c ? <rect key={i} x={x} y={y} width="1" height="1" /> : null; })}</svg>
  );
}
function Stat({ label, value, hint, accent }) { return <div className={'stat ' + (accent ? 'accent' : '')}><div className="muted xs">{label}</div><div className="sv">{value}</div>{hint && <div className="muted xs">{hint}</div>}</div>; }
function TxTable({ txs, t, users }) {
  if (!txs.length) return <div className="muted">{t('nothing')}</div>;
  return (
    <div className="tablewrap"><table><thead><tr><th>{t('date')}</th>{users && <th>{t('user')}</th>}<th>{t('type')}</th><th>{t('detail')}</th><th className="right">{t('amount')}</th></tr></thead>
      <tbody>{txs.slice(0, 60).map((x) => (
        <tr key={x.id}><td className="nowrap">{new Date(x.at).toLocaleString()}</td>{users && <td>{(users.find((u) => u.id === x.userId) || {}).name}</td>}<td><span className={'tt tt-' + x.type}>{t('tx_' + x.type)}</span></td><td className="muted small">{x.ref}</td><td className={'right nowrap ' + (x.amount >= 0 ? 'pos' : 'neg')}>{x.amount >= 0 ? '+' : ''}{x.amount.toFixed(2)}</td></tr>
      ))}</tbody></table></div>
  );
}

// ---------------- buyer account ----------------
function Account(ctx) {
  const { s, me, t, now, result } = ctx;
  const myAuctions = s.products.filter((p) => p.type === 'auction' && p.bids.some((b) => b.userId === me.id));
  const orders = s.orders.filter((o) => o.buyerId === me.id);
  const stateOf = (p) => (p.status === 'active' ? (p.leaderId === me.id ? 'leading' : 'outbid') : p.winnerId === me.id ? 'won' : 'lost');
  return (
    <>
      <h1>{t('myAccount')}</h1>
      <div className="stats">
        <Stat label={t('available')} value={money(me.available)} accent />
        <Stat label={t('heldBids')} value={money(me.held)} />
        <Stat label={t('activeBids')} value={myAuctions.filter((p) => p.status === 'active').length} />
        <Stat label={t('orders')} value={orders.length} />
      </div>
      <div className="card">
        <h3>{t('myBids')}</h3>
        {myAuctions.length === 0 ? <div className="muted">{t('noMyBids')} <a href="#/auctions">{t('seeAuctions')}</a></div> : (
          <div className="tablewrap"><table><thead><tr><th>{t('product')}</th><th>{t('myMax')}</th><th>{t('currentBid')}</th><th>{t('endsIn')}</th><th>{t('status')}</th></tr></thead>
            <tbody>{myAuctions.map((p) => { const st = stateOf(p); const mine = Math.max(...p.bids.filter((b) => b.userId === me.id).map((b) => b.amount)); return (
              <tr key={p.id}><td><a href={'#/product/' + p.id}>{p.title}</a></td><td>{money(mine)}</td><td>{money(p.currentBid)}</td><td className="nowrap">{p.status === 'active' ? fmtLeft(p.endsAt - now, t) : t('ended')}</td><td><span className={'pill ' + st}>{t('st_' + st)}</span>{st === 'outbid' && <a className="small ml" href={'#/product/' + p.id}>{t('bidAgain')}</a>}</td></tr>); })}</tbody></table></div>
        )}
      </div>
      <div className="card">
        <h3>{t('myOrders')}</h3>
        <OrdersTable orders={orders} s={s} t={t} actions={(o) => ['paid', 'shipped'].includes(o.status) && <button className="btn small" onClick={() => result(S.confirmReceived(o.id, me.id), t('receivedOk'))}>{t('confirmReceived')}</button>} />
        <div className="muted xs mt">🔒 {t('escrowNote')}</div>
      </div>
    </>
  );
}
function OrdersTable({ orders, s, t, actions, showBuyer, showSeller }) {
  if (!orders.length) return <div className="muted">{t('nothing')}</div>;
  const nm = (id) => (s.users.find((u) => u.id === id) || {}).name;
  return (
    <div className="tablewrap"><table><thead><tr><th>{t('order')}</th><th>{t('product')}</th>{showBuyer && <th>{t('buyer')}</th>}{showSeller && <th>{t('seller')}</th>}<th>{t('amount')}</th><th>{t('status')}</th><th></th></tr></thead>
      <tbody>{orders.map((o) => (
        <tr key={o.id}><td className="nowrap">{o.id}<div className="muted xs">{t(o.kind === 'auction' ? 'kindAuction' : 'kindFixed')}</div></td><td>{o.title}</td>{showBuyer && <td>{nm(o.buyerId)}</td>}{showSeller && <td>{nm(o.sellerId)}</td>}<td className="nowrap">{money(o.amount)}{o.commission ? <div className="muted xs">{t('commission')}: {o.commission.toFixed(2)}</div> : null}</td><td><span className={'pill o-' + o.status}>{t('os_' + o.status)}</span>{o.tracking ? <div className="muted xs">{o.tracking}</div> : null}</td><td className="nowrap">{actions && actions(o)}</td></tr>
      ))}</tbody></table></div>
  );
}

// ---------------- seller panel ----------------
function Tabs({ base, tab, items, t }) {
  return <div className="tabs">{items.map(([k, label]) => <a key={k} className={tab === k ? 'on' : ''} href={`#/${base}/${k}`}>{t(label)}</a>)}</div>;
}
function SellerPanel(ctx) {
  const { s, me, t, tab, now, result, flash } = ctx;
  const store = s.stores.find((x) => x.id === me.storeId);
  const mine = s.products.filter((p) => p.storeId === me.storeId && p.status !== 'removed');
  const orders = s.orders.filter((o) => o.sellerId === me.id);
  const pending = orders.filter((o) => ['paid', 'shipped'].includes(o.status));
  const earned = orders.filter((o) => o.status === 'completed').reduce((a, o) => a + o.amount - (o.commission || 0), 0);
  return (
    <>
      <div className="row between wrap"><h1>{t('navSeller')} — {store.name}</h1><a className="btn" href="#/seller/new">+ {t('newProduct')}</a></div>
      <Tabs base="seller" tab={tab} t={t} items={[['overview', 'overview'], ['products', 'myProducts'], ['new', 'newProduct'], ['orders', 'sales'], ['plan', 'plans'], ['store', 'myStore']]} />
      {tab === 'overview' && (<>
        <div className="stats">
          <Stat label={t('activeListings')} value={mine.filter((p) => p.status === 'active').length} />
          <Stat label={t('liveAuctions')} value={mine.filter((p) => p.type === 'auction' && p.status === 'active').length} />
          <Stat label={t('pendingEscrow')} value={money(pending.reduce((a, o) => a + o.amount, 0))} hint={t('pendingEscrowHint')} />
          <Stat label={t('earned')} value={money(earned)} accent hint={t('commissionHint', { pct: `${t('kindFixed')} ${s.settings.commissionPct}% · ${t('kindAuction')} ${s.settings.auctionCommissionPct}%` })} />
        </div>
        <div className="card"><h3>{t('liveAuctions')}</h3><SellerProducts list={mine.filter((p) => p.type === 'auction' && p.status === 'active')} {...ctx} /></div>
        <div className="card"><h3>{t('toShip')}</h3><OrdersTable orders={orders.filter((o) => o.status === 'paid')} s={s} t={t} showBuyer actions={(o) => <ShipBtn o={o} {...ctx} />} /></div>
      </>)}
      {tab === 'products' && <div className="card"><SellerProducts list={mine} {...ctx} /></div>}
      {tab === 'new' && <NewProduct {...ctx} />}
      {tab === 'orders' && <div className="card"><OrdersTable orders={orders} s={s} t={t} showBuyer actions={(o) => o.status === 'paid' && <ShipBtn o={o} {...ctx} />} /></div>}
      {tab === 'store' && <StoreEdit store={store} {...ctx} />}
      {tab === 'plan' && <PlanPage store={store} {...ctx} />}
    </>
  );
}
function ShipBtn({ o, me, t, result }) {
  return <button className="btn small" onClick={() => { const tr = prompt(t('trackingPrompt'), 'DHL 12345678'); if (tr !== null) result(S.markShipped(o.id, me.id, tr), t('shippedOk')); }}>{t('markShipped')}</button>;
}
function SellerProducts({ list, s, t, now, result, me }) {
  if (!list.length) return <div className="muted">{t('nothing')}</div>;
  const nm = (id) => (s.users.find((u) => u.id === id) || {}).name;
  return (
    <div className="tablewrap"><table><thead><tr><th>{t('product')}</th><th>{t('type')}</th><th>{t('price')}</th><th>{t('status')}</th><th></th></tr></thead>
      <tbody>{list.map((p) => (
        <tr key={p.id}><td><a href={'#/product/' + p.id}>{p.title}</a></td><td>{t(p.type === 'auction' ? 'kindAuction' : 'kindFixed')}</td>
          <td className="nowrap">{p.type === 'auction' ? <>{money(p.bids.length ? p.currentBid : p.startPrice)}<div className="muted xs">{p.bids.length} {t('bids')}{p.leaderId ? ' · ' + mask(nm(p.leaderId)) : ''}</div></> : <>{money(p.price)}<div className="muted xs">{p.stock} {t('inStock')}</div></>}</td>
          <td className="nowrap">{p.status === 'active' ? (p.type === 'auction' ? '⏱ ' + fmtLeft(p.endsAt - now, t) : t('os_active')) : t('st_' + p.status)}</td>
          <td className="nowrap">{p.status === 'active' && <>{S.isFeatured(p) ? <span className="pill o-paid">★ {t('featured')}</span> : <button className="btn small gold" onClick={() => result(S.featureProduct(me.id, p.id), t('featuredOk'))}>★ {t('featureFor', { price: s.settings.featuredPrice })}</button>} <button className="btn ghost small" onClick={() => { if (confirm(t('removeConfirm'))) result(S.removeProduct(p.id), t('removed')); }}>{t('remove')}</button></>}</td></tr>
      ))}</tbody></table></div>
  );
}
function NewProduct({ me, t, result }) {
  const [f, setF] = useState({ title: '', description: '', category: 'electronics', type: 'auction', startPrice: '', increment: '5', minutes: '10', price: '', stock: '1', image: null, condition: 'new' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const onImg = (e) => {
    const file = e.target.files[0]; if (!file) return;
    const img = new Image(); const rd = new FileReader();
    rd.onload = () => { img.onload = () => { const c = document.createElement('canvas'); const sc = Math.min(1, 480 / img.width); c.width = img.width * sc; c.height = img.height * sc; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); setF((x) => ({ ...x, image: c.toDataURL('image/jpeg', 0.75) })); }; img.src = rd.result; };
    rd.readAsDataURL(file);
  };
  const submit = (e) => { e.preventDefault(); const r = S.createProduct(me.id, f); if (result(r, t('published'))) go('/product/' + r.id); };
  return (
    <form className="card form" onSubmit={submit}>
      <div className="roles">
        {['auction', 'fixed'].map((k) => <button type="button" key={k} className={'role ' + (f.type === k ? 'on' : '')} onClick={() => setF({ ...f, type: k })}><span>{k === 'auction' ? '🔨' : '🏷️'}</span><b>{t(k === 'auction' ? 'kindAuction' : 'kindFixed')}</b></button>)}
      </div>
      <label>{t('title')}<input value={f.title} onChange={set('title')} /></label>
      <label>{t('description')}<textarea rows="3" value={f.description} onChange={set('description')} /></label>
      <div className="two">
        <label>{t('category')}<select value={f.category} onChange={set('category')}>{CATS.map((c) => <option key={c} value={c}>{t('cat_' + c)}</option>)}</select></label>
        <label>{t('condition')}<select value={f.condition} onChange={set('condition')}><option value="new">{t('cond_new')}</option><option value="used">{t('cond_used')}</option></select></label>
        <label>{t('photo')}<input type="file" accept="image/*" onChange={onImg} /></label>
      </div>
      {f.image && <img src={f.image} alt="" className="preview" />}
      {f.type === 'auction' ? (
        <div className="three">
          <label>{t('startPrice')} (USDT)<input type="number" value={f.startPrice} onChange={set('startPrice')} /></label>
          <label>{t('increment')} (USDT)<input type="number" value={f.increment} onChange={set('increment')} /></label>
          <label>{t('duration')}<select value={f.minutes} onChange={set('minutes')}><option value="2">2 min (demo)</option><option value="10">10 min</option><option value="60">1 h</option><option value="1440">1 {t('day')}</option><option value="4320">3 {t('days')}</option><option value="10080">7 {t('days')}</option></select></label>
        </div>
      ) : (
        <div className="two">
          <label>{t('price')} (USDT)<input type="number" value={f.price} onChange={set('price')} /></label>
          <label>{t('stock')}<input type="number" value={f.stock} onChange={set('stock')} /></label>
        </div>
      )}
      <button className="btn big">{t('publish')}</button>
    </form>
  );
}
function StoreEdit({ store, t, result }) {
  const [f, setF] = useState({ name: store.name, description: store.description, color: store.color, icon: store.icon, country: store.country || 'ES' });
  return (
    <form className="card form" onSubmit={(e) => { e.preventDefault(); result(S.updateStore(store.id, f), t('saved')); }}>
      <label>{t('storeName')}<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label>{t('country')}<select value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })}>{S.COUNTRIES.map((c) => <option key={c} value={c}>{flag(c)} {t('c_' + c)}</option>)}</select></label>
      <label>{t('description')}<textarea rows="3" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
      <div className="two">
        <label>{t('color')}<input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} /></label>
        <label>{t('icon')}<select value={f.icon} onChange={(e) => setF({ ...f, icon: e.target.value })}>{['🏪', '💻', '⌚', '👗', '🏠', '⚽', '🎨', '🚗', '📚', '💎'].map((i) => <option key={i}>{i}</option>)}</select></label>
      </div>
      <div className="row gap"><button className="btn">{t('save')}</button><a className="btn ghost" href={'#/store/' + store.id}>{t('viewStore')}</a></div>
    </form>
  );
}

// ---------------- admin panel ----------------
function AdminPanel(ctx) {
  const { s, t, tab, now, result, flash } = ctx;
  const humans = s.users.filter((u) => !u.bot);
  const gmv = s.orders.filter((o) => o.status !== 'refunded').reduce((a, o) => a + o.amount, 0);
  const escrow = s.orders.filter((o) => ['paid', 'shipped'].includes(o.status)).reduce((a, o) => a + o.amount, 0);
  const [cfg, setCfg] = useState({ ...s.settings });
  const nm = (id) => (s.users.find((u) => u.id === id) || {}).name;
  return (
    <>
      <h1>{t('navAdmin')}</h1>
      <Tabs base="admin" tab={tab} t={t} items={[['overview', 'overview'], ['users', 'users'], ['listings', 'listingsTab'], ['orders', 'orders'], ['txs', 'transactions'], ['settings', 'settings']]} />
      {tab === 'overview' && (<>
        <div className="stats">
          <Stat label={t('users')} value={humans.length} hint={`${humans.filter((u) => u.role === 'buyer').length} ${t('buyers')} · ${humans.filter((u) => u.role === 'seller').length} ${t('sellers')}`} />
          <Stat label={t('liveAuctions')} value={s.products.filter((p) => p.type === 'auction' && p.status === 'active').length} />
          <Stat label={t('gmv')} value={money(gmv)} />
          <Stat label={t('inEscrow')} value={money(escrow)} />
        </div>
        <h3 className="mt">{t('platformRevenue')}: {money((s.platform.commission || 0) + (s.platform.auctionCommission || 0) + (s.platform.withdrawFees || 0) + (s.platform.subscriptions || 0) + (s.platform.featured || 0))}</h3>
        <div className="stats">
          <Stat label={t('commissionEarned')} value={money(s.platform.commission)} accent hint={`${s.settings.commissionPct}%`} />
          <Stat label={t('auctionCommissions')} value={money(s.platform.auctionCommission)} accent hint={`${s.settings.auctionCommissionPct}%`} />
          <Stat label={t('withdrawFees')} value={money(s.platform.withdrawFees)} accent hint={`${s.settings.withdrawFeePct}%`} />
          <Stat label={t('subscriptions')} value={money(s.platform.subscriptions)} accent hint={`Pro ${s.settings.planPro} · Premium ${s.settings.planPremium}`} />
          <Stat label={t('featuredRevenue')} value={money(s.platform.featured)} accent hint={`${s.settings.featuredPrice} USDT / 7d`} />
        </div>
        <div className="card"><h3>{t('latestTx')}</h3><TxTable txs={s.txs.slice(0, 12)} users={s.users} t={t} /></div>
      </>)}
      {tab === 'users' && (
        <div className="card"><div className="tablewrap"><table><thead><tr><th>{t('fullName')}</th><th>{t('email')}</th><th>{t('role')}</th><th>{t('available')}</th><th>{t('heldBids')}</th><th>{t('status')}</th><th></th></tr></thead>
          <tbody>{humans.map((u) => (
            <tr key={u.id}><td>{u.name}</td><td className="small">{u.email}</td><td>{t(u.role === 'buyer' ? 'roleBuyer' : u.role === 'seller' ? 'roleSeller' : 'roleAdmin')}</td><td className="nowrap">{u.available.toFixed(2)}</td><td className="nowrap">{u.held.toFixed(2)}</td><td><span className={'pill ' + (u.active ? 'leading' : 'outbid')}>{t(u.active ? 'activeU' : 'blockedU')}</span></td>
              <td>{u.role !== 'admin' && <button className="btn ghost small" onClick={() => result(S.toggleUser(u.id))}>{t(u.active ? 'block' : 'unblock')}</button>}</td></tr>
          ))}</tbody></table></div></div>
      )}
      {tab === 'listings' && (
        <div className="card"><div className="tablewrap"><table><thead><tr><th>{t('product')}</th><th>{t('store')}</th><th>{t('type')}</th><th>{t('price')}</th><th>{t('status')}</th><th></th></tr></thead>
          <tbody>{s.products.filter((p) => p.status !== 'removed').map((p) => (
            <tr key={p.id}><td><a href={'#/product/' + p.id}>{p.title}</a></td><td>{(s.stores.find((x) => x.id === p.storeId) || {}).name}</td><td>{t(p.type === 'auction' ? 'kindAuction' : 'kindFixed')}</td>
              <td className="nowrap">{money(p.type === 'auction' ? (p.bids.length ? p.currentBid : p.startPrice) : p.price)}{p.type === 'auction' && <div className="muted xs">{p.bids.length} {t('bids')}{p.leaderId ? ' · ' + nm(p.leaderId) : ''}</div>}</td>
              <td className="nowrap">{p.status === 'active' ? (p.type === 'auction' ? '⏱ ' + fmtLeft(p.endsAt - now, t) : t('os_active')) : t('st_' + p.status)}</td>
              <td className="nowrap">{p.status === 'active' && <>{p.type === 'auction' && <button className="btn ghost small" onClick={() => { S.closeDueAuctions(p.id); flash(t('closedNow')); }}>{t('closeNow')}</button>} <button className="btn danger small" onClick={() => { if (confirm(t('removeConfirm'))) result(S.removeProduct(p.id), t('removed')); }}>{t('remove')}</button></>}</td></tr>
          ))}</tbody></table></div></div>
      )}
      {tab === 'orders' && <div className="card"><OrdersTable orders={s.orders} s={s} t={t} showBuyer showSeller actions={(o) => ['paid', 'shipped'].includes(o.status) && <><button className="btn small" onClick={() => result(S.adminResolve(o.id, 'release'), t('releasedOk'))}>{t('releaseSeller')}</button> <button className="btn ghost small" onClick={() => result(S.adminResolve(o.id, 'refund'), t('refundedOk'))}>{t('refundBuyer')}</button></>} /></div>}
      {tab === 'txs' && <div className="card"><TxTable txs={s.txs} users={s.users} t={t} /></div>}
      {tab === 'settings' && (
        <form className="card form" onSubmit={(e) => { e.preventDefault(); result(S.setSettings(cfg), t('saved')); }}>
          <div className="two">
            {[['commissionPct', 'salesCommission', '%'], ['auctionCommissionPct', 'auctionCommission', '%'], ['withdrawFeePct', 'withdrawFee', '%'], ['featuredPrice', 'featuredPriceL', 'USDT'], ['planPro', 'planProL', 'USDT'], ['planPremium', 'planPremiumL', 'USDT']].map(([k, l, u]) => (
              <label key={k}>{t(l)} ({u})<input type="number" step="0.1" value={cfg[k]} onChange={(e) => setCfg({ ...cfg, [k]: e.target.value })} /></label>
            ))}
          </div>
          <p className="muted small">{t('settingsNote')}</p>
          <button className="btn">{t('save')}</button>
        </form>
      )}
    </>
  );
}

function PlanPage({ store, s, me, t, result }) {
  const cur = store.plan && (!store.planUntil || store.planUntil > Date.now()) ? store.plan : 'free';
  const plans = [
    ['free', 0, ['planF1', 'planF2']],
    ['pro', s.settings.planPro, ['planP1', 'planP2', 'planP3']],
    ['premium', s.settings.planPremium, ['planX1', 'planX2', 'planX3', 'planX4']],
  ];
  return (
    <>
      <p className="muted">{t('plansSub')}</p>
      <div className="plans">
        {plans.map(([k, price, feats]) => (
          <div key={k} className={'plan ' + (k === 'premium' ? 'best' : '') + (cur === k ? ' cur' : '')}>
            <div className="pname">{k.toUpperCase()}</div>
            <div className="pprice">{price ? price + ' USDT' : t('free')}<small>{price ? ' / ' + t('month') : ''}</small></div>
            <ul>{feats.map((f) => <li key={f}>✔ {t(f)}</li>)}</ul>
            {cur === k ? <div className="pill leading">{t('currentPlan')}{store.planUntil && k !== 'free' ? ' · ' + new Date(store.planUntil).toLocaleDateString() : ''}</div>
              : k !== 'free' && <button className="btn full" onClick={() => result(S.subscribePlan(me.id, k), t('planOk'))}>{t('subscribe')}</button>}
          </div>
        ))}
      </div>
      <div className="muted xs mt">{t('planPayNote')}</div>
    </>
  );
}
