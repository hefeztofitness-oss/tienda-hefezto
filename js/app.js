import { CONFIG } from './config.js';

/* ---------- Utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const slugify = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const num = (v) => (v == null || v === '' || Number.isNaN(+v) ? null : Math.max(0, +v));
const money = (n) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const DEPTS = ['Máquinas pin loaded', 'Máquinas plate loaded', 'Barras y discos', 'Mancuernas y pesas', 'Bancos y home gym', 'Cardio', 'Accesorios'];
const DEPT_IMG = { 'Máquinas pin loaded': 181, 'Máquinas plate loaded': 199, 'Barras y discos': 21, 'Mancuernas y pesas': 29, 'Bancos y home gym': 104, 'Cardio': 292, 'Accesorios': 51 };
const SORTS = [['', 'Destacados'], ['pa', 'Precio: menor a mayor'], ['pd', 'Precio: mayor a menor'], ['az', 'Nombre: A a Z']];
const RANGES = [[null, 1000, 'Hasta $1,000'], [1000, 5000, '$1,000 a $5,000'], [5000, 20000, '$5,000 a $20,000'], [20000, 50000, '$20,000 a $50,000'], [50000, null, 'Más de $50,000']];
const EMPTY = { d: '', l: [], q: '', min: null, max: null, s: '', a: false };
const ICON = {
  search: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
  filter: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
};

const app = $('#app');
const sheet = $('#sheet');
const state = { view: null, hash: null, lastHome: '#/', pdp: null, steps: 0 };
const scrollMem = new Map();
let products = [];
const bySlug = new Map();
const byId = new Map();

/* ---------- Datos ---------- */
async function loadProducts() {
  let rows = null;
  if (CONFIG.supabaseUrl && CONFIG.supabaseKey) {
    try {
      const url = `${CONFIG.supabaseUrl.replace(/\/$/, '')}/rest/v1/products?select=id,slug,name,department,line,price,variants,images,sort,in_stock&active=eq.true&order=sort.asc`;
      const r = await fetch(url, { headers: { apikey: CONFIG.supabaseKey }, signal: AbortSignal.timeout(8000) });
      if (r.ok) rows = await r.json();
    } catch { /* se usa el respaldo local */ }
  }
  if (!Array.isArray(rows) || !rows.length) rows = await (await fetch('data/products.json')).json();
  products = rows.map((p) => {
    const variants = (Array.isArray(p.variants) ? p.variants : []).filter((v) => v && v.label != null && !Number.isNaN(+v.price)).map((v) => ({ label: String(v.label), price: +v.price, out: !!v.out }));
    const avail = variants.filter((v) => !v.out);
    const prices = variants.length ? (avail.length ? avail : variants).map((v) => v.price) : [+p.price || 0];
    return {
      id: p.id, slug: String(p.slug), name: String(p.name), department: String(p.department), line: String(p.line),
      price: +p.price || 0, stock: p.in_stock !== false && (!variants.length || avail.length > 0), variants, images: Array.isArray(p.images) ? p.images.map(String) : [],
      min: Math.min(...prices), max: Math.max(...prices), ds: slugify(p.department), ls: slugify(p.line),
      hay: norm([p.name, p.line, p.department, ...variants.map((v) => v.label)].join(' ')),
    };
  });
  bySlug.clear(); byId.clear();
  for (const p of products) { bySlug.set(p.slug, p); byId.set(p.id, p); }
}

/** Líneas de una categoría; `all` = false cuenta solo los productos disponibles. */
function linesOf(ds, all = true) {
  const m = new Map();
  for (const p of products) {
    if (ds && p.ds !== ds) continue;
    if (!m.has(p.ls)) m.set(p.ls, { slug: p.ls, name: p.line, n: 0 });
    if (all || p.stock) m.get(p.ls).n++;
  }
  return [...m.values()];
}
const depts = () => DEPTS.filter((d) => products.some((p) => p.department === d))
  .concat([...new Set(products.map((p) => p.department))].filter((d) => !DEPTS.includes(d)));

function applyFilters(f) {
  let r = products;
  if (!f.a) r = r.filter((p) => p.stock);
  if (f.d) r = r.filter((p) => p.ds === f.d);
  if (f.l.length) r = r.filter((p) => f.l.includes(p.ls));
  if (f.q.trim()) { const ts = norm(f.q).split(/\s+/).filter(Boolean); r = r.filter((p) => ts.every((t) => p.hay.includes(t))); }
  if (f.min != null) r = r.filter((p) => p.max >= f.min);
  if (f.max != null) r = r.filter((p) => p.min <= f.max);
  if (f.s === 'pa') r = [...r].sort((a, b) => a.min - b.min);
  else if (f.s === 'pd') r = [...r].sort((a, b) => b.max - a.max);
  else if (f.s === 'az') r = [...r].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return r;
}
const hasFilters = (f) => !!(f.d || f.l.length || f.q.trim() || f.min != null || f.max != null);

/* ---------- Rutas ---------- */
function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs = ''] = h.split('?');
  const seg = path.split('/').filter(Boolean);
  if (seg[0] === 'p' && seg[1]) return { view: 'product', slug: decodeURIComponent(seg[1]) };
  if (seg[0] === 'carrito') return { view: 'cart' };
  const q = new URLSearchParams(qs);
  return { view: 'home', f: { d: q.get('d') || '', l: (q.get('l') || '').split(',').filter(Boolean), q: q.get('q') || '', min: num(q.get('min')), max: num(q.get('max')), s: q.get('s') || '', a: q.get('a') === '1' } };
}
function homeHash(f) {
  const q = new URLSearchParams();
  if (f.d) q.set('d', f.d);
  if (f.l.length) q.set('l', f.l.join(','));
  if (f.q.trim()) q.set('q', f.q.trim());
  if (f.min != null) q.set('min', f.min);
  if (f.max != null) q.set('max', f.max);
  if (f.s) q.set('s', f.s);
  if (f.a) q.set('a', '1');
  const s = q.toString();
  return '#/' + (s ? '?' + s : '');
}
/** Cambia filtros sin sumar pasos al historial (búsqueda y hoja de filtros). */
function setFilters(f) {
  const h = homeHash(f);
  history.replaceState(null, '', h);
  state.hash = h; state.lastHome = h;
  paintHome(f);
}

function route() {
  if (state.hash != null) scrollMem.set(state.hash, window.scrollY);
  const prev = state.view;
  const r = parse();
  const hash = location.hash || '#/';
  if (sheet.open) sheet.close();
  $('#toast').classList.remove('show');
  document.body.classList.remove('has-buybar');
  state.view = null;
  if (r.view === 'product') renderProduct(r.slug);
  else if (r.view === 'cart') renderCart();
  else { state.lastHome = hash; paintHome(r.f, true); }
  state.view = r.view; state.hash = hash; state.steps++;
  const back = r.view === 'home' && prev && prev !== 'home' && scrollMem.has(hash);
  window.scrollTo(0, back ? scrollMem.get(hash) : 0);
}

/* ---------- Inicio ---------- */
const card = (p) => `
  <a class="card${p.stock ? '' : ' out'}" href="#/p/${encodeURIComponent(p.slug)}">
    <div class="tile"><img src="${esc(p.images[0] || '')}" alt="" loading="lazy" decoding="async">${p.stock ? '' : '<span class="tag-out">Agotado</span>'}</div>
    <div class="card-t">
      <span class="card-l">${esc(p.line)}</span>
      <h3>${esc(p.name)}</h3>
      <p class="price">${p.min !== p.max ? '<span class="from">Desde</span> ' : ''}${money(p.min)}</p>
    </div>
  </a>`;

function rangeLabel(f) {
  const r = RANGES.find((x) => x[0] === f.min && x[1] === f.max);
  if (r) return r[2];
  if (f.min != null && f.max != null) return `${money(f.min)} a ${money(f.max)}`;
  return f.min != null ? `Desde ${money(f.min)}` : `Hasta ${money(f.max)}`;
}

function homeBody(f) {
  const res = applyFilters(f);
  const hid = f.a ? 0 : applyFilters({ ...f, a: true }).length - res.length;
  const plain = !hasFilters(f);
  const chip = (label, href, on, cls = '') => `<a class="chip ${cls}${on ? ' on' : ''}" href="${esc(href)}"${on ? ' aria-current="true"' : ''}>${esc(label)}</a>`;
  let h = `<nav class="chipbar" aria-label="Categorías">${chip('Todo', homeHash({ ...f, d: '', l: [] }), !f.d)}${depts().map((d) => chip(d, homeHash({ ...f, d: slugify(d), l: [] }), f.d === slugify(d))).join('')}</nav>`;

  if (f.d) {
    const ls = linesOf(f.d, f.a).filter((l) => l.n || f.l.includes(l.slug));
    if (ls.length > 1) {
      h += `<nav class="chipbar sub" aria-label="Líneas">${chip('Todas', homeHash({ ...f, l: [] }), !f.l.length, 'sm')}${ls.map((l) => {
        const on = f.l.includes(l.slug);
        return chip(l.name, homeHash({ ...f, l: on ? f.l.filter((x) => x !== l.slug) : [...f.l, l.slug] }), on, 'sm');
      }).join('')}</nav>`;
    }
  }

  if (plain) {
    h += `<section class="cats"><h2 class="h2">Categorías</h2><div class="cat-grid">${depts().map((d) => {
      const list = products.filter((p) => p.department === d && (f.a || p.stock));
      const pic = (byId.get(DEPT_IMG[d]) || list[0])?.images[0] || '';
      return `<a class="cat" href="${esc(homeHash({ ...EMPTY, d: slugify(d) }))}"><div class="cat-img"><img src="${esc(pic)}" alt="" loading="lazy"></div><div class="cat-t"><strong>${esc(d)}</strong><span>${plural(list.length, 'producto', 'productos')}</span></div></a>`;
    }).join('')}</div></section>`;
  }

  const nf = f.l.length + (f.min != null || f.max != null ? 1 : 0) + (f.s ? 1 : 0) + (f.a ? 1 : 0);
  const title = plain ? 'Todos los productos' : f.d ? (depts().find((d) => slugify(d) === f.d) || 'Productos') : 'Resultados';
  h += `<div class="toolbar"><div class="tb-t"><h2 class="h2">${esc(title)}</h2><span class="count">${plural(res.length, 'producto', 'productos')}</span></div>
    <button type="button" class="btn-f" data-act="filters" aria-haspopup="dialog">${ICON.filter}Filtros${nf ? `<b>${nf}</b>` : ''}</button></div>`;

  const pills = [];
  if (f.q.trim()) pills.push([`“${f.q.trim()}”`, { ...f, q: '' }]);
  if (!f.d) for (const s of f.l) { const l = linesOf('').find((x) => x.slug === s); if (l) pills.push([l.name, { ...f, l: f.l.filter((x) => x !== s) }]); }
  if (f.min != null || f.max != null) pills.push([rangeLabel(f), { ...f, min: null, max: null }]);
  if (f.a) pills.push(['Con agotados', { ...f, a: false }]);
  if (pills.length) {
    h += `<div class="active">${pills.map(([t, nf2]) => `<a class="chip sm x" href="${esc(homeHash(nf2))}" aria-label="Quitar filtro ${esc(t)}">${esc(t)}</a>`).join('')}
      <a class="clear" href="#/">Limpiar todo</a></div>`;
  }

  h += res.length
    ? `<div class="grid">${res.map(card).join('')}</div>${hid ? `<p class="more-out">${plural(hid, 'producto agotado oculto', 'productos agotados ocultos')} · <a href="${esc(homeHash({ ...f, a: true }))}">Mostrar</a></p>` : ''}`
    : hid
      ? `<div class="empty"><strong>Sin productos disponibles</strong>${hid === 1 ? 'Hay 1 producto agotado que coincide' : `Hay ${hid} productos agotados que coinciden`} con tu búsqueda.<br><a class="btn" href="${esc(homeHash({ ...f, a: true }))}">Mostrar agotados</a></div>`
      : `<div class="empty"><strong>Sin resultados</strong>No encontramos productos con esa búsqueda o esos filtros.<br><a class="btn" href="#/">Ver todo el catálogo</a></div>`;
  return h;
}

function paintHome(f, full) {
  document.title = `${CONFIG.storeName} · Equipo de gimnasio`;
  if (full || !$('#home-body')) {
    app.innerHTML = `
      <h1 class="tag" id="tag">Equipo de gimnasio para casa y negocio.</h1>
      <label class="search">${ICON.search}<span class="sr">Buscar producto</span>
        <input id="q" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Buscar producto" value="${esc(f.q)}"></label>
      <div id="home-body"></div>`;
  }
  $('#tag').classList.toggle('sr', hasFilters(f));
  const q = $('#q');
  if (document.activeElement !== q) q.value = f.q;
  $('#home-body').innerHTML = homeBody(f);
  if (sheet.open) paintSheet(f);
}

/* ---------- Hoja de filtros ---------- */
function paintSheet(f) {
  const pill = (label, attrs, on) => `<button type="button" class="chip sm${on ? ' on' : ''}" aria-pressed="${on}" ${attrs}>${esc(label)}</button>`;
  const body = $('.sheet-body', sheet);
  const keep = body ? body.scrollTop : 0;
  const focusPrice = sheet.contains(document.activeElement) && document.activeElement.matches('[data-price]');
  const n = applyFilters(f).length;
  const sec = `
    <section><h3>Ordenar por</h3><div class="pills">${SORTS.map(([k, t]) => pill(t, `data-act="f-sort" data-v="${k}"`, f.s === k)).join('')}</div></section>
    <section><h3>Categoría</h3><div class="pills">${pill('Todas', 'data-act="f-dept" data-v=""', !f.d)}${depts().map((d) => pill(d, `data-act="f-dept" data-v="${slugify(d)}"`, f.d === slugify(d))).join('')}</div></section>
    <section><h3>Línea</h3><div class="pills">${linesOf(f.d, f.a).filter((l) => l.n || f.l.includes(l.slug)).map((l) => pill(l.name, `data-act="f-line" data-v="${esc(l.slug)}"`, f.l.includes(l.slug))).join('')}</div></section>
    <section><h3>Disponibilidad</h3><div class="pills">${pill('Mostrar agotados', 'data-act="f-out"', f.a)}</div></section>`;
  const ranges = RANGES.map((r, i) => pill(r[2], `data-act="f-range" data-v="${i}"`, f.min === r[0] && f.max === r[1])).join('');

  if (!body || !focusPrice) {
    sheet.innerHTML = `
      <div class="sheet-head"><h2 id="sheet-t">Filtros</h2><button type="button" class="sheet-x" data-act="sheet-close" aria-label="Cerrar filtros">×</button></div>
      <div class="sheet-body"><div id="sheet-sec">${sec}</div>
        <section><h3>Precio</h3><div class="pills" id="sheet-ranges">${ranges}</div>
          <div class="price-in"><label>Mínimo<input data-price="min" type="number" inputmode="numeric" min="0" step="100" placeholder="$0" value="${f.min ?? ''}"></label>
          <label>Máximo<input data-price="max" type="number" inputmode="numeric" min="0" step="100" placeholder="Sin límite" value="${f.max ?? ''}"></label></div></section>
      </div>
      <div class="sheet-foot"><button type="button" class="btn ghost" data-act="f-clear">Limpiar</button><button type="button" class="btn" data-act="sheet-close" id="sheet-done"></button></div>`;
    $('.sheet-body', sheet).scrollTop = keep;
  } else {
    $('#sheet-sec', sheet).innerHTML = sec;
    $('#sheet-ranges', sheet).innerHTML = ranges;
  }
  $('#sheet-done', sheet).textContent = n ? `Ver ${plural(n, 'producto', 'productos')}` : 'Sin resultados';
}

/* ---------- Producto ---------- */
function optLabel(p) {
  const ls = p.variants.map((v) => v.label);
  if (ls.every((l) => /\b(kg|lb)\b/i.test(l))) return 'Peso';
  if (ls.every((l) => /\b(cm|m|mm)\b/i.test(l))) return 'Medida';
  return 'Opción';
}
const waLink = (text) => `https://wa.me/${String(CONFIG.whatsapp).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

function renderProduct(slug) {
  const p = bySlug.get(slug);
  if (!p) {
    document.title = `No encontrado · ${CONFIG.storeName}`;
    app.innerHTML = `<div class="empty"><strong>Este producto ya no está disponible</strong>Puede que el enlace haya cambiado.<br><a class="btn" href="#/">Ver el catálogo</a></div>`;
    return;
  }
  if (!state.pdp || state.pdp.slug !== slug) state.pdp = { slug, v: null, q: 1 };
  document.title = `${p.name} · ${CONFIG.storeName}`;
  const imgs = p.images.length ? p.images : [''];
  let rel = products.filter((x) => x.stock && x.ls === p.ls && x.id !== p.id);
  if (rel.length < 4) rel = rel.concat(products.filter((x) => x.stock && x.ds === p.ds && x.ls !== p.ls)).slice(0, 10);
  rel = rel.slice(0, 10);

  app.innerHTML = `
    <article class="pdp">
      <a class="back" href="${esc(state.lastHome)}" data-act="back">${ICON.back}Volver</a>
      <div class="pdp-main">
        <div class="gallery">
          <div class="track" id="track" tabindex="0" aria-label="Fotos de ${esc(p.name)}">${imgs.map((s, i) => `<div class="slide"><img src="${esc(s)}" alt="${esc(p.name)}${imgs.length > 1 ? `, foto ${i + 1} de ${imgs.length}` : ''}"${i ? ' loading="lazy"' : ''}></div>`).join('')}</div>
          ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((s, i) => `<button type="button" data-act="thumb" data-i="${i}" aria-label="Ver foto ${i + 1}"${i ? '' : ' aria-current="true"'}><img src="${esc(s)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
        </div>
        <div class="info">
          <p class="crumbs"><a href="${esc(homeHash({ ...EMPTY, d: p.ds }))}">${esc(p.department)}</a> · <a href="${esc(homeHash({ ...EMPTY, d: p.ds, l: [p.ls] }))}">${esc(p.line)}</a></p>
          <h1>${esc(p.name)}</h1>
          <div id="pdp-dyn"></div>
          <p class="note">${p.stock ? 'Precio en pesos mexicanos. Confirmamos disponibilidad, tiempo de entrega y costo de envío por WhatsApp antes de cerrar tu pedido.' : 'Este producto está agotado por ahora. Escríbenos por WhatsApp y te avisamos cuando vuelva a estar disponible.'}</p>
          <a class="link ask" target="_blank" rel="noopener" href="${esc(waLink(`Hola, me interesa este producto de ${CONFIG.storeName}: ${p.name} (${p.line}).`))}">Preguntar por este producto</a>
        </div>
      </div>
      ${rel.length ? `<section class="rel"><h2 class="h2">También te puede interesar</h2><div class="rel-row">${rel.map(card).join('')}</div></section>` : ''}
    </article>`;
  document.body.classList.add('has-buybar');
  paintPdp();

  const track = $('#track');
  track.addEventListener('scroll', () => {
    const i = Math.round(track.scrollLeft / track.clientWidth);
    app.querySelectorAll('.thumbs button').forEach((b, k) => (k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
  }, { passive: true });
}

function paintPdp() {
  const s = state.pdp; const p = bySlug.get(s.slug);
  const v = s.v != null ? p.variants.find((x) => x.label === s.v) : null;
  const off = !p.stock;
  const need = p.variants.length && !v;
  const unit = v ? v.price : p.price;
  const priceTxt = need ? (p.min !== p.max ? `${money(p.min)} – ${money(p.max)}` : money(p.min)) : money(unit);
  $('#pdp-dyn').innerHTML = `
    <p class="pdp-price">${priceTxt}${off ? '<span class="tag-out inline">Agotado</span>' : ''}</p>
    ${p.variants.length ? `<div class="opt"><div class="opt-h">${optLabel(p)} <span>${v ? esc(v.label) : 'Elige una opción'}</span></div>
      <div class="opts" id="opts" role="group" aria-label="${optLabel(p)}">${p.variants.map((x) => `<button type="button" class="chip${v === x ? ' on' : ''}" aria-pressed="${v === x}" data-act="variant" data-v="${esc(x.label)}"${off || x.out ? ' disabled title="Agotado"' : ''}>${esc(x.label)}</button>`).join('')}</div></div>` : ''}
    <div class="buybar">${off ? '<button type="button" class="btn" disabled>Agotado</button></div>' : `
      <div class="stepper"><button type="button" data-act="pq" data-d="-1" aria-label="Quitar uno">−</button><output aria-label="Cantidad">${s.q}</output><button type="button" data-act="pq" data-d="1" aria-label="Agregar uno">+</button></div>
      <button type="button" class="btn" data-act="add">${need ? 'Elige una opción' : `Agregar · ${money(unit * s.q)}`}</button>
    </div>`}`;
}

/* ---------- Carrito ---------- */
const CART_KEY = 'hefezto.carrito.v1';
let cart = [];
try { const c = JSON.parse(localStorage.getItem(CART_KEY) || '[]'); if (Array.isArray(c)) cart = c.filter((x) => x && x.id != null && x.q > 0); } catch { /* sin almacenamiento */ }
const saveCart = () => { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { /* sin almacenamiento */ } paintBadge(); };

function cartLines() {
  return cart.map((c) => {
    const p = byId.get(c.id); if (!p || !p.stock) return null;
    const v = c.v != null ? p.variants.find((x) => x.label === c.v) : null;
    if (c.v != null && (!v || v.out)) return null;
    const price = v ? v.price : p.price;
    return { c, p, v, price, sum: price * c.q };
  }).filter(Boolean);
}
function paintBadge(bump) {
  const n = cart.reduce((a, c) => a + c.q, 0);
  const b = $('#cart-n');
  b.hidden = !n; b.textContent = n > 99 ? '99+' : n;
  $('.cart-btn').setAttribute('aria-label', n ? `Ver carrito, ${plural(n, 'artículo', 'artículos')}` : 'Ver carrito');
  if (bump) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
}

function cartItems() {
  const ls = cartLines();
  return `<ul>${ls.map(({ c, p, v, sum }, i) => `
    <li class="ci">
      <a class="ci-img" href="#/p/${encodeURIComponent(p.slug)}" tabindex="-1" aria-hidden="true"><img src="${esc(p.images[0] || '')}" alt=""></a>
      <div><a class="ci-n" href="#/p/${encodeURIComponent(p.slug)}">${esc(p.name)}</a><span class="ci-v">${esc([v?.label, p.line].filter(Boolean).join(' · '))}</span></div>
      <button type="button" class="ci-x" data-act="rm" data-i="${i}" aria-label="Quitar ${esc(p.name)}">×</button>
      <div class="ci-r"><div class="stepper sm"><button type="button" data-act="cq" data-i="${i}" data-d="-1" aria-label="Quitar uno">−</button><output>${c.q}</output><button type="button" data-act="cq" data-i="${i}" data-d="1" aria-label="Agregar uno">+</button></div><strong>${money(sum)}</strong></div>
    </li>`).join('')}</ul>`;
}
const cartTotal = () => cartLines().reduce((a, l) => a + l.sum, 0);

function renderCart() {
  document.title = `Carrito · ${CONFIG.storeName}`;
  cart = cartLines().map((l) => l.c);
  if (!cart.length) {
    app.innerHTML = `<h1 class="page-h">Tu carrito</h1><div class="empty"><strong>Tu carrito está vacío</strong>Agrega productos del catálogo para armar tu pedido.<br><a class="btn" href="#/">Ver productos</a></div>`;
    return;
  }
  app.innerHTML = `
    <h1 class="page-h">Tu carrito</h1>
    <div class="cart-cols">
      <div id="cart-items">${cartItems()}</div>
      <div class="cart-side">
        <div class="sum"><div class="sum-row"><span>Total</span><span id="cart-total">${money(cartTotal())}</span></div>
          <p class="muted">Sin envío. Te confirmamos disponibilidad y costo de envío por WhatsApp.</p></div>
        <form class="order" id="order">
          <label>Tu nombre<input name="n" autocomplete="name" maxlength="80" required></label>
          <label>Teléfono (opcional)<input name="t" type="tel" inputmode="tel" autocomplete="tel" maxlength="20"></label>
          <label>Comentario (opcional)<textarea name="c" rows="2" maxlength="500" placeholder="Ciudad, dudas o detalles del pedido"></textarea></label>
          <button class="btn wa" type="submit">Pedir por WhatsApp</button>
        </form>
        <div class="cart-foot"><button type="button" class="link" data-act="empty">Vaciar carrito</button></div>
      </div>
    </div>`;
}
function repaintCart() {
  if (!cart.length) return renderCart();
  $('#cart-items').innerHTML = cartItems();
  $('#cart-total').textContent = money(cartTotal());
}

function sendOrder(form) {
  const ls = cartLines(); if (!ls.length) return;
  const d = new FormData(form);
  const name = String(d.get('n') || '').trim(); const phone = String(d.get('t') || '').trim(); const note = String(d.get('c') || '').trim();
  const total = cartTotal();
  const msg = [`Hola, quiero hacer este pedido en ${CONFIG.storeName}:`, '',
    ...ls.map(({ c, p, v, sum }) => `• ${c.q} × ${p.name}${v ? ` – ${v.label}` : ''} (${p.line}) — ${money(sum)}`),
    '', `Total: ${money(total)} MXN`, `Nombre: ${name}`,
    ...(phone ? [`Teléfono: ${phone}`] : []), ...(note ? [`Comentario: ${note}`] : [])].join('\n');

  if (CONFIG.supabaseUrl && CONFIG.supabaseKey) {
    fetch(`${CONFIG.supabaseUrl.replace(/\/$/, '')}/rest/v1/orders`, {
      method: 'POST', keepalive: true,
      headers: { apikey: CONFIG.supabaseKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ customer_name: name, phone: phone || null, note: note || null, total, items: ls.map(({ c, p, v, price }) => ({ id: p.id, name: p.name, line: p.line, variant: v?.label ?? null, qty: c.q, price })) }),
    }).catch(() => { /* el pedido igual llega por WhatsApp */ });
  }
  const url = waLink(msg);
  const w = window.open(url, '_blank', 'noopener');
  if (!w) location.href = url;
  toast('Abrimos WhatsApp con tu pedido');
}

/* ---------- Avisos ---------- */
let toastT;
function toast(text, link) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>${link ? `<a href="${esc(link[1])}">${esc(link[0])}</a>` : ''}`;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 2800);
}

/* ---------- Eventos ---------- */
document.addEventListener('click', (e) => {
  if (e.target === sheet) { sheet.close(); return; }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const f = state.view === 'home' ? parse().f : null;

  if (act === 'filters') { paintSheet(f); sheet.showModal(); }
  else if (act === 'sheet-close') sheet.close();
  else if (act === 'f-sort') setFilters({ ...f, s: el.dataset.v });
  else if (act === 'f-dept') { const d = el.dataset.v; const ok = new Set(linesOf(d).map((l) => l.slug)); setFilters({ ...f, d, l: f.l.filter((x) => ok.has(x)) }); }
  else if (act === 'f-line') { const v = el.dataset.v; setFilters({ ...f, l: f.l.includes(v) ? f.l.filter((x) => x !== v) : [...f.l, v] }); }
  else if (act === 'f-range') {
    const r = RANGES[+el.dataset.v]; const on = f.min === r[0] && f.max === r[1];
    const nf = { ...f, min: on ? null : r[0], max: on ? null : r[1] };
    sheet.querySelectorAll('[data-price]').forEach((i) => { i.value = nf[i.dataset.price] ?? ''; });
    setFilters(nf);
  }
  else if (act === 'f-out') setFilters({ ...f, a: !f.a });
  else if (act === 'f-clear') { sheet.querySelectorAll('[data-price]').forEach((i) => { i.value = ''; }); setFilters({ ...EMPTY, q: f.q }); }
  else if (act === 'back') { if (state.steps > 1) { e.preventDefault(); history.back(); } }
  else if (act === 'thumb') { const t = $('#track'); t.scrollTo({ left: t.clientWidth * +el.dataset.i, behavior: 'smooth' }); }
  else if (act === 'variant') { state.pdp.v = state.pdp.v === el.dataset.v ? null : el.dataset.v; paintPdp(); }
  else if (act === 'pq') { state.pdp.q = Math.min(99, Math.max(1, state.pdp.q + +el.dataset.d)); paintPdp(); }
  else if (act === 'add') {
    const s = state.pdp; const p = bySlug.get(s.slug);
    if (!p.stock) return;
    if (p.variants.length && s.v == null) {
      const o = $('#opts'); o.classList.remove('shake'); void o.offsetWidth; o.classList.add('shake');
      o.scrollIntoView({ block: 'center', behavior: 'smooth' }); toast('Elige una opción primero'); return;
    }
    const it = cart.find((c) => c.id === p.id && (c.v ?? null) === s.v);
    if (it) it.q = Math.min(99, it.q + s.q); else cart.push({ id: p.id, v: s.v, q: s.q });
    saveCart(); paintBadge(true); toast('Agregado al carrito', ['Ver carrito', '#/carrito']);
    s.q = 1; paintPdp();
  }
  else if (act === 'cq') { const l = cartLines()[+el.dataset.i]; if (!l) return; l.c.q = Math.min(99, l.c.q + +el.dataset.d); if (l.c.q < 1) cart = cart.filter((c) => c !== l.c); saveCart(); repaintCart(); }
  else if (act === 'rm') { const l = cartLines()[+el.dataset.i]; if (!l) return; cart = cart.filter((c) => c !== l.c); saveCart(); repaintCart(); }
  else if (act === 'empty') { cart = []; saveCart(); renderCart(); }
});

let qT;
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') {
    clearTimeout(qT);
    qT = setTimeout(() => setFilters({ ...parse().f, q: e.target.value }), 140);
  } else if (e.target.matches('[data-price]')) {
    clearTimeout(qT);
    qT = setTimeout(() => { const f = parse().f; setFilters({ ...f, [e.target.dataset.price]: num(e.target.value) }); }, 250);
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'q') e.target.blur(); });
document.addEventListener('submit', (e) => { if (e.target.id === 'order') { e.preventDefault(); sendOrder(e.target); } });
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.classList.add('broken'); }, true);
window.addEventListener('hashchange', route);

/* ---------- Arranque ---------- */
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (CONFIG.whatsapp) { $('#foot-wa').hidden = false; $('#foot-wa-a').href = waLink(`Hola, tengo una pregunta sobre ${CONFIG.storeName}.`); }
loadProducts().then(() => { paintBadge(); route(); }).catch(() => {
  app.innerHTML = '<div class="empty"><strong>No pudimos cargar el catálogo</strong>Revisa tu conexión y vuelve a intentar.<br><a class="btn" href="javascript:location.reload()">Reintentar</a></div>';
});
