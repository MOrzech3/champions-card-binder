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
S = Object.assign({packs: {}, cards: {}, decks: [], scheme: 'xmen', learn: false, seen: {}, tab: 'collection'}, S);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

// Sort order shared by every list: 'date' (release order) or 'az' (alphabetical, ignoring a leading "The").
if (S.sort !== 'az') S.sort = 'date';
const sortName = s => String(s || '').replace(/^the\s+/i, '');
const byName = (a, b) => sortName(a).localeCompare(sortName(b), undefined, {sensitivity: 'base'});
const sortToggle = () => `<div class="seg" role="group" aria-label="Sort order"><span>Sort</span>
  <button data-sort="date" aria-pressed="${S.sort === 'date'}">Release date</button><button data-sort="az" aria-pressed="${S.sort === 'az'}">A–Z</button></div>`;
const bindSort = (el, redraw) => el.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => { S.sort = b.dataset.sort; save(); redraw(); });

const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const $ = id => document.getElementById(id);
const owned = c => (c.id in S.cards) ? S.cards[c.id] : (S.packs[c.p] ? c.q : 0);
const ownedCopies = key => (printings[key] || []).reduce((n, c) => n + owned(c), 0);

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
    ['Watch the bars fill', '<p>The bar under each product shows how many of its cards you own. The figures at the top total your whole collection.</p><p>Untick a product to clear its cards again.</p>'],
    ['Fine-tune single cards', '<p>Lost a card or picked some up in a trade? Open <b>Player cards</b> or <b>Villain cards</b> and tick or untick single cards. Those choices override the product tick.</p>'],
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
    ['Deck rules the app checks', '<ul><li>40 to 50 cards, including the hero\'s own cards.</li><li>Up to 3 copies of a card, and 1 of a unique card, unless the card sets another limit.</li><li>With <b>Only cards I own</b> on, no more copies than you have.</li></ul><p>Problems show in red until they are fixed.</p>'],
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
  S.scheme = s; document.documentElement.dataset.scheme = s; save();
  document.querySelectorAll('.schemes button').forEach(b => b.setAttribute('aria-checked', b.dataset.s === s));
}
document.querySelectorAll('.schemes button').forEach(b => b.onclick = () => setScheme(b.dataset.s));
setScheme(S.scheme);

function setTab(t) {
  S.tab = t; save();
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
  ({collection: renderCollection, player: renderPlayer, villain: renderVillain, decks: renderDecks})[S.tab]();
}

function renderSummary() {
  let own = 0, tot = 0;
  for (const c of CARDS) { tot += c.q; own += Math.min(owned(c), c.q); }
  const pk = PACKS.filter(p => S.packs[p.code]).length;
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
      const n = list.filter(p => S.packs[p.code]).length;
      return `<div class="kind"><h2>${label[k]}</h2><span class="muted">${n} of ${list.length} owned</span></div>
      <div class="packs">${list.map(p => {
        const [o, t] = packStats(p.code);
        return `<label class="pack${S.packs[p.code] ? ' own' : ''}">
          <input type="checkbox" data-pack="${esc(p.code)}" ${S.packs[p.code] ? 'checked' : ''}>
          <span class="pn">${esc(p.name)}</span>
          <span class="meter"><i style="width:${t ? Math.round(o / t * 100) : 0}%"></i></span>
          <small>${o} of ${t} cards${p.date ? ' · ' + esc(p.date.slice(0, 4)) : ''}</small>
        </label>`;
      }).join('')}</div>`;
    }).join('')}`;
  el.querySelectorAll('[data-pack]').forEach(cb => cb.onchange = () => {
    const code = cb.dataset.pack;
    if (cb.checked) S.packs[code] = true; else delete S.packs[code];
    for (const c of byPack[code] || []) delete S.cards[c.id];
    save(); render();
    if (cb.checked) tip('pack', 'Pack added', `<p>Every card in <b>${esc(packBy[code].name)}</b> is now checked off. See them in <b>Player cards</b> and <b>Villain cards</b>.</p>`);
  });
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

function cardRow(c) {
  const o = owned(c);
  const asp = c.f || 'basic';
  const name = esc(c.n) + (c.b ? ` <small>/ ${esc(c.b)}</small>` : c.sub ? ` <small>${esc(c.sub)}</small>` : '');
  const stats = [c.atk != null && `ATK ${c.atk}`, c.thw != null && `THW ${c.thw}`, c.def != null && `DEF ${c.def}`, c.hp != null && `HP ${c.hp}`].filter(Boolean).join(' · ');
  const res = c.r ? Object.entries(c.r).map(([k, v]) => `${v} ${k}`).join(', ') : '';
  return `<div class="row cr">
    <input type="checkbox" data-card="${esc(c.id)}" ${o > 0 ? 'checked' : ''} aria-label="Own ${esc(c.n)}">
    ${thumb(c)}
    <span class="nm"><button class="nmb" data-view="${esc(c.id)}">${name}</button>${c.u ? ' <small>(unique)</small>' : ''}</span>
    <span class="meta"><span class="chip a-${esc(asp)}">${esc(ASPECT[asp] || asp)}</span><span>${esc(TYPE[c.t] || c.t)}</span>${c.tr ? `<span>${esc(c.tr)}</span>` : ''}${stats ? `<span>${stats}</span>` : ''}${res ? `<span>Resource: ${esc(res)}</span>` : ''}<span>${esc(packBy[c.p]?.name || c.p)} ×${c.q}</span></span>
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
  const shown = items.slice(0, f.lim);
  if (!items.length) body = '<div class="empty">No cards match these filters.</div>';
  else if (which === 'villain') {
    let last = null;
    for (const c of shown) {
      if (c.s !== last) { last = c.s; const all = items.filter(x => x.s === c.s); body += `<div class="grp"><span>${esc(c.s || 'No set')}</span><span class="muted">${all.filter(x => owned(x) > 0).length} of ${all.length} owned</span></div>`; }
      body += cardRow(c);
    }
  } else body = shown.map(cardRow).join('');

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
    const want = cb.checked ? c.q : 0, fromPack = S.packs[c.p] ? c.q : 0;
    if (want === fromPack) delete S.cards[c.id]; else S.cards[c.id] = want;
    save(); renderSummary();
    if (f.own) renderList(which);
  });
}
const renderPlayer = () => renderList('player');
const renderVillain = () => renderList('villain');

// ---------- Decks ----------
let cur = S.decks[0]?.id || null;
let T = null; // tester state
const deckOf = () => S.decks.find(d => d.id === cur);
const limitOf = c => c.dl ?? (c.u ? 1 : 3);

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
  const all = deckList(d, hero);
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
            return `<div class="row cr"><span class="cost">${c.c ?? '–'}</span>${thumb(c)}<span class="nm"><button class="nmb" data-view="${esc(c.id)}">${esc(c.n)}</button>${c.u ? ' <small>(unique)</small>' : ''}</span><span class="meta"><span class="chip a-${esc(c.f)}">${esc(ASPECT[c.f])}</span>${esc(TYPE[c.t])}${d.onlyOwned ? ` · own ${ownedCopies(c.id)}` : ''}</span><span class="right"><button data-add="${esc(c.id)}" ${have >= lim ? 'disabled' : ''} aria-label="Add ${esc(c.n)}">Add</button></span></div>`;
          }).join('') : '<div class="empty">No cards to add. Mark packs as owned, or turn off “Only cards I own”.</div>'}</div>
        </div>
      </div>
      <div>
        <div class="card">
          <h3>${esc(d.name)} · ${n + kitOf(hero).reduce((a, c) => a + c.q, 0)} cards (${kitOf(hero).reduce((a, c) => a + c.q, 0)} hero + ${n} chosen)</h3>
          <div class="list dl">${all.length ? all.map(([c, cnt, kit]) => `<div class="row cr"><span class="cost">${c.c ?? '–'}</span>${thumb(c)}<span class="nm"><button class="nmb" data-view="${esc(c.id)}">${esc(c.n)}</button></span><span class="meta"><span class="chip a-${esc(c.f)}">${esc(ASPECT[c.f])}</span>${esc(TYPE[c.t])}</span><span class="right">${kit ? `<span class="note">×${cnt}</span>` : `<span class="qty"><button data-dec="${esc(c.id)}" aria-label="One fewer ${esc(c.n)}">−</button><b>${cnt}</b><button data-inc="${esc(c.id)}" aria-label="One more ${esc(c.n)}" ${cnt >= Math.min(limitOf(c), d.onlyOwned ? ownedCopies(c.id) : 9) ? 'disabled' : ''}>+</button></span>`}</span></div>`).join('') : '<div class="empty">Empty deck</div>'}</div>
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
  const blob = new Blob([JSON.stringify({app: 'mc-binder', v: 1, packs: S.packs, cards: S.cards, decks: S.decks}, null, 1)], {type: 'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'champions-binder-backup.json';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('imp').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (j.app !== 'mc-binder') throw 0;
    S.packs = j.packs || {}; S.cards = j.cards || {}; S.decks = j.decks || []; cur = S.decks[0]?.id || null; T = null;
    save(); render(); toast('Backup loaded');
  } catch { toast('That file is not a binder backup'); }
  e.target.value = '';
};

// ---------- Start ----------
if (!CARDS.length) $('sum').textContent = 'Card data did not load. Check that data/cards.js is next to index.html.';
const h0 = location.hash.slice(1);
setTab(LESSONS[h0] ? h0 : S.tab);
}
