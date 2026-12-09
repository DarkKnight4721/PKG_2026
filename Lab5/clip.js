'use strict';
// ===== Алгоритмы отсечения (ЛР5, вариант 1). Все сравнения — через EPS = 1e-7 =====
const EPS = 1e-7;
// Битовая маска положения точки: 1 — левее, 2 — правее, 4 — ниже, 8 — выше окна
const code = (x, y, w) => (x < w.xmin - EPS ? 1 : 0) | (x > w.xmax + EPS ? 2 : 0) | (y < w.ymin - EPS ? 4 : 0) | (y > w.ymax + EPS ? 8 : 0);
const inside = (x, y, w) => code(x, y, w) === 0;

// AABB-префильтр на битовых масках: если два угла габарита отрезка лежат вне окна с одной стороны — отброс
function aabbReject(x1, y1, x2, y2, w) {
  return (code(Math.min(x1, x2), Math.min(y1, y2), w) & code(Math.max(x1, x2), Math.max(y1, y2), w)) !== 0;
}

// Сазерленд–Коэн (структурный): пересечения через явное уравнение прямой y = y1 + k(x - x1), x = x1 + (y - y1)/k
function cohenSutherland(s, w, st) {
  let [x1, y1, x2, y2] = s, c1 = code(x1, y1, w), c2 = code(x2, y2, w);
  const vert = Math.abs(x2 - x1) < EPS;
  let k = 0;
  if (!vert) { k = (y2 - y1) / (x2 - x1); st.div++; }
  for (let i = 0; i < 8; i++) {
    if (!(c1 | c2)) return [x1, y1, x2, y2];   // целиком внутри
    if (c1 & c2) return null;                  // целиком снаружи
    const c = c1 || c2;
    let x, y;
    if (c & 1) { x = w.xmin; y = y1 + k * (x - x1); st.mul++; }
    else if (c & 2) { x = w.xmax; y = y1 + k * (x - x1); st.mul++; }
    else if (c & 4) { y = w.ymin; x = vert ? x1 : x1 + (y - y1) / k; if (!vert) st.div++; }
    else { y = w.ymax; x = vert ? x1 : x1 + (y - y1) / k; if (!vert) st.div++; }
    if (c === c1) { x1 = x; y1 = y; c1 = code(x1, y1, w); } else { x2 = x; y2 = y; c2 = code(x2, y2, w); }
  }
  return null;
}

// Лианг–Барски (параметрический): P(t) = P1 + t·(P2 - P1), t ∈ [t0, t1]
function liangBarsky(s, w, st) {
  const x1 = s[0], y1 = s[1], dx = s[2] - x1, dy = s[3] - y1;
  const p = [-dx, dx, -dy, dy], q = [x1 - w.xmin, w.xmax - x1, y1 - w.ymin, w.ymax - y1];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < EPS) { if (q[i] < -EPS) return null; continue; } // параллельно границе
    const r = q[i] / p[i]; st.div++;
    if (p[i] < 0) { if (r > t1 + EPS) return null; if (r > t0) t0 = r; }
    else { if (r < t0 - EPS) return null; if (r < t1) t1 = r; }
  }
  if (t0 > t1 + EPS) return null;
  st.mul += 4;
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
}

// ===== Многоугольники =====
const area = P => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + (a[0] * b[1] - b[0] * a[1]); }, 0) / 2;

function isect(a, b, [ax, v]) {
  const i = ax === 'x' ? 0 : 1, j = 1 - i, d = b[i] - a[i];
  if (Math.abs(d) < EPS) return a;
  const t = (v - a[i]) / d, r = [0, 0]; r[i] = v; r[j] = a[j] + t * (b[j] - a[j]); return r;
}
// Сазерленд–Ходжман: только выпуклые многоугольники (базовый вариант 1)
function sutherlandHodgman(P, w) {
  const E = [p => p[0] >= w.xmin - EPS, p => p[0] <= w.xmax + EPS, p => p[1] >= w.ymin - EPS, p => p[1] <= w.ymax + EPS];
  const B = [['x', w.xmin], ['x', w.xmax], ['y', w.ymin], ['y', w.ymax]];
  let out = P;
  for (let e = 0; e < 4 && out.length; e++) {
    const inp = out; out = [];
    for (let i = 0; i < inp.length; i++) {
      const a = inp[(i + inp.length - 1) % inp.length], b = inp[i], ia = E[e](a), ib = E[e](b);
      if (ib) { if (!ia) out.push(isect(a, b, B[e])); out.push(b); } else if (ia) out.push(isect(a, b, B[e]));
    }
  }
  return out.length >= 3 ? [out] : [];
}

function segInt(a, b, c, d) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx;
  if (Math.abs(den) < EPS) return null;
  const qx = c[0] - a[0], qy = c[1] - a[1];
  const t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
  return t >= -EPS && t < 1 - EPS && u >= -EPS && u <= 1 + EPS ? { t: Math.max(0, t), u: Math.min(1, Math.max(0, u)), x: a[0] + t * rx, y: a[1] + t * ry } : null;
}
function pip(P, x, y) { // чётно-нечётное правило
  let r = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++)
    if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) r = !r;
  return r;
}

// Уайлер–Атертон: произвольный (в т.ч. вогнутый) простой многоугольник против окна.
// Возвращает массив контуров: многоугольник может распасться на несколько частей.
function weilerAtherton(poly, w) {
  if (area(poly) < 0) poly = poly.slice().reverse();               // обход против часовой
  const W = [[w.xmin, w.ymin], [w.xmax, w.ymin], [w.xmax, w.ymax], [w.xmin, w.ymax]];
  const Sn = [], Wl = W.map(p => [{ x: p[0], y: p[1], u: 0 }]);
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], hits = [];
    Sn.push({ x: a[0], y: a[1] });
    for (let j = 0; j < 4; j++) { const h = segInt(a, b, W[j], W[(j + 1) % 4]); if (h) hits.push({ ...h, j }); }
    hits.sort((p, q) => p.t - q.t);
    for (let k = 0; k < hits.length; k++) {
      const h = hits[k];
      if (k && Math.abs(h.t - hits[k - 1].t) < EPS) continue;          // ребро через вершину окна: одна точка, а не две
      const sn = { x: h.x, y: h.y, I: true }, wn = { x: h.x, y: h.y, I: true, u: h.u };
      sn.pair = wn; wn.pair = sn; Sn.push(sn); Wl[h.j].push(wn);
    }
  });
  const Wn = [];
  Wl.forEach(l => { l.sort((p, q) => p.u - q.u); Wn.push(...l); });
  Sn.forEach((n, i) => n.nS = Sn[(i + 1) % Sn.length]);
  Wn.forEach((n, i) => n.nW = Wn[(i + 1) % Wn.length]);
  const X = Sn.filter(n => n.I);
  if (!X.length) {                                                     // граница окна не пересекается
    if (poly.every(p => inside(p[0], p[1], w))) return [poly];
    if (pip(poly, W[0][0] + EPS, W[0][1] + EPS) && pip(poly, W[2][0] - EPS, W[2][1] - EPS)) return [W];
    return [];
  }
  for (const n of X) {                                                 // вход/выход по середине следующего участка
    let m = n.nS; while (Math.hypot(m.x - n.x, m.y - n.y) < EPS && m !== n) m = m.nS;
    n.entry = inside((n.x + m.x) / 2, (n.y + m.y) / 2, w) && !(Math.abs(m.x - n.x) < EPS && Math.abs(m.y - n.y) < EPS);
  }
  const res = [], pt = n => [n.x, n.y];
  for (const s0 of X) {
    if (!s0.entry || s0.vis) continue;
    const ring = [pt(s0)]; let n = s0; s0.vis = true;
    for (let g = 0; g < 1e5; g++) {
      n = n.nS; while (!n.I) { ring.push(pt(n)); n = n.nS; }          // идём по многоугольнику до выхода
      ring.push(pt(n)); n.vis = true;
      n = n.pair.nW; while (!n.I) { ring.push(pt(n)); n = n.nW; }     // идём по границе окна до следующей точки
      ring.push(pt(n)); n = n.pair;
      if (n === s0) break; n.vis = true;
    }
    if (Math.abs(area(ring)) > EPS) res.push(ring);
  }
  return res;
}

// ===== Квадродерево для отрезков (Float64Array [x1,y1,x2,y2,...]) =====
class Quadtree {
  constructor(data, depth, b) { this.d = data; this.D = depth; this.root = this.mk(b[0], b[1], b[2], b[3]); for (let i = 0; i < data.length / 4; i++) this.ins(i); }
  mk(a, b, c, d) { return { a, b, c, d, it: [], k: null }; }
  ins(i) { // отрезок лежит в самом глубоком узле, целиком содержащем его габарит
    const d = this.d, o = 4 * i, x0 = Math.min(d[o], d[o + 2]), x1 = Math.max(d[o], d[o + 2]), y0 = Math.min(d[o + 1], d[o + 3]), y1 = Math.max(d[o + 1], d[o + 3]);
    let n = this.root;
    for (let L = 0; L < this.D; L++) {
      const mx = (n.a + n.c) / 2, my = (n.b + n.d) / 2;
      const qx = x1 <= mx ? 0 : x0 >= mx ? 1 : -1, qy = y1 <= my ? 0 : y0 >= my ? 1 : -1;
      if (qx < 0 || qy < 0) break;
      if (!n.k) n.k = [null, null, null, null];
      const q = qy * 2 + qx;
      if (!n.k[q]) n.k[q] = this.mk(qx ? mx : n.a, qy ? my : n.b, qx ? n.c : mx, qy ? n.d : my);
      n = n.k[q];
    }
    n.it.push(i);
  }
  // out: массив видимых частей; st.tested — сколько отрезков дошло до точного отсечения
  query(w, out, st, n = this.root, all = false) {
    if (n.c < w.xmin || n.a > w.xmax || n.d < w.ymin || n.b > w.ymax) return;   // узел вне окна — целый кластер отброшен
    all = all || (n.a >= w.xmin && n.c <= w.xmax && n.b >= w.ymin && n.d <= w.ymax); // узел целиком в окне — принимаем без отсечения
    const d = this.d;
    for (const i of n.it) {
      const o = 4 * i;
      if (all) { out.push([d[o], d[o + 1], d[o + 2], d[o + 3]]); continue; }
      if (aabbReject(d[o], d[o + 1], d[o + 2], d[o + 3], w)) continue;
      st.tested++;
      const r = liangBarsky([d[o], d[o + 1], d[o + 2], d[o + 3]], w, st); if (r) out.push(r);
    }
    if (n.k) for (const c of n.k) if (c) this.query(w, out, st, c, all);
  }
}
