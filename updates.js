// Auto-update: picks up products that MarvelCDB added after cards.js was built.
// 1. Right away, adds any new products saved from an earlier check (works offline too).
// 2. Then, at most every 12 hours, asks MarvelCDB for its product list, downloads the cards of
//    any product that isn't here yet, saves them in this browser and offers to show them.
// If MarvelCDB can't be reached, the app keeps using the built-in list.
{
const API = 'https://marvelcdb.com/api/public';
const KEY = 'mc-binder.extra';
const EVERY = 12 * 60 * 60 * 1000;
const D = window.MC_DATA || (window.MC_DATA = {packs: [], cards: []});
const builtIn = new Set(D.packs.map(p => p.code));

let X;
try { X = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { X = {}; }
X = {checked: 0, packs: [], cards: [], ...X};

// Add saved products before app.js reads the data. Products now in cards.js are skipped.
const merge = () => {
  const ids = new Set(D.cards.map(c => c.id));
  for (const p of X.packs) if (!builtIn.has(p.code) && !D.packs.some(q => q.code === p.code)) D.packs.push(p);
  for (const c of X.cards) if (!builtIn.has(c.p) && !ids.has(c.id)) { D.cards.push(c); ids.add(c.id); }
};
merge();

// Same trimming as the build script, with checks, since this data arrives at run time.
const code = v => typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : null;
const word = v => typeof v === 'string' && /^[a-z_]{1,40}$/.test(v) ? v : null;
const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
const text = v => typeof v === 'string' && v.trim() ? v.slice(0, 200) : null;
const img = x => {
  const s = x && x.imagesrc;
  if (typeof s !== 'string' || !/^\/[\w/.-]+\.(png|jpe?g|webp)$/i.test(s)) return null;
  return s === `/bundles/cards/${x.code}.png` ? 1 : s;
};
function trim(raw) {
  const list = raw.filter(c => c && code(c.code));
  const by = Object.fromEntries(list.map(c => [c.code, c]));
  // A product's card list carries a card's other side inside it (linked_card) rather than as its own entry.
  for (const c of list) { const l = c.linked_card; if (l && code(l.code) && !by[l.code]) by[l.code] = l; }
  const backs = new Set(list.filter(c => code(c.linked_to_code) && c.code.endsWith('a')).map(c => c.linked_to_code));
  const out = [];
  for (const c of list) {
    if (c.hidden || backs.has(c.code)) continue;
    const t = word(c.type_code), p = code(c.pack_code), n = text(c.name);
    if (!t || !p || !n) continue;
    const back = by[c.linked_to_code] || null;
    const q = num(c.quantity);
    const r = {id: c.code, n, t, f: word(c.faction_code), p, q: q && q > 0 ? Math.min(9, Math.round(q)) : 1};
    const set = (k, v) => { if (v !== null && v !== undefined) r[k] = v; };
    set('sub', text(c.subname));
    if (back && text(back.name) && back.name !== n) { r.b = text(back.name); set('bt', word(back.type_code)); }
    set('c', num(c.cost));
    set('s', text(c.card_set_name));
    set('sc', code(c.card_set_code));
    set('st', word(c.card_set_type_name_code));
    if (c.is_unique) r.u = 1;
    set('d', code(c.duplicate_of_code));
    set('dl', num(c.deck_limit));
    set('tr', text(c.traits));
    set('hs', num(c.hand_size) || null);
    if (back) set('bhs', num(back.hand_size) || null);
    set('im', img(c));
    if (back && img(back)) { r.bc = back.code; r.bim = img(back); }
    const res = {};
    for (const k of ['energy', 'physical', 'mental', 'wild']) { const v = num(c['resource_' + k]); if (v) res[k] = v; }
    if (Object.keys(res).length) r.r = res;
    set('hp', num(c.health)); set('atk', num(c.attack)); set('thw', num(c.thwart)); set('def', num(c.defense));
    out.push(r);
  }
  return out;
}
const kindOf = (p, cards) => {
  const types = new Set(cards.map(c => c.t));
  const heroes = types.has('hero'), vill = types.has('villain') || types.has('main_scheme');
  return p.code === 'core' ? 'Core Set' : heroes && vill ? 'Expansion' : heroes ? 'Hero pack' : 'Scenario pack';
};

const getJSON = async url => {
  const r = await fetch(url, {cache: 'no-store', credentials: 'omit'});
  if (!r.ok) throw new Error(r.status);
  return r.json();
};

// Returns the names of newly found products, or null if MarvelCDB couldn't be reached.
async function check() {
  let list;
  try { list = await getJSON(`${API}/packs/`); } catch { return null; }
  if (!Array.isArray(list)) return null;
  // Includes products found earlier in this visit that aren't shown until the page reloads.
  const have = new Set([...D.packs, ...X.packs].map(p => p.code));
  const fresh = list.filter(p => code(p && p.code) && text(p.name) && !have.has(p.code))
    .sort((a, b) => (num(a.position) || 0) - (num(b.position) || 0));
  const found = [];
  for (const p of fresh.slice(0, 20)) {
    let cards;
    try { cards = trim(await getJSON(`${API}/cards/${encodeURIComponent(p.code)}.json`)).filter(c => c.p === p.code); } catch { continue; }
    if (!cards.length) continue; // Announced, but no card list yet: try again next time.
    const date = typeof p.available === 'string' && /^\d{4}-\d\d-\d\d/.test(p.available) ? p.available.slice(0, 10) : '';
    X.packs.push({code: p.code, name: text(p.name), kind: kindOf(p, cards), date});
    X.cards.push(...cards);
    found.push(text(p.name));
  }
  X.checked = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(X)); } catch {}
  return found;
}

function notice(msg, withReload) {
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg + ' ';
  if (withReload) {
    const b = document.createElement('button');
    b.textContent = 'Show them now'; b.style.cssText = 'min-height:32px;color:inherit;margin-left:8px';
    b.onclick = () => location.reload();
    t.append(b);
  }
  document.body.append(t);
  setTimeout(() => t.remove(), withReload ? 15000 : 4000);
}
const tell = found => {
  if (found === null) return false;
  if (found.length) notice(`New from MarvelCDB: ${found.join(', ')}.`, true);
  return true;
};

addEventListener('DOMContentLoaded', () => {
  const btn = document.getElementById('upd');
  if (btn) btn.onclick = async () => {
    btn.disabled = true; const label = btn.textContent; btn.textContent = 'Checking…';
    const found = await check();
    btn.disabled = false; btn.textContent = label;
    if (found === null) notice("Couldn't reach MarvelCDB. Try again later.");
    else if (!found.length) notice('You have every product MarvelCDB lists.');
    else tell(found);
  };
  if (Date.now() - X.checked > EVERY) check().then(tell);
});
}
