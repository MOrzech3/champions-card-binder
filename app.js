{
// ---------- Data ----------
const D = window.MC_DATA || {packs: [], cards: []};
const PACKS = D.packs, CARDS = D.cards;
const packBy = Object.fromEntries(PACKS.map(p => [p.code, p]));
const packIx = Object.fromEntries(PACKS.map((p, i) => [p.code, i]));
CARDS.sort((a, b) => (packIx[a.p] ?? 999) - (packIx[b.p] ?? 999) || a.id.localeCompare(b.id));
const cardBy = Object.fromEntries(CARDS.map(c => [c.id, c]));
const byPack = {};
for (const c of CARDS) (byPack[c.p] ||= []).push(c);

const TYPE = {hero: 'Hero', alter_ego: 'Alter-ego', ally: 'Ally', event: 'Event', upgrade: 'Upgrade', support: 'Support', resource: 'Resource', player_side_scheme: 'Player side scheme', villain: 'Villain', leader: 'Leader', main_scheme: 'Main scheme', minion: 'Minion', treachery: 'Treachery', attachment: 'Attachment', side_scheme: 'Side scheme', environment: 'Environment', obligation: 'Obligation', evidence_means: 'Evidence', evidence_motive: 'Evidence', evidence_opportunity: 'Evidence'};
const ASPECT = {aggression: 'Aggression', justice: 'Justice', leadership: 'Leadership', protection: 'Protection', pool: "'Pool", basic: 'Basic', hero: 'Hero', encounter: 'Encounter', campaign: 'Campaign'};
const DECK_TYPES = ['ally', 'event', 'upgrade', 'support', 'resource', 'player_side_scheme'];

const PLAYER_TABS = [
  ['Heroes', c => c.t === 'hero' || c.t === 'alter_ego'],
  ['Allies', c => c.t === 'ally'],
  ['Events', c => c.t === 'event'],
  ['Upgrades', c => c.t === 'upgrade'],
  ['Supports', c => c.t === 'support'],
  ['Resources', c => c.t === 'resource'],
  ['Other', c => !['hero', 'alter_ego', 'ally', 'event', 'upgrade', 'support', 'resource'].includes(c.t)],
];
const VILLAIN_TABS = [
  ['Villains', c => c.t === 'villain' || c.t === 'leader'],
  ['Main schemes', c => c.t === 'main_scheme'],
  ['Minions', c => c.t === 'minion'],
  ['Treacheries', c => c.t === 'treachery'],
  ['Attachments', c => c.t === 'attachment'],
  ['Side schemes', c => c.t === 'side_scheme'],
  ['Environments', c => c.t === 'environment'],
  ['Obligations', c => c.t === 'obligation'],
  ['Other', c => !['villain', 'leader', 'main_scheme', 'minion', 'treachery', 'attachment', 'side_scheme', 'environment', 'obligation'].includes(c.t)],
];
const isPlayer = c => c.f !== 'encounter' && c.f !== 'campaign';
const PLAYER = CARDS.filter(isPlayer), VILLAIN = CARDS.filter(c => !isPlayer(c));

// Reprints point at their original printing; decks count copies across all printings.
const keyOf = c => (c.d && cardBy[c.d]) ? c.d : c.id;
const printings = {};
for (const c of CARDS) (printings[keyOf(c)] ||= []).push(c);

const HEROES = [];
{
  const seen = new Set();
  for (const c of CARDS) if (c.t === 'hero' && c.b && c.st === 'hero' && !seen.has(c.sc)) { seen.add(c.sc); HEROES.push(c); }
  HEROES.sort((a, b) => a.n.localeCompare(b.n));
}
const kitOf = hero => hero ? CARDS.filter(c => c.sc === hero.sc && c.st === 'hero' && DECK_TYPES.includes(c.t) && !c.d) : [];

// ---------- State ----------
const KEY = 'mc-binder.v1';
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { S = {}; }
S = Object.assign({packs: {}, decks: [], scheme: 'xmen', learn: false, seen: {}, tab: 'collection'}, S);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

// Ownership = copies of each product owned (S.packs: code -> count; older saves used true for 1)
// plus per-card adjustments (S.adj: card id -> extra or missing copies). Adjustments are relative,
// so adding a pack later still raises the count of every card in it.
const packN = code => { const v = S.packs[code]; return v === true ? 1 : Math.max(0, Math.floor(+v || 0)); };
const baseOf = c => packN(c.p) * c.q;
function toAdj(packs, cards) {
  // Older saves stored a fixed count per card in "cards"; turn each into a difference from the packs.
  const adj = {}, pn = code => { const v = packs[code]; return v === true ? 1 : Math.max(0, +v || 0); };
  for (const [id, n] of Object.entries(cards || {})) { const c = cardBy[id]; if (!c) continue; const d = (+n || 0) - pn(c.p) * c.q; if (d) adj[id] = d; }
  return adj;
}
if (!S.adj) { S.adj = toAdj(S.packs, S.cards); delete S.cards; save(); }
const MAXQ = 99;

// Sort order shared by every list: 'date' (release order) or 'az' (alphabetical, ignoring a leading "The").
if (S.sort !== 'az') S.sort = 'date';
const sortName = s => String(s || '').replace(/^the\s+/i, '');
const byName = (a, b) => sortName(a).localeCompare(sortName(b), undefined, {sensitivity: 'base'});
const sortToggle = () => `<div class="seg" role="group" aria-label="Sort order"><span>Sort</span>
  <button data-sort="date" aria-pressed="${S.sort === 'date'}">Release date</button><button data-sort="az" aria-pressed="${S.sort === 'az'}">A–Z</button></div>`;
const bindSort = (el, redraw) => el.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => { S.sort = b.dataset.sort; save(); redraw(); });

const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const $ = id => document.getElementById(id);
const owned = c => Math.max(0, baseOf(c) + (S.adj[c.id] || 0));
const ownedCopies = key => (printings[key] || []).reduce((n, c) => n + owned(c), 0);
// Set one printing's count; stores only the difference from what the packs give.
function setOwned(c, n) {
  n = Math.max(0, Math.min(MAXQ, n));
  const d = n - baseOf(c);
  if (d) S.adj[c.id] = d; else delete S.adj[c.id];
}
// Change a card's total across all its printings by one copy.
function stepCard(key, delta) {
  const list = printings[key] || [];
  if (delta > 0) { if (ownedCopies(key) < MAXQ) setOwned(cardBy[key], owned(cardBy[key]) + 1); return; }
  const c = [...list].reverse().find(x => owned(x) > 0);
  if (c) setOwned(c, owned(c) - 1);
}
const adjOf = key => (printings[key] || []).reduce((n, c) => n + (owned(c) - baseOf(c)), 0);
const resetCard = key => { for (const c of printings[key] || []) delete S.adj[c.id]; };

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg; t.setAttribute('role', 'status');
  document.body.append(t); setTimeout(() => t.remove(), 2600);
}

// ---------- Learn mode ----------
const LESSONS = {
  collection: [
    ['Welcome to your binder', '<p>This app keeps a checklist of every Marvel Champions card. Learn mode shows short guides like this one the first time you open each tab. Turn it off at the top any time.</p>'],
    ['Check off what you bought', '<p>Each tile here is a product: the Core Set, hero packs, big-box expansions and scenario packs.</p><p>Tick a tile and every card in that product is marked as owned, at the number of copies the product contains. For example, ticking <b>Angel</b> marks Angel, his alter-ego and every card from his pack.</p>'],
    ['Watch the bars fill', '<p>The bar under each product shows how many of its cards you own. The figures at the top total your whole collection.</p><p>Own a product twice, like two Core Sets? Use the <b>Copies</b> buttons on its tile. Untick a product to remove its cards again.</p>'],
    ['Fine-tune single cards', '<p>Lost a card or picked some up in a trade? Open <b>My cards</b> and use − and + on that card. Your edits are kept as extra or missing copies, so buying another product still adds its cards on top.</p>'],
  ],
  mine: [
    ['Your cards, one row each', '<p>This tab lists every card you own and how many copies you have, adding up all the products you ticked. A card printed in more than one product, like a basic card that also comes in a hero pack, appears once with its total.</p>'],
    ['Edit any count', '<p>Use − and + to change a count. Edits show as <b>+1 edited</b> or <b>−1 edited</b>, and <b>Undo edit</b> puts the card back to what your products give.</p><p>Edits are extra or missing copies, so when you tick a new product its cards are still added on top.</p>'],
    ['Find cards', '<p>Switch between player and encounter cards, pick a type, or search. Choose <b>All cards</b> to add a card you picked up loose, or <b>Cards I edited</b> to review your changes.</p>'],
  ],
  player: [
    ['Player cards', '<p>These are the cards that go into your deck. The buttons along the top sort them by type: heroes, allies, events, upgrades, supports, resources and the rest.</p>'],
    ['Reading a row', '<p>The circle is the card\'s cost. The coloured tag is its aspect: <b>Aggression</b>, <b>Justice</b>, <b>Leadership</b> and <b>Protection</b> cards can only go in a deck of that aspect, <b>Basic</b> cards go in any deck, and <b>Hero</b> cards belong to one hero.</p><p>×2 or ×3 tells you how many copies the pack contains.</p>'],
    ['Search and filter', '<p>Type part of a name or trait to search. Narrow by aspect or pack, or show only cards you own or are missing. The tick box on each row marks that card as owned.</p>'],
  ],
  villain: [
    ['Villain cards', '<p>These make up the encounter decks you play against. Cards are grouped by encounter set, so all of Rhino\'s cards sit together.</p>'],
    ['Encounter sets', '<p>A scenario uses the villain\'s own set, a standard set, and one or more modular sets you swap in. Pick a set from the list to see only its cards.</p>'],
  ],
  decks: [
    ['Build a deck', '<p>Choose a hero. Their hero cards (the ones from their pack) join the deck automatically and count toward the deck size, so most heroes start with about 15 cards already in.</p>'],
    ['Pick an aspect', '<p>Choose one aspect. You can then add cards from that aspect plus any Basic cards.</p>'],
    ['Deck rules the app checks', '<ul><li>40 to 50 cards, including the hero\'s own cards.</li><li>Up to 3 copies of a card, and 1 of a unique card, unless the card sets another limit.</li><li>With <b>Only cards I own</b> on, no more copies than you have.</li></ul><p>Problems show in red until they are fixed.</p><p>A card that is already in another of your decks is tagged <b>Also in</b> with that deck\'s name. If your decks together need more copies than you own, a yellow note tells you which ones.</p>'],
    ['Test your draws', '<p>Below the deck list, <b>Draw opening hand</b> shuffles and deals a hand at your hero\'s hand size.</p><p>Tap cards to select them, then mulligan to redraw them, play them to the table or discard them. <b>Next turn</b> draws back up to your hand size, switching between hero and alter-ego sizes.</p>'],
    ['What to look for', '<p>Count the resource icons in your opening hands: you pay for cards by discarding others or using resource cards, so hands full of expensive cards stall.</p><p>The cost curve and type bars help you spot a deck that is too top-heavy or short on allies.</p>'],
  ],
};
let lesson = null, li = 0;
function showLesson(steps, start = 0) {
  lesson = steps; li = start; drawLesson(); $('modal').hidden = false; $('mnext').focus();
}
function drawLesson() {
  const [t, b] = lesson[li];
  $('ms').textContent = lesson.length > 1 ? `Step ${li + 1} of ${lesson.length}` : 'Tip';
  $('mt').textContent = t; $('mb').innerHTML = b;
  $('mprev').disabled = li === 0;
  $('mnext').hidden = li === lesson.length - 1;
}
function closeLesson() { $('modal').hidden = true; lesson = null; }
function tip(key, title, body) {
  if (!S.learn || S.seen['tip-' + key]) return;
  S.seen['tip-' + key] = 1; save(); showLesson([[title, body]]);
}
$('mprev').onclick = () => { if (li > 0) { li--; drawLesson(); } };
$('mnext').onclick = () => { if (li < lesson.length - 1) { li++; drawLesson(); } };
$('mclose').onclick = closeLesson;
$('modal').onclick = e => { if (e.target.id === 'modal') closeLesson(); };
addEventListener('keydown', e => { if (e.key === 'Escape' && lesson) closeLesson(); });

$('learn').checked = S.learn;
$('learn').onchange = e => {
  S.learn = e.target.checked;
  if (S.learn) { S.seen = {}; showLesson(LESSONS[S.tab]); S.seen[S.tab] = 1; }
  save(); render();
};

// ---------- Scheme and tabs ----------
function setScheme(s) {
  if (!['xmen', 'spidey', 'venom', 'magneto'].includes(s)) s = 'xmen';
  S.scheme = s; document.documentElement.dataset.scheme = s; save();
  $('scheme').value = s;
}
$('scheme').onchange = e => setScheme(e.target.value);
setScheme(S.scheme);

function setTab(t) {
  S.tab = t; save(); M.keep = null;
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  document.querySelectorAll('.view').forEach(v => v.hidden = v.id !== 'v-' + t);
  if (location.hash.slice(1) !== t) history.replaceState(null, '', '#' + t);
  render();
  if (S.learn && !S.seen[t]) { S.seen[t] = 1; save(); showLesson(LESSONS[t]); }
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => setTab(b.dataset.tab));
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (LESSONS[h] && h !== S.tab) setTab(h); });

function render() {
  renderSummary();
  ({collection: renderCollection, mine: renderMine, player: renderPlayer, villain: renderVillain, decks: renderDecks})[S.tab]();
}

function renderSummary() {
  let own = 0, tot = 0;
  for (const c of CARDS) { tot += c.q; own += Math.min(owned(c), c.q); }
  const pk = PACKS.filter(p => packN(p.code)).length;
  $('sum').textContent = `${own.toLocaleString()} of ${tot.toLocaleString()} cards owned · ${pk} of ${PACKS.length} products`;
}

// ---------- Collection ----------
function packStats(code) {
  let o = 0, t = 0;
  for (const c of byPack[code] || []) { t += c.q; o += Math.min(owned(c), c.q); }
  return [o, t];
}
function renderCollection() {
  const el = $('v-collection');
  const kinds = ['Core Set', 'Expansion', 'Hero pack', 'Scenario pack'];
  const label = {'Core Set': 'Core Set', 'Expansion': 'Big-box expansions', 'Hero pack': 'Hero packs', 'Scenario pack': 'Scenario packs'};
  let pOwn = 0, pTot = 0, vOwn = 0, vTot = 0;
  for (const c of CARDS) { const o = Math.min(owned(c), c.q); if (isPlayer(c)) { pTot += c.q; pOwn += o; } else { vTot += c.q; vOwn += o; } }
  const heroesOwned = HEROES.filter(h => owned(h) > 0).length;
  const villainsOwned = new Set(CARDS.filter(c => c.t === 'villain' && owned(c) > 0).map(c => c.s)).size;
  el.innerHTML = `
    <div class="figs">
      <div class="fig"><b>${heroesOwned}<span class="muted" style="font-size:22px"> / ${HEROES.length}</span></b>heroes</div>
      <div class="fig"><b>${villainsOwned}</b>villains</div>
      <div class="fig"><b>${pOwn.toLocaleString()}</b>player cards of ${pTot.toLocaleString()}</div>
      <div class="fig"><b>${vOwn.toLocaleString()}</b>encounter cards of ${vTot.toLocaleString()}</div>
    </div>
    <div class="bar"><input type="search" id="psearch" placeholder="Find a product" aria-label="Find a product" value="${esc(S.pq || '')}">${sortToggle()}</div>
    ${kinds.map(k => {
      const list = PACKS.filter(p => p.kind === k && (!S.pq || p.name.toLowerCase().includes(S.pq.toLowerCase())));
      if (S.sort === 'az') list.sort((a, b) => byName(a.name, b.name));
      if (!list.length) return '';
      const n = list.filter(p => packN(p.code)).length;
      return `<div class="kind"><h2>${label[k]}</h2><span class="muted">${n} of ${list.length} owned</span></div>
      <div class="packs">${list.map(p => {
        const [o, t] = packStats(p.code), pc = packN(p.code);
        return `<div class="pack${pc ? ' own' : ''}">
          <input type="checkbox" id="pk-${esc(p.code)}" data-pack="${esc(p.code)}" ${pc ? 'checked' : ''}>
          <label class="pn" for="pk-${esc(p.code)}">${esc(p.name)}</label>
          <span class="meter"><i style="width:${t ? Math.round(o / t * 100) : 0}%"></i></span>
          <small>${o} of ${t} cards${p.date ? ' · ' + esc(p.date.slice(0, 4)) : ''}</small>
          ${pc ? `<span class="pcopies"><span>Copies</span><span class="qty"><button data-pdec="${esc(p.code)}" aria-label="One fewer copy of ${esc(p.name)}">−</button><b>${pc}</b><button data-pinc="${esc(p.code)}" aria-label="One more copy of ${esc(p.name)}" ${pc >= 9 ? 'disabled' : ''}>+</button></span></span>` : ''}
        </div>`;
      }).join('')}</div>`;
    }).join('')}`;
  const setPack = (code, n) => {
    if (n > 0) S.packs[code] = n;
    else {
      delete S.packs[code];
      // Without the pack, "missing copy" edits on its cards no longer mean anything.
      for (const c of byPack[code] || []) if ((S.adj[c.id] || 0) < 0) delete S.adj[c.id];
    }
    save(); render();
  };
  el.querySelectorAll('[data-pack]').forEach(cb => cb.onchange = () => {
    const code = cb.dataset.pack;
    setPack(code, cb.checked ? 1 : 0);
    if (cb.checked) tip('pack', 'Pack added', `<p>Every card in <b>${esc(packBy[code].name)}</b> is now added to your collection. See your counts in <b>My cards</b>.</p><p>Own two of this product? Use the <b>Copies</b> buttons on the tile.</p>`);
  });
  el.querySelectorAll('[data-pinc]').forEach(b => b.onclick = () => setPack(b.dataset.pinc, Math.min(9, packN(b.dataset.pinc) + 1)));
  el.querySelectorAll('[data-pdec]').forEach(b => b.onclick = () => setPack(b.dataset.pdec, packN(b.dataset.pdec) - 1));
  bindSort(el, renderCollection);
  const ps = $('psearch');
  ps.oninput = () => { S.pq = ps.value; const pos = ps.selectionStart; renderCollection(); const n = $('psearch'); n.focus(); n.setSelectionRange(pos, pos); };
}

// ---------- Card lists ----------
const F = {player: {sub: 0, q: '', asp: '', pack: '', own: '', lim: 120}, villain: {sub: 0, q: '', set: '', pack: '', own: '', lim: 120}};

// ---------- Card images (linked from MarvelCDB, not stored in this repo) ----------
const IMG = 'https://marvelcdb.com';
const imgUrl = (code, im) => im ? IMG + (im === 1 ? `/bundles/cards/${code}.png` : im) : null;
const thumb = c => {
  const u = imgUrl(c.id, c.im);
  return `<button class="th" data-view="${esc(c.id)}" aria-label="View ${esc(c.n)} card">${u ? `<img src="${esc(u)}" alt="" loading="lazy" decoding="async">` : '<span>No image yet</span>'}</button>`;
};
// A thumbnail that fails to load shows the same placeholder as a card with no image.
addEventListener('error', e => {
  const t = e.target;
  if (t.tagName !== 'IMG') return;
  if (t.classList.contains('hi')) { t.remove(); return; }
  if (t.closest('.th')) { const s = document.createElement('span'); s.textContent = 'No image yet'; t.replaceWith(s); }
  else if (t.closest('#lbimgs')) { const s = document.createElement('p'); s.className = 'noimg'; s.textContent = 'Image not available.'; t.replaceWith(s); }
}, true);

function openViewer(id) {
  const c = cardBy[id]; if (!c) return;
  $('lbt').textContent = c.n + (c.b ? ' / ' + c.b : '');
  const faces = [[imgUrl(c.id, c.im), c.n]];
  if (c.bim) faces.push([imgUrl(c.bc, c.bim), c.b || 'Back']);
  const box = $('lbimgs'); box.textContent = '';
  for (const [u, label] of faces) {
    if (u) { const i = document.createElement('img'); i.src = u; i.alt = label; box.append(i); }
    else { const p = document.createElement('p'); p.className = 'noimg'; p.textContent = 'MarvelCDB has no image of this card yet.'; box.append(p); }
  }
  const meta = $('lbmeta'); meta.textContent = `${TYPE[c.t] || c.t} · ${packBy[c.p]?.name || c.p} · `;
  const a = document.createElement('a'); a.href = `https://marvelcdb.com/card/${c.id}`; a.textContent = 'Open on MarvelCDB'; meta.append(a);
  lastFocus = document.activeElement;
  $('lb').hidden = false; $('lbclose').focus();
}
let lastFocus = null;
const closeViewer = () => { $('lb').hidden = true; lastFocus?.focus?.(); };
$('lbclose').onclick = closeViewer;
$('lb').onclick = e => { if (e.target.id === 'lb') closeViewer(); };
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('lb').hidden) closeViewer(); });
document.addEventListener('click', e => { const v = e.target.closest('[data-view]'); if (v) openViewer(v.dataset.view); });

function cardRow(c, use = {}) {
  const o = owned(c);
  const asp = c.f || 'basic';
  const name = esc(c.n) + (c.b ? ` <small>/ ${esc(c.b)}</small>` : c.sub ? ` <small>${esc(c.sub)}</small>` : '');
  const stats = [c.atk != null && `ATK ${c.atk}`, c.thw != null && `THW ${c.thw}`, c.def != null && `DEF ${c.def}`, c.hp != null && `HP ${c.hp}`].filter(Boolean).join(' · ');
  const res = c.r ? Object.entries(c.r).map(([k, v]) => `${v} ${k}`).join(', ') : '';
  return `<div class="row cr">
    <input type="checkbox" data-card="${esc(c.id)}" ${o > 0 ? 'checked' : ''} aria-label="Own ${esc(c.n)}">
    ${thumb(c)}
    <span class="nm"><button class="nmb" data-view="${esc(c.id)}">${name}</button>${c.u ? ' <small>(unique)</small>' : ''}</span>
    <span class="meta"><span class="chip a-${esc(asp)}">${esc(ASPECT[asp] || asp)}</span><span>${esc(TYPE[c.t] || c.t)}</span>${c.tr ? `<span>${esc(c.tr)}</span>` : ''}${stats ? `<span>${stats}</span>` : ''}${res ? `<span>Resource: ${esc(res)}</span>` : ''}<span>${esc(packBy[c.p]?.name || c.p)} ×${c.q}</span>${inDecks(use, keyOf(c))}</span>
    <span class="right">${c.c != null ? `<span class="cost" title="Cost">${esc(c.c)}</span>` : ''}<a href="https://marvelcdb.com/card/${esc(c.id)}" aria-label="${esc(c.n)} on MarvelCDB" class="note">MarvelCDB</a></span>
  </div>`;
}

function renderList(which) {
  const el = $('v-' + which), f = F[which];
  const pool = which === 'player' ? PLAYER : VILLAIN, tabs = which === 'player' ? PLAYER_TABS : VILLAIN_TABS;
  const base = pool.filter(c => (!f.pack || c.p === f.pack));
  const q = f.q.trim().toLowerCase();
  const pass = c => (!q || (c.n + ' ' + (c.b || '') + ' ' + (c.sub || '') + ' ' + (c.tr || '') + ' ' + (c.s || '')).toLowerCase().includes(q))
    && (which !== 'player' || !f.asp || c.f === f.asp)
    && (which !== 'villain' || !f.set || c.s === f.set)
    && (!f.own || (f.own === 'own' ? owned(c) > 0 : owned(c) === 0));
  const filtered = base.filter(pass);
  const counts = tabs.map(([, fn]) => filtered.filter(fn).length);
  const items = filtered.filter(tabs[f.sub][1]);
  if (S.sort === 'az') {
    // Villain cards stay grouped by encounter set: sets A–Z, then cards A–Z within each set.
    items.sort(which === 'villain'
      ? (a, b) => byName(a.s, b.s) || byName(a.n, b.n)
      : (a, b) => byName(a.n, b.n) || (packIx[a.p] ?? 999) - (packIx[b.p] ?? 999));
  }
  const sets = [...new Set(VILLAIN.map(c => c.s).filter(Boolean))].sort(byName);
  const packsIn = PACKS.filter(p => pool.some(c => c.p === p.code));
  if (S.sort === 'az') packsIn.sort((a, b) => byName(a.name, b.name));

  let body = '';
  const shown = items.slice(0, f.lim), use = which === 'player' ? deckUse() : {};
  if (!items.length) body = '<div class="empty">No cards match these filters.</div>';
  else if (which === 'villain') {
    let last = null;
    for (const c of shown) {
      if (c.s !== last) { last = c.s; const all = items.filter(x => x.s === c.s); body += `<div class="grp"><span>${esc(c.s || 'No set')}</span><span class="muted">${all.filter(x => owned(x) > 0).length} of ${all.length} owned</span></div>`; }
      body += cardRow(c);
    }
  } else body = shown.map(c => cardRow(c, use)).join('');

  el.innerHTML = `
    <div class="bar">
      <input type="search" id="${which}-q" placeholder="Search names, traits, sets" aria-label="Search cards" value="${esc(f.q)}">
      ${which === 'player'
        ? `<select id="${which}-asp" aria-label="Aspect"><option value="">All aspects</option>${['aggression', 'justice', 'leadership', 'protection', 'pool', 'basic', 'hero'].map(a => `<option value="${a}" ${f.asp === a ? 'selected' : ''}>${ASPECT[a]}</option>`).join('')}</select>`
        : `<select id="${which}-set" aria-label="Encounter set"><option value="">All encounter sets</option>${sets.map(s => `<option ${f.set === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>`}
      <select id="${which}-pack" aria-label="Product"><option value="">All products</option>${packsIn.map(p => `<option value="${esc(p.code)}" ${f.pack === p.code ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <select id="${which}-own" aria-label="Owned filter"><option value="">Owned and missing</option><option value="own" ${f.own === 'own' ? 'selected' : ''}>Only owned</option><option value="miss" ${f.own === 'miss' ? 'selected' : ''}>Only missing</option></select>
      ${sortToggle()}
    </div>
    <div class="sub">${tabs.map(([n], i) => `<button data-sub="${i}" aria-pressed="${i === f.sub}">${n} <span class="n">${counts[i]}</span></button>`).join('')}</div>
    <p class="note">${items.length} cards · ${items.filter(c => owned(c) > 0).length} owned</p>
    <div class="list">${body}</div>
    ${items.length > f.lim ? `<button class="more" id="${which}-more">Show ${Math.min(120, items.length - f.lim)} more of ${items.length - f.lim} left</button>` : ''}`;

  bindSort(el, () => { f.lim = 120; renderList(which); });
  const qi = $(`${which}-q`);
  qi.oninput = () => { f.q = qi.value; f.lim = 120; const pos = qi.selectionStart; renderList(which); const n = $(`${which}-q`); n.focus(); n.setSelectionRange(pos, pos); };
  for (const k of ['asp', 'set', 'pack', 'own']) { const s = $(`${which}-${k}`); if (s) s.onchange = () => { f[k] = s.value; f.lim = 120; renderList(which); }; }
  el.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { f.sub = +b.dataset.sub; f.lim = 120; renderList(which); });
  const more = $(`${which}-more`); if (more) more.onclick = () => { f.lim += 120; renderList(which); };
  el.querySelectorAll('[data-card]').forEach(cb => cb.onchange = () => {
    const c = cardBy[cb.dataset.card];
    setOwned(c, cb.checked ? Math.max(c.q, baseOf(c)) : 0);
    save(); renderSummary();
    if (f.own) renderList(which);
  });
}
const renderPlayer = () => renderList('player');
const renderVillain = () => renderList('villain');

// ---------- My cards: one row per card (reprints merged) with an editable count ----------
const M = {side: 'player', sub: 0, q: '', show: 'own', lim: 120};
const UNIQUE = Object.keys(printings).map(k => cardBy[k]);
function renderMine() {
  const el = $('v-mine');
  const tabs = M.side === 'player' ? PLAYER_TABS : VILLAIN_TABS;
  const pool = UNIQUE.filter(c => isPlayer(c) === (M.side === 'player'));
  const q = M.q.trim().toLowerCase();
  const filtered = pool.filter(c => (!q || (c.n + ' ' + (c.b || '') + ' ' + (c.sub || '') + ' ' + (c.tr || '') + ' ' + (c.s || '')).toLowerCase().includes(q))
    && (M.keep ? M.keep.has(c.id) : M.show === 'all' || (M.show === 'own' ? ownedCopies(c.id) > 0 : M.show === 'edit' ? adjOf(c.id) !== 0 : ownedCopies(c.id) === 0)));
  const counts = tabs.map(([, fn]) => filtered.filter(fn).length);
  const items = filtered.filter(tabs[M.sub][1]);
  if (S.sort === 'az') items.sort((a, b) => byName(a.n, b.n));
  const use = deckUse();
  let uniq = 0, copies = 0, edits = 0;
  for (const c of UNIQUE) { const n = ownedCopies(c.id); if (n) uniq++; copies += n; if (adjOf(c.id)) edits++; }

  const row = c => {
    const key = c.id, n = ownedCopies(key), d = adjOf(key);
    const from = (printings[key] || []).filter(x => packN(x.p)).map(x => `${packBy[x.p]?.name || x.p}${packN(x.p) > 1 ? ' ×' + packN(x.p) : ''}`);
    const asp = c.f || 'basic';
    return `<div class="row cr${n ? '' : ' none'}">
      <span class="have" aria-hidden="true">${n}</span>
      ${thumb(c)}
      <span class="nm"><button class="nmb" data-view="${esc(c.id)}">${esc(c.n)}${c.b ? ` <small>/ ${esc(c.b)}</small>` : c.sub ? ` <small>${esc(c.sub)}</small>` : ''}</button></span>
      <span class="meta"><span class="chip a-${esc(asp)}">${esc(ASPECT[asp] || asp)}</span><span>${esc(TYPE[c.t] || c.t)}</span>${c.s && !isPlayer(c) ? `<span>${esc(c.s)}</span>` : ''}<span>${from.length ? 'From ' + esc(from.join(', ')) : 'Not in your products'}</span>${inDecks(use, key)}${d ?`<span class="adj">${d > 0 ? '+' : ''}${d} edited <button class="lnk" data-reset="${esc(key)}">Undo edit</button></span>` : ''}</span>
      <span class="right"><span class="qty"><button data-mdec="${esc(key)}" aria-label="One fewer ${esc(c.n)}" ${n ? '' : 'disabled'}>−</button><b aria-label="${n} owned">${n}</b><button data-minc="${esc(key)}" aria-label="One more ${esc(c.n)}" ${n >= MAXQ ? 'disabled' : ''}>+</button></span></span>
    </div>`;
  };

  el.innerHTML = `
    <div class="figs">
      <div class="fig"><b>${uniq.toLocaleString()}</b>different cards owned</div>
      <div class="fig"><b>${copies.toLocaleString()}</b>copies in total</div>
      <div class="fig"><b>${edits.toLocaleString()}</b>cards edited by hand</div>
    </div>
    <div class="bar">
      <div class="seg" role="group" aria-label="Card side"><button data-side="player" aria-pressed="${M.side === 'player'}">Player cards</button><button data-side="villain" aria-pressed="${M.side === 'villain'}">Encounter cards</button></div>
      <input type="search" id="mine-q" placeholder="Search names, traits, sets" aria-label="Search my cards" value="${esc(M.q)}">
      <select id="mine-show" aria-label="Which cards to show">
        <option value="own" ${M.show === 'own' ? 'selected' : ''}>Cards I own</option>
        <option value="all" ${M.show === 'all' ? 'selected' : ''}>All cards</option>
        <option value="miss" ${M.show === 'miss' ? 'selected' : ''}>Cards I'm missing</option>
        <option value="edit" ${M.show === 'edit' ? 'selected' : ''}>Cards I edited</option>
      </select>
      ${sortToggle()}
    </div>
    <div class="sub">${tabs.map(([n], i) => `<button data-msub="${i}" aria-pressed="${i === M.sub}">${n} <span class="n">${counts[i]}</span></button>`).join('')}</div>
    <p class="note">${items.length} cards · ${items.reduce((a, c) => a + ownedCopies(c.id), 0)} copies. Counts come from your products; use − and + to fix a card you lost, traded or picked up loose.</p>
    <div class="list">${items.length ? items.slice(0, M.lim).map(row).join('') : `<div class="empty">${M.show === 'own' && !uniq ? 'No cards yet. Tick the products you own on the <b>Products</b> tab, or choose “All cards” above and add cards one at a time.' : 'No cards match these filters.'}</div>`}</div>
    ${items.length > M.lim ? `<button class="more" id="mine-more">Show ${Math.min(120, items.length - M.lim)} more of ${items.length - M.lim} left</button>` : ''}`;

  bindSort(el, () => { M.lim = 120; renderMine(); });
  el.querySelectorAll('[data-side]').forEach(b => b.onclick = () => { M.side = b.dataset.side; M.sub = 0; M.lim = 120; M.keep = null; renderMine(); });
  el.querySelectorAll('[data-msub]').forEach(b => b.onclick = () => { M.sub = +b.dataset.msub; M.lim = 120; M.keep = null; renderMine(); });
  const qi = $('mine-q');
  qi.oninput = () => { M.q = qi.value; M.lim = 120; M.keep = null; const pos = qi.selectionStart; renderMine(); const n = $('mine-q'); n.focus(); n.setSelectionRange(pos, pos); };
  $('mine-show').onchange = e => { M.show = e.target.value; M.lim = 120; M.keep = null; renderMine(); };
  const more = $('mine-more'); if (more) more.onclick = () => { M.lim += 120; renderMine(); };
  // While editing, keep the same rows on screen (a card dropping to 0 stays put until the filters change),
  // and put focus back on the button that was pressed.
  const edit = (key, fn, sel) => {
    if (!M.keep) M.keep = new Set(filtered.map(c => c.id));
    fn(); save(); renderSummary(); renderMine();
    (el.querySelector(`[${sel}="${CSS.escape(key)}"]:not(:disabled)`) || el.querySelector(`[data-minc="${CSS.escape(key)}"]`))?.focus();
  };
  el.querySelectorAll('[data-minc]').forEach(b => b.onclick = () => edit(b.dataset.minc, () => stepCard(b.dataset.minc, 1), 'data-minc'));
  el.querySelectorAll('[data-mdec]').forEach(b => b.onclick = () => edit(b.dataset.mdec, () => stepCard(b.dataset.mdec, -1), 'data-mdec'));
  el.querySelectorAll('[data-reset]').forEach(b => b.onclick = () => edit(b.dataset.reset, () => resetCard(b.dataset.reset), 'data-minc'));
}

// ---------- Decks ----------
let cur = S.decks[0]?.id || null;
let T = null; // tester state
const deckOf = () => S.decks.find(d => d.id === cur);
const limitOf = c => c.dl ?? (c.u ? 1 : 3);

// Which decks use each card (by its original printing), counting the hero card and hero's own cards.
function deckUse() {
  const m = {};
  const add = (k, d, n) => { const l = (m[k] ||= []); const e = l.find(x => x.d === d); if (e) e.n += n; else l.push({d, n}); };
  for (const d of S.decks) {
    const hero = cardBy[d.hero];
    if (hero) add(keyOf(hero), d, 1);
    for (const c of kitOf(hero)) add(keyOf(c), d, c.q);
    for (const [k, n] of Object.entries(d.cards)) if (n > 0) add(k, d, n);
  }
  return m;
}
const useList = list => list.map(({d, n}) => `${d.name} ×${n}`).join(', ');
// "In Thor deck ×2" note; leave out the deck being edited when one is given.
function inDecks(use, key, except) {
  const l = (use[key] || []).filter(x => x.d !== except);
  return l.length ? `<span class="inuse">${except ? 'Also in' : 'In'} ${esc(useList(l))}</span>` : '';
}

function newDeck() {
  const h = HEROES.find(x => owned(x) > 0) || HEROES.find(x => x.sc === 'spider_man') || HEROES[0];
  const d = {id: 'd' + Date.now().toString(36), name: `${h ? h.n : 'New'} deck`, hero: h?.id || '', aspect: 'justice', onlyOwned: true, cards: {}};
  S.decks.push(d); cur = d.id; T = null; save(); renderDecks();
}

function validate(d, hero) {
  const out = [];
  // The hero's own cards count toward the 40–50 deck size.
  const kitN = kitOf(hero).reduce((a, c) => a + c.q, 0);
  const n = kitN + Object.values(d.cards).reduce((a, b) => a + b, 0);
  if (!hero) out.push(['bad', 'Choose a hero.']);
  if (n < 40) out.push(['bad', `Add ${40 - n} more cards (40 minimum; you have ${n}, including ${kitN} hero cards).`]);
  if (n > 50) out.push(['bad', `Remove ${n - 50} cards (50 maximum; you have ${n}, including ${kitN} hero cards).`]);
  for (const [k, q] of Object.entries(d.cards)) {
    const c = cardBy[k]; if (!c) continue;
    if (q > limitOf(c)) out.push(['bad', `${c.n}: at most ${limitOf(c)} ${limitOf(c) === 1 ? 'copy' : 'copies'}.`]);
    if (c.f !== 'basic' && c.f !== d.aspect) out.push(['bad', `${c.n} is ${ASPECT[c.f] || c.f}, not ${ASPECT[d.aspect]}.`]);
    if (d.onlyOwned && q > ownedCopies(k)) out.push(['bad', `${c.n}: you own ${ownedCopies(k)}.`]);
  }
  if (hero && d.onlyOwned && owned(hero) === 0) out.push(['bad', `You haven't marked ${hero.n} as owned.`]);
  if (!out.length) out.push(['ok', `Legal deck: ${n} cards, including ${kitN} of ${hero.n}'s hero cards.`]);
  // Cards shared with other decks: a reminder, not a rule. Building several decks from one collection is fine.
  const use = deckUse();
  for (const k of Object.keys(d.cards)) {
    const c = cardBy[k], l = use[k] || [], total = l.reduce((a, x) => a + x.n, 0), have = ownedCopies(k);
    if (c && l.length > 1 && total > have) out.push(['warn', `${c.n}: you own ${have}, and your decks use ${total} (${useList(l)}). Move cards between decks when you switch.`]);
  }
  if (hero) {
    const others = (use[keyOf(hero)] || []).filter(x => x.d !== d);
    const kit = kitOf(hero);
    const sets = kit.length ? Math.min(...kit.map(c => Math.floor(ownedCopies(keyOf(c)) / c.q))) : 0;
    if (others.length && others.length + 1 > sets) out.push(['warn', `${hero.n}'s hero cards are also in ${others.map(x => x.d.name).join(', ')}. You own enough of them for ${sets} ${sets === 1 ? 'deck' : 'decks'}.`]);
  }
  return out;
}

function deckList(d, hero) {
  const kit = kitOf(hero).map(c => [c, c.q, true]);
  const chosen = Object.entries(d.cards).map(([k, q]) => [cardBy[k], q, false]).filter(x => x[0]);
  return [...kit, ...chosen];
}

function renderDecks() {
  const el = $('v-decks');
  if (!S.decks.length) {
    el.innerHTML = `<div class="card" style="text-align:center"><h2>No decks yet</h2><p class="muted">Build a deck from your collection, then deal test hands with it.</p><button class="pri" id="nd">New deck</button></div>`;
    $('nd').onclick = newDeck; return;
  }
  if (!deckOf()) cur = S.decks[0].id;
  const d = deckOf(), hero = cardBy[d.hero];
  const all = deckList(d, hero), use = deckUse();
  const n = Object.values(d.cards).reduce((a, b) => a + b, 0);
  const q = (d.sq || '').toLowerCase();
  const eligible = [];
  for (const [k, list] of Object.entries(printings)) {
    const c = cardBy[k];
    if (!DECK_TYPES.includes(c.t) || c.st === 'hero' || !(c.f === 'basic' || c.f === d.aspect)) continue;
    if (d.onlyOwned && ownedCopies(k) === 0) continue;
    if (q && !(c.n + ' ' + (c.tr || '')).toLowerCase().includes(q)) continue;
    eligible.push(c);
  }
  eligible.sort((a, b) => (a.f === 'basic') - (b.f === 'basic') || a.n.localeCompare(b.n));

  const curve = [0, 0, 0, 0, 0, 0], types = {}, res = {energy: 0, mental: 0, physical: 0, wild: 0};
  for (const [c, cnt] of all) {
    if (c.c != null && c.c !== '') curve[Math.min(5, +c.c || 0)] += cnt;
    types[TYPE[c.t]] = (types[TYPE[c.t]] || 0) + cnt;
    for (const [k, v] of Object.entries(c.r || {})) res[k] += v * cnt;
  }
  const bars = (rows) => { const m = Math.max(1, ...rows.map(r => r[1])); return rows.map(([l, v]) => `<div class="brow"><span>${esc(l)}</span><i style="width:${v / m * 100}%"></i><b>${v}</b></div>`).join(''); };

  el.innerHTML = `
    <div class="decks">${S.decks.map(x => `<button data-deck="${esc(x.id)}" aria-pressed="${x.id === cur}">${esc(x.name)}</button>`).join('')}<button class="pri" id="nd">New deck</button></div>
    <div class="dgrid">
      <div>
        <div class="card">
          <div class="form">
            <label>Deck name<input type="text" id="dname" value="${esc(d.name)}"></label>
            <label>Hero<select id="dhero">${HEROES.map(h => `<option value="${esc(h.id)}" ${h.id === d.hero ? 'selected' : ''}>${esc(h.n)}${owned(h) ? '' : ' (not owned)'}</option>`).join('')}</select></label>
            <label>Aspect<select id="dasp">${['aggression', 'justice', 'leadership', 'protection', 'pool'].map(a => `<option value="${a}" ${d.aspect === a ? 'selected' : ''}>${ASPECT[a]}</option>`).join('')}</select></label>
            <label class="check"><input type="checkbox" id="downed" ${d.onlyOwned ? 'checked' : ''}> Only cards I own</label>
          </div>
          <ul class="msgs">${validate(d, hero).map(([k, m]) => `<li class="${k}">${esc(m)}</li>`).join('')}</ul>
          <div class="bar" style="margin-top:12px"><button id="dcopy">Copy deck list</button><button id="ddel">Delete deck</button></div>
        </div>
        <div class="card">
          <h3>Add cards</h3>
          <div class="bar"><input type="search" id="dsearch" placeholder="Search ${esc(ASPECT[d.aspect])} and Basic cards" aria-label="Search cards to add" value="${esc(d.sq || '')}"></div>
          <div class="list dl" style="max-height:440px;overflow:auto">${eligible.length ? eligible.map(c => {
            const have = d.cards[c.id] || 0, lim = Math.min(limitOf(c), d.onlyOwned ? ownedCopies(c.id) : 9);
            return `<div class="row cr"><span class="cost">${c.c ?? '–'}</span>${thumb(c)}<span class="nm"><button class="nmb" data-view="${esc(c.id)}">${esc(c.n)}</button>${c.u ? ' <small>(unique)</small>' : ''}</span><span class="meta"><span class="chip a-${esc(c.f)}">${esc(ASPECT[c.f])}</span>${esc(TYPE[c.t])}${d.onlyOwned ? ` · own ${ownedCopies(c.id)}` : ''}${inDecks(use, c.id, d)}</span><span class="right"><button data-add="${esc(c.id)}" ${have >= lim ? 'disabled' : ''} aria-label="Add ${esc(c.n)}">Add</button></span></div>`;
          }).join('') : '<div class="empty">No cards to add. Mark packs as owned, or turn off “Only cards I own”.</div>'}</div>
        </div>
      </div>
      <div>
        <div class="card">
          <h3>${esc(d.name)} · ${n + kitOf(hero).reduce((a, c) => a + c.q, 0)} cards (${kitOf(hero).reduce((a, c) => a + c.q, 0)} hero + ${n} chosen)</h3>
          <div class="list dl">${all.length ? all.map(([c, cnt, kit]) => `<div class="row cr"><span class="cost">${c.c ?? '–'}</span>${thumb(c)}<span class="nm"><button class="nmb" data-view="${esc(c.id)}">${esc(c.n)}</button></span><span class="meta"><span class="chip a-${esc(c.f)}">${esc(ASPECT[c.f])}</span>${esc(TYPE[c.t])}${inDecks(use, keyOf(c), d)}</span><span class="right">${kit ? `<span class="note">×${cnt}</span>` : `<span class="qty"><button data-dec="${esc(c.id)}" aria-label="One fewer ${esc(c.n)}">−</button><b>${cnt}</b><button data-inc="${esc(c.id)}" aria-label="One more ${esc(c.n)}" ${cnt >= Math.min(limitOf(c), d.onlyOwned ? ownedCopies(c.id) : 9) ? 'disabled' : ''}>+</button></span>`}</span></div>`).join('') : '<div class="empty">Empty deck</div>'}</div>
        </div>
        <div class="card">
          <h3>Cost curve</h3><div class="bars">${bars(curve.map((v, i) => [i === 5 ? '5+' : String(i), v]))}</div>
          <h3>Card types</h3><div class="bars">${bars(Object.entries(types))}</div>
          <h3>Resource icons</h3><div class="bars">${bars(Object.entries(res).map(([k, v]) => [k[0].toUpperCase() + k.slice(1), v]))}</div>
        </div>
        <div class="card" id="tester">${testerHTML(hero)}</div>
      </div>
    </div>`;

  el.querySelectorAll('[data-deck]').forEach(b => b.onclick = () => { cur = b.dataset.deck; T = null; renderDecks(); });
  $('nd').onclick = newDeck;
  $('dname').onchange = e => { d.name = e.target.value.trim() || 'Untitled deck'; save(); renderDecks(); };
  $('dhero').onchange = e => { d.hero = e.target.value; T = null; save(); renderDecks(); };
  $('dasp').onchange = e => { d.aspect = e.target.value; save(); renderDecks(); };
  $('downed').onchange = e => { d.onlyOwned = e.target.checked; save(); renderDecks(); };
  const ds = $('dsearch');
  ds.oninput = () => { d.sq = ds.value; const pos = ds.selectionStart; renderDecks(); const x = $('dsearch'); x.focus(); x.setSelectionRange(pos, pos); };
  $('ddel').onclick = () => {
    const i = S.decks.indexOf(d), gone = d;
    S.decks.splice(i, 1); cur = S.decks[0]?.id || null; T = null; save(); renderDecks();
    const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = `Deleted “${esc(gone.name)}”. <button style="min-height:32px;color:inherit">Undo</button>`;
    t.querySelector('button').onclick = () => { S.decks.splice(i, 0, gone); cur = gone.id; save(); renderDecks(); t.remove(); };
    document.body.append(t); setTimeout(() => t.remove(), 6000);
  };
  $('dcopy').onclick = async () => {
    const txt = `${d.name}\nHero: ${hero?.n || '-'} · Aspect: ${ASPECT[d.aspect]}\n\n` + all.map(([c, cnt, kit]) => `${cnt}x ${c.n}${kit ? ' (hero)' : ''}`).join('\n');
    try { await navigator.clipboard.writeText(txt); toast('Deck list copied'); } catch { toast('Copy was blocked by the browser'); }
  };
  const change = (k, delta) => {
    const c = cardBy[k], v = (d.cards[k] || 0) + delta, lim = Math.min(limitOf(c), d.onlyOwned ? ownedCopies(k) : 9);
    if (v > lim) { toast(`${c.n}: limit is ${lim}`); return; }
    if (v <= 0) delete d.cards[k]; else d.cards[k] = v;
    save(); renderDecks();
  };
  el.querySelectorAll('[data-add],[data-inc]').forEach(b => b.onclick = () => change(b.dataset.add || b.dataset.inc, 1));
  el.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => change(b.dataset.dec, -1));
  bindTester(d, hero);
}

// ---------- Hand tester ----------
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function handSize(hero) { return T?.form === 'alter' ? (hero?.bhs || hero?.hs || 5) : (hero?.hs || 5); }
function draw(n) {
  for (let i = 0; i < n; i++) {
    if (!T.deck.length) { if (!T.discard.length) break; T.deck = shuffle(T.discard); T.discard = []; T.note = 'Your deck ran out, so the discard pile was shuffled into a new deck.'; }
    T.hand.push(T.deck.pop());
  }
}
function testerHTML(hero) {
  if (!T) return `<h3>Test your draws</h3><p class="muted">Shuffle the deck and deal an opening hand at ${esc(hero?.n || 'your hero')}'s hand size.</p><button class="pri" id="tstart" ${hero ? '' : 'disabled'}>Draw opening hand</button>`;
  const res = T.hand.reduce((a, id) => a + Object.values(cardBy[id].r || {}).reduce((x, y) => x + y, 0), 0);
  const sel = T.sel.size;
  return `<h3>Turn ${T.turn} · ${T.form === 'alter' ? 'alter-ego' : 'hero'} form (hand size ${handSize(hero)})</h3>
    <div class="zones"><span>Deck <b>${T.deck.length}</b></span><span>Hand <b>${T.hand.length}</b></span><span>Table <b>${T.table.length}</b></span><span>Discard <b>${T.discard.length}</b></span><span>Resource icons in hand <b>${res}</b></span></div>
    ${T.note ? `<p class="note">${esc(T.note)}</p>` : ''}
    <div class="hand">${T.hand.map((id, i) => { const c = cardBy[id]; return `<button class="hc${T.sel.has(i) ? ' sel' : ''}" data-h="${i}" aria-pressed="${T.sel.has(i)}">${c.im ? `<img class="hi" src="${esc(imgUrl(c.id, c.im))}" alt="">` : ''}<span class="cost">${c.c ?? '–'}</span><b>${esc(c.n)}</b><span class="ty">${esc(TYPE[c.t])}</span><span class="rs">${c.r ? esc(Object.entries(c.r).map(([k, v]) => `${v} ${k}`).join(', ')) : 'No resource'}</span></button>`; }).join('') || '<p class="muted">Your hand is empty.</p>'}</div>
    <div class="bar">
      ${T.turn === 1 && !T.mulled ? `<button id="tmull" ${sel ? '' : 'disabled'}>Mulligan ${sel || ''} selected</button>` : ''}
      <button id="tplay" ${sel ? '' : 'disabled'}>Play selected to table</button>
      <button id="tdisc" ${sel ? '' : 'disabled'}>Discard selected</button>
      <button class="pri" id="tnext">Next turn</button>
      <button id="tform">Switch to ${T.form === 'alter' ? 'hero' : 'alter-ego'}</button>
      <button id="treset">Reshuffle</button>
    </div>
    ${T.table.length ? `<p class="note">On the table: ${T.table.map(id => esc(cardBy[id].n)).join(', ')}</p>` : ''}`;
}
function bindTester(d, hero) {
  const box = $('tester'), redraw = () => { box.innerHTML = testerHTML(hero); bindTester(d, hero); };
  const start = () => {
    const deck = [];
    for (const [c, cnt] of deckList(d, hero)) for (let i = 0; i < cnt; i++) deck.push(c.id);
    T = {deck: shuffle(deck), hand: [], table: [], discard: [], sel: new Set(), turn: 1, form: 'alter', mulled: false, note: ''};
    draw(handSize(hero)); redraw();
    tip('hand', 'Your opening hand', '<p>Most players start in alter-ego form, so the app deals that hand size first. Look for a mix of cheap cards and resource icons.</p><p>Before turn 1 you may mulligan once: select any cards you don\'t want, then press <b>Mulligan</b> to discard them and draw the same number.</p>');
  };
  const st = $('tstart'); if (st) { st.onclick = start; return; }
  box.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { const i = +b.dataset.h; T.sel.has(i) ? T.sel.delete(i) : T.sel.add(i); redraw(); });
  const take = () => { const idx = [...T.sel].sort((a, b) => b - a); const out = idx.map(i => T.hand.splice(i, 1)[0]); T.sel.clear(); return out; };
  const m = $('tmull'); if (m) m.onclick = () => { const out = take(); T.discard.push(...out); T.note = `Mulliganed ${out.length}.`; draw(out.length); T.mulled = true; redraw(); };
  $('tplay').onclick = () => { T.table.push(...take()); T.note = ''; redraw(); tip('play', 'Paying for cards', '<p>The tester doesn\'t check costs: it is for seeing your draws. In a real game you pay a card\'s cost by discarding cards from hand for their resource icons, or with resource cards in play. Discard what you would have spent to keep the count honest.</p>'); };
  $('tdisc').onclick = () => { T.discard.push(...take()); T.note = ''; redraw(); };
  $('tnext').onclick = () => { T.turn++; T.mulled = true; T.note = ''; const need = Math.max(0, handSize(hero) - T.hand.length); draw(need); T.sel.clear(); redraw(); tip('turn', 'End of turn draw', '<p>At the end of each round you draw back up to your hand size. Hero form usually has a smaller hand than alter-ego form, so switching forms changes how many cards you draw.</p>'); };
  $('tform').onclick = () => { T.form = T.form === 'alter' ? 'hero' : 'alter'; redraw(); };
  $('treset').onclick = start;
}

// ---------- Backup ----------
$('exp').onclick = () => {
  const blob = new Blob([JSON.stringify({app: 'mc-binder', v: 2, packs: S.packs, adj: S.adj, decks: S.decks}, null, 1)], {type: 'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'champions-binder-backup.json';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('imp').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (j.app !== 'mc-binder') throw 0;
    S.packs = j.packs || {}; S.adj = j.adj || toAdj(S.packs, j.cards); S.decks = j.decks || []; M.keep = null; cur = S.decks[0]?.id || null; T = null;
    save(); render(); toast('Backup loaded');
  } catch { toast('That file is not a binder backup'); }
  e.target.value = '';
};

// ---------- Start ----------
if (!CARDS.length) $('sum').textContent = 'Card data did not load. Check that data/cards.js is next to index.html.';
const h0 = location.hash.slice(1);
setTab(LESSONS[h0] ? h0 : S.tab);
}
