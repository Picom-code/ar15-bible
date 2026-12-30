(() => {
'use strict';
const D = window.BIBLE;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const byId = Object.fromEntries(D.builds.map(b => [b.id, b]));
const money = n => '$' + n.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const usd = n => '$' + Math.round(n).toLocaleString('en-US');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const one = n => (Math.round(n * 10) / 10).toLocaleString('en-US', {maximumFractionDigits: 1});
const still = matchMedia('(prefers-reduced-motion: reduce)');
const S = {id: D.first, view: 'build', side: 'r', look: 'white', yd: 100, mag: 1, sort: 'total', why: ''};
const cur = () => byId[S.id];
const maxLen = Math.max(...D.builds.map(b => b.stats.len)), maxTall = Math.max(...D.builds.map(b => b.stats.len * b.img.r.h / b.img.r.w));
const MIN_YD = 25, MAX_YD = 600;

// ---------- budget ladder ----------
const rung = r => { const b = byId[r.build]; return `<button class="rung" data-build="${b.id}"><b>${esc(r.label)}</b><span class="cost">${usd(b.total)}</span><small>${esc(r.note)}</small></button>`; };
$('#ladder-budget').innerHTML = D.budget.map(rung).join('');
$('#ladder-proven').innerHTML = D.proven.map(rung).join('');

// ---------- build view ----------
const STATS = [
  {k: 'moa', name: 'Accuracy', unit: 'MOA', lo: 4, hi: .8, good: -1, show: one, why: 'Group size at 100 yards with 77gr match ammo. 1 MOA is about 1 inch, so lower is better.'},
  {k: 'hold', name: 'Hits an 8-inch circle to', unit: 'yd', lo: 0, hi: 600, good: 1, show: v => String(Math.round(v)) + (v >= D.cap ? '+' : ''), why: 'How far out the whole group still fits inside 8 inches.'},
  {k: 'eff', name: 'Effective distance', unit: 'yd', lo: 0, hi: 320, good: 1, show: v => String(Math.round(v)), why: 'How far the bullet stays fast enough to work as designed: 2,100 feet per second.'},
  {k: 'mv', name: 'Bullet speed', unit: 'fps', lo: 2100, hi: 2850, good: 1, show: v => Math.round(v).toLocaleString('en-US'), why: 'Feet per second as it leaves the barrel. Longer barrels are faster.'},
  {k: 'lb', name: 'Weight', unit: 'lb', lo: 11, hi: 5, good: -1, show: one, why: 'Estimated, with every part on this list and no magazine.'},
  {k: 'len', name: 'Length with suppressor', unit: 'in', lo: 46, hi: 24, good: -1, show: one, why: 'Estimated, with the stock pushed all the way in.'}
];
const gap = (s, d) => s.k === 'mv' ? Math.round(d).toLocaleString('en-US') : s.k === 'hold' || s.k === 'eff' ? String(Math.round(d)) : one(d);
const fill = (s, v) => Math.max(4, Math.min(100, 100 * (v - s.lo) / (s.hi - s.lo)));

function drawBuild() {
  const b = cur(), prev = b.prev ? byId[b.prev] : null, from = prev && (D.budget.find(r => r.build === prev.id)?.label ?? prev.short);
  $('#name').textContent = b.name; $('#tagline').textContent = b.tagline;
  $('#total').textContent = money(b.total); $('#total-note').textContent = 'before tax, shipping and gun shop fees';
  $('#render-note').textContent = b.renderNote || '';
  $('#parts-sub').textContent = prev ? `Upgrades from ${from}` : '';
  $('#stats-sub').textContent = prev ? `Compared with ${from}` : 'With 77gr match ammo';
  $('#parts').innerHTML = b.parts.map(p => {
    const name = p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a>` : `<span class="nm">${esc(p.name)}</span>`;
    const tag = p.change === 'up' ? '<span class="up">Upgrade</span>' : p.change === 'new' ? '<span class="up">Added</span>' : '';
    return `<li class="part" data-slot="${esc(p.slot)}"><span class="slot">${esc(p.label)}</span><div>${name}${tag}${p.was ? `<p class="was">Was ${esc(p.was)}</p>` : ''}<p>${esc(p.what)}</p></div><div class="cost">${p.price ? money(p.price) : '<i>Included</i>'}<small>${esc(p.shop)}</small></div></li>`;
  }).join('');
  $('#stats').innerHTML = STATS.map(s => {
    const v = b.stats[s.k], w = prev && prev.stats[s.k], d = prev && !(s.k === 'hold' && v >= D.cap) ? +(v - w).toFixed(1) : 0; // a capped 600+ has no honest difference
    const delta = d ? `<em class="${d * s.good < 0 ? 'worse' : ''}">${d > 0 ? '+' : '−'}${gap(s, Math.abs(d))}</em>` : '';
    return `<button class="stat" data-why="${s.k}" aria-expanded="${S.why === s.k}" aria-controls="why-${s.k}"><span class="line"><span class="lbl">${s.name}</span>${delta}<b>${s.show(v)} ${s.unit}</b></span><span class="meter" style="--v:${fill(s, v)}%${prev ? `;--was:${fill(s, w)}%` : ''}"><i></i>${prev && v !== w ? '<u></u>' : ''}</span></button><p class="why" id="why-${s.k}"${S.why === s.k ? '' : ' hidden'}>${s.why}</p>`;
  }).join('');
  drawGun();
}

// ---------- picture ----------
let raf = 0;
// One inches-to-pixels scale for every gun, so a longer rifle really is longer on screen and none outgrows the stage.
function sizeGun() { const g = $('#gun'), s = getComputedStyle(g), w = g.clientWidth - parseFloat(s.paddingLeft) * 2, fixed = innerWidth > 820; $('#gun-box').style.width = Math.floor(cur().stats.len * Math.min(w / maxLen, fixed ? g.clientHeight / maxTall : 1e9)) + 'px'; }
function drawGun() {
  const b = cur(), img = b.img[S.side], el = $('#gun-img'); sizeGun();
  el.width = img.w; el.height = img.h; el.src = S.look === 'photo' ? img.photo : img.raster;
  el.alt = `${b.name}: ${b.alt}, ${S.side === 'r' ? 'right' : 'left'} side`;
  $('#pins').innerHTML = b.parts.filter(p => p.pin).map(p => {
    const x = S.side === 'r' ? p.pin[0] : 1 - p.pin[0];
    return `<button class="pin ${x < .16 ? 'edge-l' : x > .84 ? 'edge-r' : ''}" data-slot="${esc(p.slot)}" style="left:${x * 100}%;top:${p.pin[1] * 100}%" aria-label="${esc(p.label)}: ${esc(p.name)}"><span>${esc(p.name)}</span></button>`;
  }).join('');
  const go = () => decode(img.ascii);
  el.complete && el.naturalWidth ? go() : el.addEventListener('load', go, {once: true});
}
// The picture arrives as characters and a sweep turns them into the raster image.
function decode(rows) {
  cancelAnimationFrame(raf);
  const cv = $('#glyphs'), el = $('#gun-img'), box = cv.getBoundingClientRect();
  el.style.clipPath = ''; el.style.opacity = S.look === 'ascii' ? 0 : 1;
  if (!box.width || S.look === 'photo') return;
  const k = Math.min(2, devicePixelRatio || 1); cv.width = box.width * k; cv.height = box.height * k;
  const g = cv.getContext('2d'), sheet = document.createElement('canvas'); sheet.width = cv.width; sheet.height = cv.height;
  const q = sheet.getContext('2d'), cw = cv.width / rows[0].length, ch = cv.height / rows.length;
  q.fillStyle = getComputedStyle(document.body).getPropertyValue('--p'); q.font = `500 ${cw * 1.62}px "Geist Mono", Consolas, monospace`; q.textAlign = 'center'; q.textBaseline = 'middle';
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] !== ' ') q.fillText(r[x], (x + .5) * cw, (y + .5) * ch); });
  const paint = t => {
    const x = t * cv.width; g.clearRect(0, 0, cv.width, cv.height);
    g.globalAlpha = S.look === 'ascii' ? 1 : .13; g.drawImage(sheet, 0, 0);
    if (S.look === 'ascii') return;
    if (t < 1) { g.globalAlpha = 1; g.drawImage(sheet, x, 0, cv.width - x, cv.height, x, 0, cv.width - x, cv.height); g.fillStyle = q.fillStyle; g.fillRect(x, 0, 2 * k, cv.height); el.style.clipPath = `inset(0 ${(100 - t * 100).toFixed(2)}% 0 0)`; }
    else el.style.clipPath = '';
  };
  if (still.matches) return paint(1);
  const t0 = performance.now(), run = now => { const t = Math.min(1, (now - t0) / 720); paint(t * t * (3 - 2 * t)); if (t < 1) raf = requestAnimationFrame(run); };
  run(t0);
}
let held = null, spot = null; // the marker you pressed, and where the pointer was, so a scrolling page does not steal the highlight
const light = slot => { $$('.part,.pin').forEach(e => { const on = !!slot && e.dataset.slot === slot; e.classList.toggle(e.classList.contains('pin') ? 'on' : 'hot', on); }); };

// ---------- range view ----------
const SHOTS = (() => { // one fixed 10-shot pattern: widest pair equals the group size, every shot inside the ring, no two on top of each other
  let best = [], score = 0;
  for (let seed = 1; seed <= 600; seed++) {
    let s = seed * 48271, m = 0, mid = [0, 0], near = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647, n = () => Math.sqrt(-2 * Math.log(r())) * Math.cos(6.2832 * r());
    const p = Array.from({length: 10}, () => [n(), n()]);
    p.forEach((a, x) => p.slice(x + 1).forEach(c => { const d = Math.hypot(a[0] - c[0], a[1] - c[1]); near = Math.min(near, d); if (d > m) { m = d; mid = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; } }));
    const q = p.map(v => [(v[0] - mid[0]) / m, (v[1] - mid[1]) / m]);
    if (near / m > score && Math.max(...q.map(v => Math.hypot(v[0], v[1]))) <= .5001) { score = near / m; best = q; }
  }
  return best;
})();
const inches = (moa, yd) => moa * 1.047 * yd / 100;
const at = (b, yd, i) => { const f = yd / D.step, a = Math.floor(f), t = f - a, r = b.traj; return r[a][i] + ((r[Math.min(a + 1, r.length - 1)][i] - r[a][i]) * t); };
const ink = a => { const h = getComputedStyle(document.body).getPropertyValue('--p').trim(); return `rgba(${[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',')},${a})`; };
const STEEL = [[-3, -15], [3, -15], [3, -9], [6, -9], [9, -6], [9, 6], [4.5, 15], [-4.5, 15], [-9, 6], [-9, -6], [-6, -9], [-3, -9]];
function steel(g, cx, cy, u, body, edge, lw) {
  g.beginPath(); STEEL.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](cx + x * u, cy + y * u)); g.closePath();
  g.fillStyle = body; g.fill(); g.strokeStyle = edge; g.lineWidth = lw; g.stroke();
}
function drawTarget() {
  const b = cur(), c = $('#target'), g = c.getContext('2d'), W = c.width, u = W / 34, m = W / 2, size = inches(b.stats.moa, S.yd);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, W);
  g.lineWidth = 1; for (let i = -17; i <= 17; i++) { g.strokeStyle = ink(i % 6 ? .07 : .17); g.beginPath(); g.moveTo(m + i * u, 0); g.lineTo(m + i * u, W); g.moveTo(0, m + i * u); g.lineTo(W, m + i * u); g.stroke(); }
  steel(g, m, m, u, ink(.17), ink(.6), 2);
  g.fillStyle = ink(.85); g.font = '500 21px Geist, sans-serif'; g.textAlign = 'left'; g.fillText('8 in', m + 4 * u * .74 + 8, m - 4 * u * .74 - 4);
  g.setLineDash([9, 8]); g.strokeStyle = ink(.75); g.lineWidth = 2; g.beginPath(); g.arc(m, m, 4 * u, 0, 7); g.stroke(); g.setLineDash([]);
  g.beginPath(); g.arc(m, m, size * u / 2, 0, 7); g.fillStyle = 'rgba(255,255,255,.13)'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke();
  g.fillStyle = '#fff'; for (const [x, y] of SHOTS) { g.beginPath(); g.arc(m + x * size * u, m + y * size * u, Math.max(4, .112 * u), 0, 7); g.fill(); }
  c.setAttribute('aria-label', `Expected group on an 18 by 30 inch steel target at ${S.yd} yards: ${one(size)} inches wide`);
  $('#target-cap').innerHTML = `<b>${one(b.stats.moa)} MOA, a ${one(size)} in group here.</b> ${esc(b.moaNote)} ${b.moaSrc.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join(', ')}`;
}
const BASE = 2.6; // canvas pixels per MOA at 1x: the middle of the real view, identical for every optic so they compare fairly
function drawOptic() {
  const b = cur(), o = b.optic, c = $('#optic'), g = c.getContext('2d'), W = c.width, m = W / 2, R = W * .478, px = BASE * S.mag, u = px / (1.047 * S.yd / 100);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, W); g.save(); g.beginPath(); g.arc(m, m, R, 0, 7); g.clip();
  const gr = g.createLinearGradient(0, 0, 0, W); gr.addColorStop(0, ink(.05)); gr.addColorStop(.62, ink(.15)); gr.addColorStop(.63, ink(.07)); gr.addColorStop(1, ink(.2)); g.fillStyle = gr; g.fillRect(0, 0, W, W);
  g.strokeStyle = ink(.35); g.lineWidth = Math.max(1.5, 1.2 * u); g.beginPath(); g.moveTo(m - 5 * u, m + 15 * u); g.lineTo(m - 9 * u, m + 46 * u); g.moveTo(m + 5 * u, m + 15 * u); g.lineTo(m + 9 * u, m + 46 * u); g.stroke();
  steel(g, m, m, u, ink(.4), ink(.95), Math.max(1.5, .15 * u));
  g.beginPath(); g.arc(m, m, 4 * u, 0, 7); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = Math.max(1, .25 * u); g.stroke();
  const k = o.plane === 'sfp' ? BASE * o.trueAt : px; // second-focal-plane reticles stay the same size on screen
  for (const pass of [0, 1]) for (const r of o.reticle) {
    const w = Math.max(r.t === 'line' || r.t === 'ring' ? 2 : 0, (r.w || 0) * k); g.lineWidth = w + (pass ? 0 : 4); g.strokeStyle = g.fillStyle = pass ? '#fff' : '#000';
    g.beginPath();
    if (r.t === 'dot') { g.arc(m + (r.x || 0) * k, m + (r.y || 0) * k, Math.max(2.4, r.d * k / 2) + (pass ? 0 : 2), 0, 7); g.fill(); }
    else if (r.t === 'ring') { g.arc(m, m, r.d * k / 2, (r.from ?? 0) * Math.PI / 180, (r.to ?? 360) * Math.PI / 180); g.stroke(); }
    else if (r.t === 'line') { g.moveTo(m + r.a[0] * k, m + r.a[1] * k); g.lineTo(m + r.b[0] * k, m + r.b[1] * k); g.stroke(); }
  }
  g.restore(); g.strokeStyle = '#000'; g.lineWidth = 26; g.beginPath(); g.arc(m, m, R + 4, 0, 7); g.stroke(); g.strokeStyle = ink(.7); g.lineWidth = 2; g.beginPath(); g.arc(m, m, R - 8, 0, 7); g.stroke();
  c.setAttribute('aria-label', `View through the ${o.name} at ${S.mag}x, target at ${S.yd} yards`);
  const cover = o.dot ? ` The ${o.dotName} covers ${one(inches(o.dot, S.yd) * (o.plane === 'sfp' ? o.trueAt / S.mag : 1))} in at this distance.` : '';
  $('#optic-cap').innerHTML = `<b>${esc(o.name)}, ${S.mag}x.</b>${cover}`;
}
function drawRange() {
  const b = cur(), e = Math.round(b.stats.eff), f = v => (v - MIN_YD) / (MAX_YD - MIN_YD);
  $('#range-name').textContent = b.name; $('#yards').textContent = S.yd;
  $('#range-verdict').textContent = S.yd <= e ? `Inside its ${e}-yard effective distance.` : S.yd <= b.stats.hold ? `Still hits an 8-inch circle, but past its ${e}-yard effective distance.` : `Past its ${e}-yard effective distance, and the group no longer fits an 8-inch circle.`;
  const slider = $('#distance'); slider.value = S.yd; slider.style.setProperty('--v', f(S.yd) * 100 + '%'); slider.setAttribute('aria-valuetext', `${S.yd} yards`);
  $('#eff-mark').style.left = `calc(8px + (100% - 16px) * ${f(Math.min(e, MAX_YD))})`; $('#eff-mark b').textContent = `Effective to ${e}`;
  const drop = at(b, S.yd, 1);
  $('#readout').innerHTML = [['Group size', one(inches(b.stats.moa, S.yd)) + ' in'], ['Bullet drop', one(Math.max(0, -drop)) + ' in'], ['Push from 10 mph wind', one(at(b, S.yd, 2)) + ' in'], ['Bullet speed', Math.round(at(b, S.yd, 0)).toLocaleString('en-US') + ' fps']].map(([t, v]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join('');
  drawTarget(); drawOptic();
}
function setMags() {
  const o = cur().optic; if (!o.mags.includes(S.mag)) S.mag = o.mags[0];
  $('#zoom').innerHTML = o.mags.length > 1 ? o.mags.map(m => `<button data-mag="${m}" aria-pressed="${m === S.mag}">${m}x</button>`).join('') : '';
}

// ---------- compare view ----------
const SORTS = [['total', 'Price', usd, 0], ['moa', 'Accuracy', v => one(v) + ' MOA', 0], ['hold', '8-inch circle', v => Math.round(v) + (v >= D.cap ? '+' : '') + ' yd', 1], ['eff', 'Effective distance', v => Math.round(v) + ' yd', 1], ['lb', 'Weight', v => one(v) + ' lb', 0], ['len', 'Length', v => one(v) + ' in', 0]];
const budgetOf = Object.fromEntries(D.budget.map(r => [r.build, r.label]));
function drawCompare() {
  const [k, , show, desc] = SORTS.find(s => s[0] === S.sort), val = b => k === 'total' ? b.total : b.stats[k], top = Math.max(...D.builds.map(val));
  $('#sorts').innerHTML = SORTS.map(s => `<button data-sort="${s[0]}" aria-pressed="${s[0] === k}">${s[1]}</button>`).join('');
  $('#bars').innerHTML = [...D.builds].sort((a, b) => (val(a) - val(b)) * (desc ? -1 : 1)).map(b => `<button class="bar" data-build="${b.id}" data-view="build"><b>${esc(budgetOf[b.id] ?? b.short)}${budgetOf[b.id] && budgetOf[b.id] !== b.short ? `<small>${esc(b.short)}</small>` : ''}</b><span class="thumb"><img src="${b.img.r.raster}" alt="" style="width:${100 * b.stats.len / maxLen}%"></span><span class="meter" style="--v:${100 * val(b) / top}%"><i></i></span><span class="val">${show(val(b))}</span></button>`).join('');
  const tight = innerWidth <= 820, W = tight ? Math.max(260, $('#curve').clientWidth) : 1000, H = tight ? 280 : 330, L = tight ? 44 : 60, R = tight ? 48 : 222, T = 22, B = 34, X = y => L + (W - L - R) * y / MAX_YD, lo = 1200, hi = 2800, Y = v => T + (H - T - B) * (hi - v) / (hi - lo), lines = {};
  D.builds.forEach(b => (lines[b.stats.mv] ??= []).push(b));
  const keys = Object.keys(lines).map(Number).sort((a, b) => b - a), n = MAX_YD / D.step, who = mv => lines[mv].map(b => b.short).join(', '); let last = -99;
  let s = `<text x="${L - 8}" y="10" text-anchor="end">fps</text>` + [1200, 1600, 2000, 2400, 2800].map(v => `<path d="M${L} ${Y(v)}H${W - R}" stroke="#232627"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('') + (tight ? [0, 200, 400, 600] : [0, 100, 200, 300, 400, 500, 600]).map(v => `<text x="${X(v)}" y="${H - 10}" text-anchor="middle">${v}${v ? '' : ' yd'}</text>`).join('');
  keys.forEach(mv => { const r = lines[mv][0].traj, on = lines[mv].some(b => b.id === S.id), end = Y(r[n][0]); last = Math.max(end, last + 17);
    s += `<path d="${r.slice(0, n + 1).map((p, j) => (j ? 'L' : 'M') + X(j * D.step).toFixed(1) + ' ' + Y(p[0]).toFixed(1)).join('')}" fill="none" stroke="${on ? '#fff' : '#7c8588'}" stroke-width="${on ? 3 : 1.4}"/><text x="${W - R + (tight ? 6 : 12)}" y="${last + 4}" style="fill:${on ? '#fff' : '#9aa1a4'}">${esc(lines[mv][0].stats.barrel)}″${tight ? '' : ' ' + esc(who(mv))}</text>`; });
  $('#curve').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="77 grain OTM speed in feet per second from 0 to 600 yards for each barrel length">${s}</svg>` + (tight ? `<ul class="key">${keys.map(mv => `<li><b>${esc(lines[mv][0].stats.barrel)}″</b> ${esc(who(mv))}</li>`).join('')}</ul>` : '');
}

// ---------- state ----------
function show(o = {}, keepHash) {
  const before = {...S}; Object.assign(S, o);
  if (S.id !== before.id) { setMags(); held = null; }
  document.body.dataset.phosphor = S.look; document.body.dataset.view = S.view;
  $$('.phosphor button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.phosphor === S.look)));
  $$('.views button').forEach(b => { const on = b.dataset.view === S.view; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  ['build', 'range', 'compare'].forEach(v => { $('#view-' + v).hidden = v !== S.view; });
  $$('.rung').forEach(b => b.dataset.build === S.id ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
  ({build: drawBuild, range: drawRange, compare: drawCompare})[S.view]();
  document.title = `${cur().name} · Pico’s AR15 Bible`;
  if (!keepHash) history.replaceState(null, '', '#' + S.id + (S.view === 'build' ? '' : '/' + S.view));
}
function fromHash() {
  const [id, view] = location.hash.slice(1).split('/');
  show({id: byId[id] ? id : S.id, view: ['range', 'compare'].includes(view) ? view : 'build'}, true);
}
function pick(slot, e) { held = slot; spot = [e.clientX, e.clientY]; light(slot); $(`.part[data-slot="${slot}"]`).scrollIntoView({block: 'nearest', behavior: still.matches ? 'auto' : 'smooth'}); }
const parked = e => spot && 'clientX' in e && Math.abs(e.clientX - spot[0]) < 2 && Math.abs(e.clientY - spot[1]) < 2;
document.addEventListener('click', e => {
  const box = e.target.closest('#gun-box');
  if (box && e.detail) { // a finger is bigger than a marker: take the nearest one within reach
    const near = $$('.pin').map(p => { const r = p.getBoundingClientRect(); return [Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY), p.dataset.slot]; }).sort((a, b) => a[0] - b[0])[0];
    if (near && near[0] < 32) pick(near[1], e); return;
  }
  const t = e.target.closest('button'); if (!t) { if (e.target.closest('.brand')) { e.preventDefault(); show({id: D.first, view: 'build'}); } return; }
  const d = t.dataset;
  if (d.build) { show({id: d.build, view: d.view || (S.view === 'compare' ? 'build' : S.view)}); if (d.view) scrollTo(0, 0); }
  else if (d.phosphor) show({look: d.phosphor});
  else if (d.view) { show({view: d.view}); scrollTo(0, 0); }
  else if (d.mag) { S.mag = +d.mag; setMags(); drawOptic(); $(`[data-mag="${S.mag}"]`).focus(); }
  else if (d.sort) { S.sort = d.sort; drawCompare(); $(`[data-sort="${S.sort}"]`).focus(); }
  else if (t.id === 'flip') { S.side = S.side === 'r' ? 'l' : 'r'; drawGun(); }
  else if (d.slot) pick(d.slot, e);
  else if (d.why) { S.why = S.why === d.why ? '' : d.why; $$('.stat').forEach(b => { const on = b.dataset.why === S.why; b.setAttribute('aria-expanded', String(on)); $('#why-' + b.dataset.why).hidden = !on; }); }
});
for (const [on, off] of [['pointerover', 'pointerout'], ['focusin', 'focusout']]) {
  document.addEventListener(on, e => { if (parked(e)) return; const x = e.target.closest?.('.part,.pin'); if (x) { held = null; light(x.dataset.slot); } });
  document.addEventListener(off, e => { if (!parked(e) && e.target.closest?.('.part,.pin')) light(held); });
}
$('#distance').addEventListener('input', e => { S.yd = +e.target.value; drawRange(); });
document.addEventListener('keydown', e => {
  const r = e.target.closest?.('.rungs'), v = e.target.closest?.('.views');
  if (r && /^Arrow(Up|Down|Left|Right)$/.test(e.key)) { e.preventDefault(); const l = $$('.rung'), i = l.indexOf(e.target) + (/Down|Right/.test(e.key) ? 1 : -1), n = l[(i + l.length) % l.length]; n.focus(); show({id: n.dataset.build, view: S.view === 'compare' ? 'build' : S.view}); }
  if (v && /^Arrow(Left|Right)$/.test(e.key)) { const l = $$('.views button'), n = l[(l.indexOf(e.target) + (e.key === 'ArrowRight' ? 1 : l.length - 1)) % l.length]; show({view: n.dataset.view}); n.focus(); }
});
let wait; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (S.view === 'build') { sizeGun(); decode(cur().img[S.side].ascii); } else if (S.view === 'compare') drawCompare(); }, 160); });
// When a graphics driver resets, Chrome covers each canvas with a white box and forgets what was drawn. Hide it, then draw it again.
['glyphs', 'target', 'optic'].forEach(id => {
  const c = $('#' + id); c.addEventListener('contextlost', () => { c.style.visibility = 'hidden'; if (id === 'glyphs') { cancelAnimationFrame(raf); $('#gun-img').style.clipPath = ''; $('#gun-img').style.opacity = 1; } });
  c.addEventListener('contextrestored', () => { c.style.visibility = ''; if (S.view === 'range') drawRange(); else if (S.view === 'build' && id === 'glyphs') decode(cur().img[S.side].ascii); });
});
addEventListener('hashchange', fromHash);
$('.skip').addEventListener('click', e => { e.preventDefault(); $('#build').focus(); scrollTo(0, 0); });
$('#ticks').innerHTML = [25, 100, 200, 300, 400, 500, 600].map(v => `<span style="left:calc(8px + (100% - 16px) * ${(v - MIN_YD) / (MAX_YD - MIN_YD)})">${v}</span>`).join('');
$('#foot').textContent = D.foot;
setMags(); (document.fonts ? document.fonts.load('500 12px "Geist Mono"') : Promise.resolve()).finally(fromHash);
})();
