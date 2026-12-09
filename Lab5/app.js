'use strict';
const $ = id => document.getElementById(id);
const cv = $('cv'), g = cv.getContext('2d');
const S = { mode: 'seg', segs: [], poly: [], win: { xmin: -4, ymin: -3, xmax: 4, ymax: 3 }, v: { ox: 0, oy: 0, s: 40 }, big: null, drag: null, bigRes: [] };
let W = 0, H = 0, dirty = true;
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

const TESTS = {
  'Общие: внутри, снаружи, пересечение': [[-1, -1, 2, 1], [-6, 1, 2, 6], [-6, 5, 6, 5], [1, -6, 1, 6], [-7, 0, 7, 0]],
  '★ Отрезки на границе окна': [[-4, 3, 4, 3], [-4, -3, -4, 3], [-4, -3, 4, -3], [4, -3, 4, 3], [-2, 3, 6, 3]],
  '★ Нулевая длина в вершинах окна': [[4, 3, 4, 3], [-4, -3, -4, -3], [4, -3, 4, -3], [-4, 3, -4, 3], [4.1, 3, 4.1, 3]],
  '★ Через вершины окна': [[-8, -6, 8, 6], [-8, 6, 8, -6], [-4, -9, -4, 9]],
};
const PTESTS = {
  'Выпуклый': [[-6, -1], [0, -5], [6, -1], [3, 5], [-3, 5]],
  'Вогнутый, распад на 2 части': [[-6, 6], [6, 6], [6, -6], [3, -6], [3, 4], [-3, 4], [-3, -6], [-6, -6]],
  '★ Рёбра через вершины окна': [[-8, -6], [8, 6], [-8, 6]],
  'Окно внутри многоугольника': [[-9, -9], [9, -9], [9, 9], [-9, 9]],
};
for (const k in TESTS) $('tests').add(new Option(k, k));
for (const k in PTESTS) $('ptests').add(new Option(k, k));

// ---------- ввод/вывод ----------
const fmtSegs = () => `${S.segs.length}\n` + S.segs.map(s => s.map(round).join(' ')).join('\n') + `\n${[S.win.xmin, S.win.ymin, S.win.xmax, S.win.ymax].map(round).join(' ')}`;
const round = v => Math.round(v * 100) / 100;
function parseSegs(txt) { // формат: n, n строк по 4 числа, строка окна
  const a = txt.trim().split(/\s+/).map(Number);
  if (a.some(isNaN) || a.length < 1) throw 0;
  const n = a[0]; if (a.length !== 1 + 4 * n + 4) throw 0;
  const segs = []; for (let i = 0; i < n; i++) segs.push(a.slice(1 + 4 * i, 5 + 4 * i));
  const [x1, y1, x2, y2] = a.slice(1 + 4 * n);
  return { segs, win: { xmin: Math.min(x1, x2), ymin: Math.min(y1, y2), xmax: Math.max(x1, x2), ymax: Math.max(y1, y2) } };
}
const syncText = () => { $('tSeg').value = fmtSegs(); $('tPoly').value = S.poly.map(p => p.map(round).join(' ')).join('\n'); };
function applySegs() { try { const r = parseSegs($('tSeg').value); S.segs = r.segs; S.win = r.win; dirty = true; } catch { alert('Неверный формат: n, затем n строк "x1 y1 x2 y2", затем строка окна "xmin ymin xmax ymax".'); } }
$('aSeg').onclick = applySegs;
$('aPoly').onclick = () => { S.poly = $('tPoly').value.trim().split('\n').map(l => l.trim().split(/\s+/).map(Number)).filter(p => p.length === 2 && !p.some(isNaN)); dirty = true; };
$('file').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { $('tSeg').value = t; applySegs(); }); };
$('tests').onchange = e => { if (!TESTS[e.target.value]) return; S.win = { xmin: -4, ymin: -3, xmax: 4, ymax: 3 }; S.segs = TESTS[e.target.value].map(s => s.slice()); syncText(); dirty = true; };
$('ptests').onchange = e => { if (!PTESTS[e.target.value]) return; S.win = { xmin: -4, ymin: -3, xmax: 4, ymax: 3 }; S.poly = PTESTS[e.target.value].map(p => p.slice()); syncText(); dirty = true; };
$('rnd').onclick = () => { S.segs = Array.from({ length: 12 }, () => [rr(8), rr(6), rr(8), rr(6)]); syncText(); dirty = true; };
const rr = m => Math.round((Math.random() * 2 - 1) * m * 10) / 10;
$('algo').onchange = $('palgo').onchange = () => dirty = true;

function setMode(m) {
  S.mode = m;
  [['mSeg', 'seg', 'pSeg'], ['mPoly', 'poly', 'pPoly'], ['mBig', 'big', 'pBig']].forEach(([b, k, p]) => { $(b).classList.toggle('on', k === m); $(p).hidden = k !== m; });
  if (m === 'big') S.win = { xmin: -150, ymin: -100, xmax: 150, ymax: 100 };
  else if (S.win.xmax - S.win.xmin > 50) S.win = { xmin: -4, ymin: -3, xmax: 4, ymax: 3 };
  fit(); syncText(); dirty = true;
}
$('mSeg').onclick = () => setMode('seg'); $('mPoly').onclick = () => setMode('poly'); $('mBig').onclick = () => setMode('big');

// ---------- вид ----------
const toS = (x, y) => [S.v.ox + x * S.v.s, S.v.oy - y * S.v.s];
const toW = (px, py) => [(px - S.v.ox) / S.v.s, (S.v.oy - py) / S.v.s];
function fit() { const ext = S.mode === 'big' ? 1100 : 10; S.v.s = Math.min(W, H) / (2 * ext) * (S.mode === 'big' ? 1 : 0.9); S.v.ox = W / 2; S.v.oy = H / 2; dirty = true; }
$('fit').onclick = fit;
function resize() { const d = devicePixelRatio || 1; W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); fit(); }
addEventListener('resize', resize);

// ---------- отсечение ----------
function runSegs() {
  const a = { mul: 0, div: 0 }, b = { mul: 0, div: 0 }, ra = [], rb = [];
  for (const s of S.segs) { const r = cohenSutherland(s, S.win, a); if (r) ra.push(r); const q = liangBarsky(s, S.win, b); if (q) rb.push(q); }
  $('stats').innerHTML = `<tr><td>Сазерленд–Коэн</td><td>${a.mul}</td><td>${a.div}</td><td>${ra.length}</td></tr><tr><td>Лианг–Барски</td><td>${b.mul}</td><td>${b.div}</td><td>${rb.length}</td></tr>`;
  return $('algo').value === 'cs' ? ra : rb;
}

// ---------- рисование ----------
function grid() {
  const nice = r => { const p = Math.pow(10, Math.floor(Math.log10(r))), m = r / p; return (m < 2 ? 1 : m < 5 ? 2 : 5) * p; };
  const st = nice(70 / S.v.s), [x0, y1] = toW(0, 0), [x1, y0] = toW(W, H);
  g.lineWidth = 1; g.font = '11px ' + css('--font'); g.fillStyle = css('--mute');
  for (let x = Math.ceil(x0 / st) * st; x <= x1; x += st) { const [px] = toS(x, 0); g.strokeStyle = css('--line'); g.beginPath(); g.moveTo(px, 0); g.lineTo(px, H); g.stroke(); g.fillText(+x.toFixed(6), px + 2, Math.min(H - 4, Math.max(12, S.v.oy + 12))); }
  for (let y = Math.ceil(y0 / st) * st; y <= y1; y += st) { const [, py] = toS(0, y); g.strokeStyle = css('--line'); g.beginPath(); g.moveTo(0, py); g.lineTo(W, py); g.stroke(); g.fillText(+y.toFixed(6), Math.max(2, Math.min(W - 40, S.v.ox + 4)), py - 2); }
  g.strokeStyle = css('--mute'); g.lineWidth = 1.5; g.beginPath(); g.moveTo(S.v.ox, 0); g.lineTo(S.v.ox, H); g.moveTo(0, S.v.oy); g.lineTo(W, S.v.oy); g.stroke();
}
function path(P) { g.beginPath(); P.forEach((p, i) => { const [x, y] = toS(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); }
function dot(x, y, c) { const [px, py] = toS(x, y); g.fillStyle = c; g.beginPath(); g.arc(px, py, 4, 0, 7); g.fill(); }
function draw() {
  g.clearRect(0, 0, W, H); g.fillStyle = css('--bg'); g.fillRect(0, 0, W, H); grid();
  const w = S.win, [wx, wy] = toS(w.xmin, w.ymax), win = css('--win'), src = css('--src'), vis = css('--vis');
  let hud = '';
  if (S.mode === 'big') {
    g.fillStyle = win + '22'; g.fillRect(wx, wy, (w.xmax - w.xmin) * S.v.s, (w.ymax - w.ymin) * S.v.s);
    if (S.big) {
      const out = [], st = { mul: 0, div: 0, tested: 0 }, t = performance.now();
      S.big.query(w, out, st); const ms = performance.now() - t;
      g.strokeStyle = vis; g.lineWidth = 1; g.beginPath(); for (const s of out) { const [a, b] = toS(s[0], s[1]), [c, d] = toS(s[2], s[3]); g.moveTo(a, b); g.lineTo(c, d); } g.stroke();
      hud = `видимых: ${out.length} · до точного отсечения дошло: ${st.tested} из ${S.big.d.length / 4} · запрос: ${ms.toFixed(2)} мс (${ms < 16.6 ? '≥60' : Math.round(1000 / ms)} FPS)`;
    }
  } else {
    g.fillStyle = win + '1f'; g.fillRect(wx, wy, (w.xmax - w.xmin) * S.v.s, (w.ymax - w.ymin) * S.v.s);
    if (S.mode === 'seg') {
      g.lineWidth = 1.5; g.strokeStyle = src; g.beginPath(); for (const s of S.segs) { const [a, b] = toS(s[0], s[1]), [c, d] = toS(s[2], s[3]); g.moveTo(a, b); g.lineTo(c, d); } g.stroke();
      const res = runSegs(); g.strokeStyle = vis; g.lineWidth = 3.5; g.lineCap = 'round'; g.beginPath();
      for (const s of res) { const [a, b] = toS(s[0], s[1]), [c, d] = toS(s[2], s[3]); g.moveTo(a, b); g.lineTo(c, d); } g.stroke();
      for (const s of S.segs) { dot(s[0], s[1], src); dot(s[2], s[3], src); }
    } else if (S.poly.length > 2) {
      g.setLineDash([6, 4]); g.strokeStyle = src; g.lineWidth = 1.5; path(S.poly); g.stroke(); g.setLineDash([]);
      const rings = $('palgo').value === 'wa' ? weilerAtherton(S.poly, w) : sutherlandHodgman(S.poly, w);
      g.fillStyle = vis + '55'; g.strokeStyle = vis; g.lineWidth = 3; g.beginPath(); for (const r of rings) { r.forEach((p, i) => { const [x, y] = toS(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); }
      g.fill('evenodd'); g.stroke(); S.poly.forEach(p => dot(p[0], p[1], src));
      $('pinfo').textContent = `Частей на выходе: ${rings.length}` + (rings.length ? ', вершин: ' + rings.map(r => r.length).join(' + ') : '');
    } else S.poly.forEach(p => dot(p[0], p[1], src));
  }
  g.strokeStyle = win; g.lineWidth = 2; g.strokeRect(wx, wy, (w.xmax - w.xmin) * S.v.s, (w.ymax - w.ymin) * S.v.s);
  [[w.xmin, w.ymin], [w.xmax, w.ymin], [w.xmax, w.ymax], [w.xmin, w.ymax]].forEach(p => dot(p[0], p[1], win));
  $('hud').textContent = hud || `окно: (${round(w.xmin)}; ${round(w.ymin)}) – (${round(w.xmax)}; ${round(w.ymax)})`;
}
(function loop() { if (dirty) { dirty = false; draw(); } requestAnimationFrame(loop); })();

// ---------- мышь ----------
const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function pick(px, py) {
  const near = (x, y) => { const [a, b] = toS(x, y); return Math.hypot(a - px, b - py) < 10; }, w = S.win;
  for (const [cx, cy] of [['xmin', 'ymin'], ['xmax', 'ymin'], ['xmax', 'ymax'], ['xmin', 'ymax']]) if (near(w[cx], w[cy])) return { t: 'corner', cx, cy };
  if (S.mode === 'seg') for (const s of S.segs) for (const k of [0, 2]) if (near(s[k], s[k + 1])) return { t: 'pt', p: s, k };
  if (S.mode === 'poly') for (const p of S.poly) if (near(p[0], p[1])) return { t: 'pt', p, k: 0 };
  const [x, y] = toW(px, py); if (x >= w.xmin && x <= w.xmax && y >= w.ymin && y <= w.ymax) return { t: 'win', x, y, w: { ...w } };
  return { t: 'pan', px, py, ox: S.v.ox, oy: S.v.oy };
}
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); const [px, py] = pos(e); S.drag = pick(px, py); };
cv.onpointermove = e => {
  const d = S.drag; if (!d) return; const [px, py] = pos(e), [x, y] = toW(px, py), w = S.win;
  if (d.t === 'pan') { S.v.ox = d.ox + px - d.px; S.v.oy = d.oy + py - d.py; }
  else if (d.t === 'win') { const dx = x - d.x, dy = y - d.y; w.xmin = d.w.xmin + dx; w.xmax = d.w.xmax + dx; w.ymin = d.w.ymin + dy; w.ymax = d.w.ymax + dy; }
  else if (d.t === 'corner') { w[d.cx] = x; w[d.cy] = y; // при «переходе» угла через противоположный меняем роли сторон
    if (w.xmin > w.xmax) { [w.xmin, w.xmax] = [w.xmax, w.xmin]; d.cx = d.cx === 'xmin' ? 'xmax' : 'xmin'; }
    if (w.ymin > w.ymax) { [w.ymin, w.ymax] = [w.ymax, w.ymin]; d.cy = d.cy === 'ymin' ? 'ymax' : 'ymin'; } }
  else if (d.t === 'pt') { d.p[d.k] = x; d.p[d.k + 1] = y; }
  dirty = true;
};
cv.onpointerup = () => { S.drag = null; if (S.mode !== 'big') syncText(); };
cv.ondblclick = e => { if (S.mode !== 'poly') return; S.poly.push(toW(...pos(e))); syncText(); dirty = true; };
cv.onwheel = e => { e.preventDefault(); const [px, py] = pos(e), [x, y] = toW(px, py), k = e.deltaY < 0 ? 1.15 : 1 / 1.15; S.v.s *= k; S.v.ox = px - x * S.v.s; S.v.oy = py + y * S.v.s; dirty = true; };

// ---------- большие данные ----------
function genData(n, ext = 1000, maxLen = 40) {
  const d = new Float64Array(4 * n), cl = v => Math.max(-ext, Math.min(ext, v));
  for (let i = 0; i < n; i++) { const x = (Math.random() * 2 - 1) * ext, y = (Math.random() * 2 - 1) * ext, a = Math.random() * 6.283, l = Math.random() * maxLen;
    d[4 * i] = x; d[4 * i + 1] = y; d[4 * i + 2] = cl(x + l * Math.cos(a)); d[4 * i + 3] = cl(y + l * Math.sin(a)); }
  return d;
}
$('build').onclick = () => {
  const n = +$('bn').value, D = +$('bd').value; $('binfo').textContent = 'Строю…';
  setTimeout(() => { const d = genData(n), t = performance.now(); S.big = new Quadtree(d, D, [-1000, -1000, 1000, 1000]); $('binfo').textContent = `${n} отрезков, глубина ${D}, построение ${(performance.now() - t).toFixed(0)} мс`; dirty = true; }, 20);
};
$('bench').onclick = async () => {
  const N = +$('bn').value, rows = ['N,depth,quadtree_ms,brute_ms'], Q = 100, wins = Array.from({ length: Q }, () => { const x = rr(800), y = rr(800); return { xmin: x, ymin: y, xmax: x + 300, ymax: y + 200 }; });
  for (const n of [N / 10, N / 4, N / 2, N].map(Math.round)) {
    const d = genData(n); let t = performance.now(); const st0 = { mul: 0, div: 0, tested: 0 }, tmp = [];
    for (const w of wins) for (let i = 0; i < n; i++) { const o = 4 * i; if (aabbReject(d[o], d[o + 1], d[o + 2], d[o + 3], w)) continue; const r = liangBarsky([d[o], d[o + 1], d[o + 2], d[o + 3]], w, st0); if (r) tmp.push(r); }
    const brute = (performance.now() - t) / Q;
    for (const D of [1, 2, 4, 6, 8, 10, 12]) {
      const tr = new Quadtree(d, D, [-1000, -1000, 1000, 1000]); t = performance.now();
      for (const w of wins) tr.query(w, [], { mul: 0, div: 0, tested: 0 });
      rows.push(`${n},${D},${((performance.now() - t) / Q).toFixed(4)},${brute.toFixed(4)}`);
      $('bout').value = rows.join('\n'); $('binfo').textContent = `Замеры: ${rows.length - 1} строк…`; await new Promise(r => setTimeout(r, 0));
    }
  }
  $('binfo').textContent = 'Замеры готовы — CSV ниже (для графиков в отчёте).';
};

S.segs = TESTS['★ Отрезки на границе окна'].concat(TESTS['Общие: внутри, снаружи, пересечение']).map(s => s.slice());
S.poly = PTESTS['Вогнутый, распад на 2 части'].map(p => p.slice());
syncText(); resize();
