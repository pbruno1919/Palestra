/*
 * anim.js — animazioni originali degli esercizi.
 * Figura geometrica nello stile dei pittogrammi dell'app: le articolazioni sono
 * calcolate da angoli (cinematica diretta), così le proporzioni restano costanti.
 * Convenzione angoli: 0 = su, 90 = avanti (destra), 180 = giù, 270 = indietro.
 */
(function (root) {
  'use strict';
  const LEN = { torso: 30, ua: 17, fa: 15, th: 21, sh: 21, ft: 7, neck: 9 };
  const COL = { navy: '#0B1F4B', red: '#E4002B', orange: '#FF6A00', yellow: '#FFC20E', pink: '#FF2E7E' };
  const rad = a => a * Math.PI / 180;
  const dir = a => [Math.sin(rad(a)), -Math.cos(rad(a))];
  const add = (p, a, l, sx) => [p[0] + dir(a)[0] * l * (sx == null ? 1 : sx), p[1] + dir(a)[1] * l];
  const sub = (p, a, l) => [p[0] - dir(a)[0] * l, p[1] - dir(a)[1] * l];

  // ---------- Cinematica ----------
  function solveSide(P) {
    const J = {};
    const t = P.t || 0;
    if (P.root === 'foot') {
      J.A = P.foot; J.K = sub(J.A, P.sh, LEN.sh); J.H = sub(J.K, P.th, LEN.th); J.S = add(J.H, t, LEN.torso);
    } else if (P.root === 'hand') {
      J.W = P.hand; J.E = sub(J.W, P.fa, LEN.fa); J.S = sub(J.E, P.ua, LEN.ua); J.H = sub(J.S, t, LEN.torso);
      J.K = add(J.H, P.th, LEN.th); J.A = add(J.K, P.sh, LEN.sh);
    } else {
      J.H = P.hip; J.S = add(J.H, t, LEN.torso); J.K = add(J.H, P.th, LEN.th); J.A = add(J.K, P.sh, LEN.sh);
    }
    if (!J.E) { J.E = add(J.S, P.ua, LEN.ua); J.W = add(J.E, P.fa, LEN.fa); }
    J.T = add(J.A, P.ft == null ? 90 : P.ft, LEN.ft);
    J.HD = add(J.S, P.hd == null ? t : P.hd, LEN.neck);
    // arti lontani (più chiari)
    J.E2 = add(J.S, P.ua2 == null ? P.ua : P.ua2, LEN.ua); J.W2 = add(J.E2, P.fa2 == null ? P.fa : P.fa2, LEN.fa);
    if (P.root === 'hand' && P.ua2 == null && P.fa2 == null) { J.E2 = J.E; J.W2 = J.W; }
    J.K2 = add(J.H, P.th2 == null ? P.th : P.th2, LEN.th); J.A2 = add(J.K2, P.sh2 == null ? P.sh : P.sh2, LEN.sh);
    J.T2 = add(J.A2, P.ft2 == null ? (P.ft == null ? 90 : P.ft) : P.ft2, LEN.ft);
    return J;
  }
  // Vista frontale: si calcola il lato sinistro (verso l'esterno = 90) e si specchia.
  function solveFront(P) {
    const cx = P.hip[0];
    const dl = a => [-Math.sin(rad(a)), -Math.cos(rad(a))];
    const go = (p, a, l, sx) => { const d = dl(a); return [p[0] + d[0] * l * (sx == null ? 1 : sx), p[1] + d[1] * l]; };
    const J = {};
    J.H = P.hip; J.N = [cx, P.hip[1] - LEN.torso];
    J.HD = [cx, J.N[1] - LEN.neck];
    const sw = P.sw || 9, hw = P.hw || 6;
    J.S = [cx - sw, J.N[1] + 2]; J.HJ = [cx - hw, J.H[1]];
    J.E = go(J.S, P.ua, LEN.ua, P.axs); J.W = go(J.E, P.fa, LEN.fa, P.axs);
    const ls = P.ls || 1;
    J.K = go(J.HJ, P.th, LEN.th * ls, P.lxs); J.A = go(J.K, P.sh, LEN.sh, 1);
    const m = p => [2 * cx - p[0], p[1]];
    J.S2 = m(J.S); J.E2 = m(J.E); J.W2 = m(J.W); J.HJ2 = m(J.HJ); J.K2 = m(J.K); J.A2 = m(J.A);
    return J;
  }

  // ---------- Disegno ----------
  const ease = x => 0.5 - Math.cos(Math.PI * x) / 2;
  function lerpPose(A, B, k) {
    const o = {};
    for (const key in A) {
      const a = A[key], b = B[key];
      if (Array.isArray(a)) o[key] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      else if (typeof a === 'number' && typeof b === 'number') o[key] = a + (b - a) * k;
      else o[key] = a;
    }
    for (const key in B) if (!(key in o)) o[key] = B[key];
    return o;
  }
  const L = (p, q, w, c, op) => `<line x1="${p[0].toFixed(1)}" y1="${p[1].toFixed(1)}" x2="${q[0].toFixed(1)}" y2="${q[1].toFixed(1)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"${op ? ` opacity="${op}"` : ''}/>`;
  const Ci = (p, r, c, op) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${r}" fill="${c}"${op ? ` opacity="${op}"` : ''}/>`;

  function equipSVG(J, eq, fg, front) {
    let back = '', frontL = '';
    for (const e of eq) {
      const pts = [];
      const at = e.at || 'W';
      const base = J[at]; if (!base) continue;
      pts.push([base[0] + (e.dx || 0), base[1] + (e.dy || 0)]);
      if (front && e.both !== false && J[at + '2']) pts.push([J[at + '2'][0] - (e.dx || 0), J[at + '2'][1] + (e.dy || 0)]);
      for (const p of pts) {
        if (e.type === 'plate') back += Ci(p, e.r || 8.5, COL.red) + Ci(p, 2.6, 'var(--bg)');
        else if (e.type === 'db') back += front ? `<rect x="${(p[0] - 5).toFixed(1)}" y="${(p[1] - 2).toFixed(1)}" width="10" height="4" rx="1.5" fill="${COL.red}"/>` : Ci(p, 4.8, COL.red);
        else if (e.type === 'kb') back += Ci([p[0], p[1] + 3], 5.5, COL.red) + `<path d="M${(p[0] - 3).toFixed(1)} ${(p[1] - 1).toFixed(1)}q3 -5 6 0" stroke="${COL.red}" stroke-width="2" fill="none"/>`;
        else if (e.type === 'handle') frontL += Ci(p, 2.6, COL.yellow);
        else if (e.type === 'pad') back += Ci(p, e.r || 3.6, COL.yellow);
        else if (e.type === 'barfront') back += L([p[0] - 26, p[1]], [p[0] + 26, p[1]], 2.5, fg) + Ci([p[0] - 26, p[1]], 6, COL.red) + Ci([p[0] + 26, p[1]], 6, COL.red);
      }
      if (e.type === 'cable') {
        const to = e.to;
        back += L(pts[0], to, 1.3, 'var(--muted)') + Ci(to, 2.6, 'var(--muted)');
        if (front && pts[1] && e.both !== false) { const to2 = [2 * J.H[0] - to[0], to[1]]; back += L(pts[1], to2, 1.3, 'var(--muted)') + Ci(to2, 2.6, 'var(--muted)'); }
      }
    }
    return { back, front: frontL };
  }

  function drawSide(J, def, fg) {
    const hi = new Set(def.hi || []);
    const c = s => hi.has(s) ? COL.orange : fg;
    let s = '';
    // arti lontani
    s += L(J.H, J.K2, 6, c('th'), .35) + L(J.K2, J.A2, 5.5, c('sh'), .35) + L(J.A2, J.T2, 4, fg, .35);
    s += L(J.S, J.E2, 5, c('ua'), .35) + L(J.E2, J.W2, 4.5, c('fa'), .35);
    // corpo
    s += L(J.H, J.S, 7.5, c('torso'));
    if (hi.has('hip')) s += Ci(J.H, 6, COL.orange);
    s += L(J.H, J.K, 6.5, c('th')) + L(J.K, J.A, 6, c('sh')) + L(J.A, J.T, 4.5, fg);
    s += Ci(J.HD, 6, fg);
    s += L(J.S, J.E, 5.5, c('ua')) + L(J.E, J.W, 5, c('fa'));
    return s;
  }
  function drawFront(J, def, fg) {
    const hi = new Set(def.hi || []);
    const c = s => hi.has(s) ? COL.orange : fg;
    let s = '';
    s += L(J.N, J.H, 9, c('torso')) + L(J.S, J.S2, 6, c('torso'));
    if (hi.has('hip')) s += Ci(J.H, 6, COL.orange);
    s += L(J.HJ, J.HJ2, 6, fg);
    for (const [hj, k, a] of [[J.HJ, J.K, J.A], [J.HJ2, J.K2, J.A2]]) s += L(hj, k, 6.5, c('th')) + L(k, a, 6, c('sh'));
    for (const [sh, e, w] of [[J.S, J.E, J.W], [J.S2, J.E2, J.W2]]) s += L(sh, e, 5.5, c('ua')) + L(e, w, 5, c('fa'));
    s += Ci(J.HD, 6.5, fg);
    return s;
  }

  function frame(def, k, fg, equipType) {
    const P = lerpPose(def.A, def.B, k);
    const front = def.view === 'front';
    const J = front ? solveFront(P) : solveSide(P);
    const eq = (def.eq || []).map(e => (e.type === 'load' ? Object.assign({}, e, { type: equipType || def.load || 'plate' }) : e)).filter(e => e.type !== 'none');
    const E = equipSVG(J, eq, fg, front);
    const body = front ? drawFront(J, def, fg) : drawSide(J, def, fg);
    return (typeof def.props === 'function' ? def.props(fg) : (def.props || '')) + E.back + body + E.front;
  }

  // ---------- Oggetti fissi ----------
  const M = 'var(--muted)';
  const floor = (y) => `<line x1="2" y1="${y || 106}" x2="118" y2="${y || 106}" stroke="${M}" stroke-width="2" stroke-linecap="round"/>`;
  const line = (x1, y1, x2, y2, w, c) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c || M}" stroke-width="${w || 3}" stroke-linecap="round"/>`;
  const box = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${c || M}" opacity=".55"/>`;
  const bench = (x1, x2, y) => line(x1, y, x2, y, 4) + line(x1 + 4, y, x1 + 4, 106, 2.5) + line(x2 - 4, y, x2 - 4, 106, 2.5);
  const seat = (x, y) => box(x - 12, y + 3, 26, 5) + line(x, y + 8, x, 106, 2.5);

  // ---------- Movimenti ----------
  const STAND = { root: 'foot', foot: [60, 104], sh: 180, th: 180, t: 0, ua: 180, fa: 180 };
  const S_ = o => Object.assign({}, STAND, o);
  const DEF = {
    squat: { name: 'Squat', hi: ['th'], props: floor(), eq: [{ type: 'load', at: 'S', dx: -3, dy: 1 }],
      A: S_({ foot: [62, 104], t: 8, ua: 215, fa: 345 }), B: S_({ foot: [62, 104], sh: 205, th: 95, t: 40, ua: 245, fa: 375 }), t1: 1.6, t2: 1.0 },
    goblet: { name: 'Goblet squat', hi: ['th'], props: floor(), load: 'kb', eq: [{ type: 'load', at: 'W' }],
      A: S_({ foot: [62, 104], t: 3, ua: 165, fa: 330 }), B: S_({ foot: [62, 104], sh: 208, th: 92, t: 18, ua: 180, fa: 345 }), t1: 1.8, t2: 1.0 },
    smith_squat: { name: 'Squat al multipower', hi: ['th'], props: floor() + line(84, 4, 84, 106, 2.5), eq: [{ type: 'load', at: 'S', dx: -3, dy: 1 }],
      A: S_({ foot: [62, 104], sh: 195, th: 130, t: 22, ua: 225, fa: 355 }), B: S_({ foot: [62, 104], sh: 207, th: 92, t: 38, ua: 245, fa: 375 }), t1: 1.2, t2: 0.9 },
    rdl: { name: 'Stacco rumeno', hi: ['th', 'hip'], props: floor(), eq: [{ type: 'load', at: 'W' }],
      A: S_({ t: 2, ua: 184, fa: 182 }), B: S_({ sh: 188, th: 150, t: 70, ua: 195, fa: 195 }), t1: 2.2, t2: 1.0 },
    deadlift: { name: 'Stacco', hi: ['th', 'hip', 'torso'], props: floor(), eq: [{ type: 'load', at: 'W' }],
      A: S_({ t: 2, ua: 184, fa: 182 }), B: S_({ sh: 203, th: 118, t: 52, ua: 188, fa: 188 }), t1: 1.4, t2: 1.1 },
    ohp: { name: 'Lento avanti', hi: ['ua'], props: floor(), eq: [{ type: 'load', at: 'W' }],
      A: S_({ ua: 160, fa: 10, hd: 350 }), B: S_({ ua: 4, fa: 0 }), t1: 1.0, t2: 1.4 },
    bench: { name: 'Panca piana', hi: ['torso', 'ua'], props: bench(30, 86, 77) + floor(), eq: [{ type: 'load', at: 'W' }],
      A: { root: 'hip', hip: [72, 70], t: 270, th: 115, sh: 175, ua: 2, fa: 0 }, B: { root: 'hip', hip: [72, 70], t: 270, th: 115, sh: 175, ua: 160, fa: 0 }, t1: 1.6, t2: 1.0 },
    bench_incline: { name: 'Panca inclinata', hi: ['torso', 'ua'], props: line(80, 84, 38, 60, 4) + line(76, 84, 76, 106, 2.5) + floor(), load: 'db', eq: [{ type: 'load', at: 'W' }],
      A: { root: 'hip', hip: [72, 78], t: 300, th: 100, sh: 182, ua: 356, fa: 0 }, B: { root: 'hip', hip: [72, 78], t: 300, th: 100, sh: 182, ua: 190, fa: 338 }, t1: 1.6, t2: 1.0 },
    pullup: { name: 'Trazioni', hi: ['torso', 'ua'], props: line(28, 6, 92, 6, 4, COL.yellow), eq: [],
      A: { root: 'hand', hand: [60, 7], fa: 0, ua: 0, t: 0, th: 172, sh: 195 }, B: { root: 'hand', hand: [60, 7], fa: 0, ua: 108, t: -10, th: 160, sh: 200 }, t1: 1.0, t2: 1.6 },
    pulldown: { name: 'Lat machine', hi: ['torso', 'ua'], props: seat(52, 80) + box(64, 70, 11, 5), eq: [{ type: 'handle', at: 'W' }, { type: 'cable', at: 'W', to: [60, -8] }],
      A: { root: 'hip', hip: [52, 80], t: 355, th: 88, sh: 180, ua: 8, fa: 2 }, B: { root: 'hip', hip: [52, 80], t: 348, th: 88, sh: 180, ua: 168, fa: 12 }, t1: 1.0, t2: 1.5 },
    cable_row: { name: 'Pulley', hi: ['torso', 'ua'], props: box(28, 88, 30, 5) + line(98, 70, 98, 106, 3), eq: [{ type: 'handle', at: 'W' }, { type: 'cable', at: 'W', to: [112, 80] }],
      A: { root: 'hip', hip: [44, 86], t: 18, th: 80, sh: 115, ft: 20, ua: 95, fa: 95 }, B: { root: 'hip', hip: [44, 86], t: -4, th: 80, sh: 115, ft: 20, ua: 205, fa: 92 }, t1: 1.0, t2: 1.5 },
    row_db: { name: 'Rematore', hi: ['torso', 'ua'], props: floor(), load: 'db', eq: [{ type: 'load', at: 'W' }],
      A: S_({ sh: 190, th: 160, t: 72, ua: 180, fa: 180 }), B: S_({ sh: 190, th: 160, t: 72, ua: 240, fa: 185 }), t1: 1.0, t2: 1.4 },
    row_bb: { name: 'Rematore bilanciere', hi: ['torso', 'ua'], props: floor(), eq: [{ type: 'load', at: 'W' }],
      A: S_({ sh: 192, th: 155, t: 62, ua: 180, fa: 180 }), B: S_({ sh: 192, th: 155, t: 62, ua: 235, fa: 190 }), t1: 1.0, t2: 1.4 },
    curl_stand: { name: 'Curl', hi: ['ua'], props: floor(), load: 'db', eq: [{ type: 'load', at: 'W' }],
      A: S_({ ua: 183, fa: 180 }), B: S_({ ua: 178, fa: 28 }), t1: 1.0, t2: 1.5 },
    curl_incline: { name: 'Curl su panca inclinata', hi: ['ua'], props: line(70, 86, 44, 40, 4) + line(64, 86, 64, 106, 2.5) + floor(), load: 'db', eq: [{ type: 'load', at: 'W' }],
      A: { root: 'hip', hip: [62, 80], t: 330, th: 90, sh: 182, ua: 186, fa: 186 }, B: { root: 'hip', hip: [62, 80], t: 330, th: 90, sh: 182, ua: 186, fa: 32 }, t1: 1.0, t2: 1.6 },
    bayesian: { name: 'Bayesian curl', hi: ['ua'], props: floor() + line(8, 30, 8, 106, 3), eq: [{ type: 'handle', at: 'W' }, { type: 'cable', at: 'W', to: [8, 60] }],
      A: S_({ foot: [66, 104], t: 8, ua: 212, fa: 215, sh2: 165 }), B: S_({ foot: [66, 104], t: 8, ua: 212, fa: 35, sh2: 165 }), t1: 1.0, t2: 1.6 },
    tri_overhead: { name: 'Estensioni sopra la testa', hi: ['ua'], props: floor() + line(6, -6, 6, 106, 3), eq: [{ type: 'handle', at: 'W' }, { type: 'cable', at: 'W', to: [6, 4] }],
      A: S_({ foot: [72, 104], sh: 185, th: 175, t: 30, ua: 35, fa: 215, sh2: 160 }), B: S_({ foot: [72, 104], sh: 185, th: 175, t: 30, ua: 40, fa: 402, sh2: 160 }), t1: 1.0, t2: 1.6 },
    pushdown: { name: 'Pushdown', hi: ['ua'], props: floor() + line(78, -8, 78, 106, 3), eq: [{ type: 'handle', at: 'W' }, { type: 'cable', at: 'W', to: [72, -4] }],
      A: S_({ t: 10, ua: 188, fa: 55 }), B: S_({ t: 10, ua: 186, fa: 178 }), t1: 0.9, t2: 1.4 },
    lateral: { view: 'front', name: 'Alzate laterali', hi: ['ua'], load: 'db', props: floor(), eq: [{ type: 'load', at: 'W' }],
      A: { hip: [60, 62], ua: 168, fa: 170, th: 178, sh: 180 }, B: { hip: [60, 62], ua: 92, fa: 96, th: 178, sh: 180 }, t1: 1.0, t2: 1.6 },
    y_raise: { view: 'front', name: 'Alzate a Y', hi: ['ua'], load: 'db', props: floor(), eq: [{ type: 'load', at: 'W' }],
      A: { hip: [60, 62], ua: 168, fa: 170, th: 178, sh: 180 }, B: { hip: [60, 62], ua: 38, fa: 36, th: 178, sh: 180 }, t1: 1.0, t2: 1.6 },
    fly: { view: 'front', name: 'Croci', hi: ['torso', 'ua'], props: floor(), eq: [{ type: 'handle', at: 'W' }],
      A: { hip: [60, 62], ua: 95, fa: 102, axs: 1, th: 178, sh: 180 }, B: { hip: [60, 62], ua: 95, fa: 102, axs: -0.24, th: 178, sh: 180 }, t1: 1.0, t2: 1.6 },
    fly_cable: { view: 'front', name: 'Croci ai cavi', hi: ['torso', 'ua'], props: floor(), eq: [{ type: 'handle', at: 'W' }, { type: 'cable', at: 'W', to: [6, 4] }],
      A: { hip: [60, 62], ua: 100, fa: 108, axs: 1, th: 178, sh: 180 }, B: { hip: [60, 62], ua: 112, fa: 122, axs: -0.2, th: 178, sh: 180 }, t1: 1.0, t2: 1.6 },
    rear_fly: { view: 'front', name: 'Deltoidi posteriori', hi: ['ua'], props: floor(), eq: [{ type: 'handle', at: 'W' }],
      A: { hip: [60, 62], ua: 92, fa: 92, axs: -0.24, th: 178, sh: 180 }, B: { hip: [60, 62], ua: 90, fa: 90, axs: 1, th: 178, sh: 180 }, t1: 1.0, t2: 1.5 },
    pushup: { name: 'Flessioni', hi: ['torso', 'ua'], props: floor(), eq: [],
      A: { root: 'hand', hand: [76, 103], fa: 180, ua: 180, t: 65, th: 245, sh: 245, ft: 155 }, B: { root: 'hand', hand: [76, 103], fa: 145, ua: 250, t: 77, th: 257, sh: 257, ft: 170 }, t1: 1.6, t2: 1.0 },
    pushup_deficit: { name: 'Flessioni deficit', hi: ['torso', 'ua'], props: floor() + box(70, 98, 12, 8), eq: [],
      A: { root: 'hand', hand: [76, 97], fa: 180, ua: 180, t: 62, th: 242, sh: 242, ft: 155 }, B: { root: 'hand', hand: [76, 97], fa: 140, ua: 255, t: 76, th: 256, sh: 256, ft: 170 }, t1: 1.6, t2: 1.0 },
    dip: { name: 'Dip', hi: ['torso', 'ua'], props: line(40, 59, 84, 59, 4) + line(80, 59, 80, 106, 2.5), eq: [],
      A: { root: 'hand', hand: [62, 58], fa: 180, ua: 178, t: 8, th: 170, sh: 215 }, B: { root: 'hand', hand: [62, 58], fa: 150, ua: 255, t: 25, th: 165, sh: 212 }, t1: 1.5, t2: 1.0 },
    leg_curl: { name: 'Leg curl seduto', hi: ['th'], props: seat(50, 74) + line(43, 74, 38, 40, 4), eq: [{ type: 'pad', at: 'A', r: 4 }],
      A: { root: 'hip', hip: [50, 74], t: 352, th: 90, sh: 102, ua: 175, fa: 120 }, B: { root: 'hip', hip: [50, 74], t: 352, th: 90, sh: 205, ua: 175, fa: 120 }, t1: 1.0, t2: 1.6 },
    leg_ext: { name: 'Leg extension', hi: ['th'], props: seat(50, 74) + line(43, 74, 38, 40, 4), eq: [{ type: 'pad', at: 'A', r: 4 }],
      A: { root: 'hip', hip: [50, 74], t: 352, th: 90, sh: 182, ua: 175, fa: 120 }, B: { root: 'hip', hip: [50, 74], t: 352, th: 90, sh: 95, ua: 175, fa: 120 }, t1: 1.0, t2: 1.6 },
    hyper: { name: 'Hyperextension 45°', hi: ['hip', 'torso'], props: box(80, 98, 20, 6) + box(58, 70, 10, 8) + line(63, 78, 82, 104, 3), eq: [],
      A: { root: 'foot', foot: [86, 98], sh: 135, th: 135, t: 315, ua: 135, fa: 315, ft: 45 }, B: { root: 'foot', foot: [86, 98], sh: 135, th: 135, t: 205, ua: 25, fa: 205, ft: 45 }, t1: 1.6, t2: 1.0 },
    bulgarian: { name: 'Squat bulgaro', hi: ['th'], props: floor() + bench(22, 52, 92), load: 'db', eq: [{ type: 'load', at: 'W' }],
      A: { root: 'foot', foot: [76, 104], sh: 182, th: 172, t: 2, th2: 200, sh2: 250, ft2: 260, ua: 182, fa: 180 }, B: { root: 'foot', foot: [76, 104], sh: 205, th: 100, t: 12, th2: 185, sh2: 311, ft2: 260, ua: 186, fa: 184 }, t1: 1.8, t2: 1.0 },
    lunge: { name: 'Affondi', hi: ['th'], props: floor(), load: 'db', eq: [{ type: 'load', at: 'W' }],
      A: { root: 'foot', foot: [78, 104], sh: 182, th: 172, t: 2, th2: 205, sh2: 215, ft2: 110, ua: 182, fa: 180 }, B: { root: 'foot', foot: [78, 104], sh: 200, th: 100, t: 6, th2: 182, sh2: 262, ft2: 140, ua: 184, fa: 182 }, t1: 1.6, t2: 1.0 },
    reverse_nordic: { name: 'Reverse Nordic', hi: ['th'], props: floor(), eq: [],
      A: { root: 'foot', foot: [28, 103], sh: 270, th: 180, t: 0, ua: 150, fa: 40, ft: 0 }, B: { root: 'foot', foot: [28, 103], sh: 270, th: 146, t: -34, ua: 130, fa: 20, ft: 0 }, t1: 2.0, t2: 1.2 },
    hip_thrust: { name: 'Hip thrust', hi: ['hip'], props: floor() + bench(14, 42, 87), eq: [{ type: 'load', at: 'H', dy: -6 }],
      A: { root: 'foot', foot: [86, 104], sh: 184, th: 55, t: 290, ua: 95, fa: 140 }, B: { root: 'foot', foot: [86, 104], sh: 182, th: 92, t: 268, ua: 70, fa: 150 }, t1: 1.0, t2: 1.4 },
    chest_press: { name: 'Chest press', hi: ['torso', 'ua'], props: seat(40, 80) + line(33, 80, 33, 40, 4), eq: [{ type: 'handle', at: 'W' }],
      A: { root: 'hip', hip: [40, 80], t: 0, th: 88, sh: 180, ua: 245, fa: 88 }, B: { root: 'hip', hip: [40, 80], t: 0, th: 88, sh: 180, ua: 92, fa: 90 }, t1: 1.0, t2: 1.5 },
    shoulder_press: { name: 'Shoulder press', hi: ['ua'], props: seat(52, 80) + line(45, 80, 45, 36, 4), eq: [{ type: 'handle', at: 'W' }],
      A: { root: 'hip', hip: [52, 80], t: 0, th: 88, sh: 180, ua: 158, fa: 8 }, B: { root: 'hip', hip: [52, 80], t: 0, th: 88, sh: 180, ua: 4, fa: 2 }, t1: 1.0, t2: 1.5 },
    adductor: { view: 'front', name: 'Adduttori', hi: ['th'], props: box(42, 72, 36, 6), eq: [{ type: 'pad', at: 'K', dx: 3 }],
      A: { hip: [60, 70], ua: 170, fa: 180, th: 122, ls: 0.5, sh: 180 }, B: { hip: [60, 70], ua: 170, fa: 180, th: 174, ls: 0.5, sh: 180 }, t1: 1.0, t2: 1.5 },
    abductor: { view: 'front', name: 'Abduttori', hi: ['th', 'hip'], props: box(42, 72, 36, 6), eq: [{ type: 'pad', at: 'K', dx: -3 }],
      A: { hip: [60, 70], ua: 170, fa: 180, th: 174, ls: 0.5, sh: 180 }, B: { hip: [60, 70], ua: 170, fa: 180, th: 122, ls: 0.5, sh: 180 }, t1: 1.0, t2: 1.5 },
    pullover_cable: { name: 'Pullover al cavo', hi: ['torso'], props: floor() + line(110, -8, 110, 106, 3), eq: [{ type: 'handle', at: 'W' }, { type: 'cable', at: 'W', to: [110, -2] }],
      A: S_({ sh: 186, th: 168, t: 30, ua: 30, fa: 34 }), B: S_({ sh: 186, th: 168, t: 30, ua: 168, fa: 172 }), t1: 1.0, t2: 1.6 },
    crunch: { name: 'Addominali', hi: ['torso'], props: floor(), eq: [],
      A: { root: 'hip', hip: [62, 100], t: 272, th: 40, sh: 150, ua: 330, fa: 60 }, B: { root: 'hip', hip: [62, 100], t: 312, th: 40, sh: 150, ua: 370, fa: 100 }, t1: 0.9, t2: 1.3 }
  };

  // Esercizio → animazione ("chiave|attrezzo" per cambiare il carico mostrato)
  const MAP = {
    squat: 'squat', front_squat: 'squat', goblet: 'goblet', j_squat: 'goblet|kb', squat_cl: 'goblet|none', jump_squat: 'goblet|none', pistol: 'goblet|none',
    multipower: 'smith_squat', squat_multipower: 'smith_squat', hack_squat: 'smith_squat|none', pendulum: 'smith_squat|none', pressa: 'smith_squat|none', sissy_squat: 'reverse_nordic',
    rdl: 'rdl', j_rdl: 'rdl', rdl_man: 'rdl|db', j_sgt: 'rdl|db', stacco_gambe_tese: 'rdl', good_morning: 'rdl|none', rdl_una_gamba: 'rdl|db',
    stacco: 'deadlift', stacco_sumo: 'deadlift',
    military: 'ohp', lento_seduto: 'ohp', shoulder_press_man: 'ohp|db', j_spinte: 'ohp|db', arnold_press: 'ohp|db', pike_push_up: 'ohp|none', verticale_flessioni: 'ohp|none',
    panca: 'bench', j_panca: 'bench', panca_stretta: 'bench', panca_decl: 'bench', panca_man: 'bench|db', panca_multipower: 'bench', jm_press: 'bench',
    panca_incl_man: 'bench_incline', j_incl: 'bench_incline', panca_incl_bil: 'bench_incline|plate',
    traz_neutre: 'pullup', traz_larghe: 'pullup', trazioni_supine: 'pullup', trazioni_cl: 'pullup', muscle_up: 'pullup', dead_hang: 'pullup',
    lat_machine: 'pulldown', lat_machine_stretta: 'pulldown', j_lat_neutra: 'pulldown', j_lat_larga: 'pulldown', cross_body: 'pulldown', pulldown_singolo: 'pulldown',
    pulley: 'cable_row', j_pulley: 'cable_row', j_pulley_larga: 'cable_row', rematore_macchina: 'cable_row', tbar_appoggio: 'cable_row', rematore_inverso: 'cable_row',
    rematore_man: 'row_db', rematore_panca_incl: 'row_db', rematore_bil: 'row_bb', pendlay: 'row_bb',
    curl_man: 'curl_stand', j_curl: 'curl_stand', curl_martello: 'curl_stand', curl_concentrato: 'curl_stand', curl_bil: 'curl_stand|plate', curl_ez: 'curl_stand|plate',
    curl_inverso: 'curl_stand|plate', curl_panca_scott: 'curl_stand|plate', curl_cavo: 'curl_stand|none',
    curl_incl: 'curl_incline', j_curl_incl: 'curl_incline', curl_spider: 'curl_incline', bayesian: 'bayesian',
    tric_alto: 'tri_overhead', estensioni_testa_man: 'tri_overhead', j_katana: 'tri_overhead', skull_crusher: 'tri_overhead',
    tric_basso: 'pushdown', j_pushdown: 'pushdown', pushdown: 'pushdown', pushdown_corda: 'pushdown', kickback_cavo: 'pushdown',
    alzate_incl: 'lateral', alzate_laterali: 'lateral', alzate_cavo: 'lateral|none', tirate_bil: 'lateral|none', tirate_cavo: 'lateral|none', alzate_frontali: 'lateral',
    alzate_y: 'y_raise', j_y: 'y_raise',
    croci_cavi: 'fly_cable', croci_cavi_bassi: 'fly_cable', croci_macchina: 'fly', j_croci: 'fly', croci_man: 'fly',
    delt_post: 'rear_fly', j_cavo: 'rear_fly', reverse_pec_deck: 'rear_fly', alzate_posteriori: 'rear_fly', face_pull: 'rear_fly', band_pull_apart: 'rear_fly',
    flessioni: 'pushup_deficit', flessioni_classiche: 'pushup', flessioni_elastico: 'pushup', flessioni_diamante: 'pushup', flessioni_arciere: 'pushup',
    dip: 'dip', dip_anelli: 'dip', dip_panca: 'dip',
    leg_curl: 'leg_curl', leg_curl_sdraiato: 'leg_curl', leg_ext: 'leg_ext', j_legext: 'leg_ext',
    hyper: 'hyper', j_hyper: 'hyper', back_ext_45: 'hyper', reverse_hyper: 'hyper',
    bulgaro: 'bulgarian', j_bulgaro: 'bulgarian', bulgaro_cl: 'bulgarian|none', affondi_bil: 'lunge|none', affondi_man: 'lunge', affondi_camminati: 'lunge', step_up: 'lunge',
    rev_nordic: 'reverse_nordic',
    hip_thrust: 'hip_thrust', j_hip: 'hip_thrust|kb', hip_thrust_macchina: 'hip_thrust|none', hip_thrust_una_gamba: 'hip_thrust|none', glute_bridge: 'hip_thrust|none',
    chest_press: 'chest_press', j_chest: 'chest_press',
    shoulder_press_macchina: 'shoulder_press', j_shoulder: 'shoulder_press',
    adduttori: 'adductor', j_chiudi: 'adductor', aperture: 'abductor', j_apri: 'abductor', j_alza: 'abductor', abduttori_macchina: 'abductor',
    pullover: 'pullover_cable', pullover_braccia_tese: 'pullover_cable', lat_pull_in: 'pullover_cable', pullover_man: 'pullover_cable|none',
    j_abs: 'crunch', crunch_cavo: 'crunch', sit_up_declinato: 'crunch', leg_raise: 'crunch', ab_wheel: 'crunch', dragon_flag: 'crunch'
  };

  function forExercise(exId, override) {
    const m = override || MAP[exId]; if (!m) return null;
    const [key, eq] = m.split('|');
    return DEF[key] ? { key, def: DEF[key], equip: eq || null } : null;
  }

  /**
   * Avvia un'animazione dentro un elemento. Ritorna una funzione stop().
   * opts: { fg: colore della figura, still: k fisso (0-1) per le anteprime }
   */
  function mount(el, exId, opts) {
    opts = opts || {};
    const a = forExercise(exId, opts.key);
    if (!a || !el) return null;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 -12 120 124');
    svg.setAttribute('class', 'anim-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Animazione: ' + a.def.name);
    el.appendChild(svg);
    const fg = opts.fg || 'var(--text)';
    const d = a.def;
    const t1 = d.t1 || 1.4, h1 = d.h1 == null ? 0.35 : d.h1, t2 = d.t2 || 1.0, h2 = d.h2 == null ? 0.6 : d.h2;
    const T = t1 + h1 + t2 + h2;
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (opts.still != null || reduce) { svg.innerHTML = frame(d, opts.still == null ? 1 : opts.still, fg, a.equip); return { stop() {} }; }
    let raf = null, t0 = performance.now(), alive = true;
    const step = now => {
      if (!alive) return;
      if (!svg.isConnected) { alive = false; return; }
      const x = ((now - t0) / 1000) % T;
      let k;
      if (x < t1) k = ease(x / t1); else if (x < t1 + h1) k = 1; else if (x < t1 + h1 + t2) k = 1 - ease((x - t1 - h1) / t2); else k = 0;
      svg.innerHTML = frame(d, k, fg, a.equip);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return { stop() { alive = false; cancelAnimationFrame(raf); } };
  }

  const Anim = { DEF, MAP, forExercise, mount, frame, has: (id, key) => !!forExercise(id, key) };
  root.Anim = Anim;
})(typeof window !== 'undefined' ? window : globalThis);
