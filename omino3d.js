/* Palestra — omino a cerniere in prospettiva (1.12.0).
   I movimenti visti di lato (anim.js) vengono portati in 3D da soli: x = avanti, y = sinistra dell'omino, z = in alto.
   Quelli visti di fronte hanno una posa 3D propria (D3): p bacino, t busto, s asse spalle, h asse anche, n testa;
   gambe L/R e braccia l/r: { k|e, a|w } = punti verso cui puntano i segmenti, oppure { a|h, pole } = bersaglio con ginocchio o gomito verso pole.
   Gli attrezzi si adattano: bilanciere, manubri, panche, schienali, cavi. Disegni originali. */
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg', O = root.Omino;
  const C = { ink: '#0B1F4B', far: '#7485B0', paper: '#F5F7FC', mus: '#FF2E7E', yel: '#FFC20E', red: ['#F2264B', '#E4002B', '#B80024'], gry: ['#DCE2EF', '#C3CADB', '#AAB4CC'], steel: '#8C98B8', cable: '#8C98B8' };
  const N = { torso: 150, neck: 18, head: 27, th: 140, sh: 128, ft: 34, ua: 82, fa: 70, ha: 17, hip: 22, shd: 38 };
  const W = { th: 31, shn: 25, ft: 16, ua: 21, fa: 18, ha: 14 };
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => mul(a, 1 / (len(a) || 1)), mid = (a, b, t) => add(a, mul(sub(b, a), t == null ? .5 : t));
  const f1 = n => (Math.round(n * 10) / 10).toString();
  const el = (n, at, par) => { const e = document.createElementNS(NS, n); for (const k in at) e.setAttribute(k, at[k]); if (par) par.appendChild(e); return e; };
  const ease = u => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, u)))) / 2;

  // ---------------------------------------------------------------- pose 3D scritte a mano
  function ik(a, target, l1, l2, pole) {
    let d = sub(target, a), D = len(d) || 1; const u = mul(d, 1 / D); D = Math.max(Math.abs(l1 - l2) + 2, Math.min(l1 + l2 - .5, D));
    const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    let v = sub(pole, mul(u, dot(pole, u))); if (len(v) < 1e-3) v = [u[2], u[0], -u[1]];
    return [add(add(a, mul(u, x)), mul(nrm(v), h)), add(a, mul(u, D))];
  }
  function joints(P) {
    const J = {}, t = nrm(P.t); J.p = P.p;
    const s = nrm(sub(P.s || [0, 1, 0], mul(t, dot(P.s || [0, 1, 0], t)))), h = nrm(P.h || [0, 1, 0]); J.s = s; J.h = h;
    J.c = add(P.p, mul(t, N.torso)); J.front = cross(s, t);
    const sc = add(P.p, mul(t, N.torso - 14));
    J.shL = add(sc, mul(s, N.shd)); J.shR = add(sc, mul(s, -N.shd)); J.hL = add(P.p, mul(h, N.hip)); J.hR = add(P.p, mul(h, -N.hip));
    const n = nrm(P.n || t); J.nb = add(J.c, mul(n, N.neck)); J.hd = add(J.nb, mul(n, N.head));
    for (const [S, q] of [['L', P.L], ['R', P.R]]) {
      let k, a; if (q.k) { k = add(J['h' + S], mul(nrm(sub(q.k, J['h' + S])), N.th)); a = add(k, mul(nrm(sub(q.a, k)), N.sh)); } else [k, a] = ik(J['h' + S], q.a, N.th, N.sh, q.pole || [1, 0, .3]);
      J['k' + S] = k; J['a' + S] = a; J['t' + S] = add(a, mul(nrm(q.t), N.ft));
    }
    for (const [S, q] of [['L', P.l], ['R', P.r]]) {
      let e, w; const sh = J['sh' + S];
      if (q.e) { e = add(sh, mul(nrm(sub(q.e, sh)), N.ua)); w = add(e, mul(nrm(sub(q.w, e)), N.fa)); }
      else { const g = q.f ? add(add(add(J.c, mul(J.front, q.f[0])), mul(s, q.f[1])), mul(t, q.f[2])) : q.h; [e, w] = ik(sh, g, N.ua, N.fa, q.pole || [-1, 0, -.3]); }
      J['e' + S] = e; J['w' + S] = w; J['m' + S] = add(w, mul(nrm(q.d || sub(w, e)), N.ha));
    }
    return J;
  }
  const mix = (a, b, u) => typeof a === 'number' ? a + (b - a) * u : Array.isArray(a) ? a.map((x, i) => mix(x, b[i], u)) : (() => { const o = {}; for (const k in a) o[k] = b && b[k] !== undefined ? mix(a[k], b[k], u) : a[k]; return o; })();
  function poseAt(keys, t) {
    const T = keys.reduce((a, k) => a + k[1] + k[2], 0); let x = ((t % T) + T) % T;
    for (let i = 0; i < keys.length; i++) { const pv = keys[(i + keys.length - 1) % keys.length][0]; if (x < keys[i][1]) return mix(pv, keys[i][0], ease(x / keys[i][1])); x -= keys[i][1]; if (x < keys[i][2]) return keys[i][0]; x -= keys[i][2]; }
    return keys[0][0];
  }

  // ---------------------------------------------------------------- dal disegno di lato al 3D
  // lat: distanza dal piano centrale di ginocchia, caviglie, gomiti e polsi. N (vicino) = destra dell'omino.
  function lift(J2, lat) {
    const q = Object.assign({ k: 27, a: 27, e: 47, w: 47 }, lat || {}), p = (a, y, dx, dz) => [a[0] + (dx || 0), y, -a[1] + (dz || 0)], J = {};
    J.p = p(J2.pelvis, 0); J.c = p(J2.sh, 0); const t = nrm(sub(J.c, J.p)); J.s = [0, 1, 0]; J.h = [0, 1, 0]; J.front = cross(J.s, t);
    J.nb = p(J2.nb, 0); J.hd = add(J.nb, mul(nrm(sub(p(J2.headTop, 0), J.nb)), N.head));
    for (const [S, s, g] of [['R', 'N', -1], ['L', 'F', 1]]) {
      const o = s === 'F' ? 1 : 0;   // il lato lontano nel disegno è spostato di [-7, -4]: qui si riallinea
      J['h' + S] = p(J2['hip' + s], g * N.hip, 7 * o, -4 * o); J['sh' + S] = add(p(J2['sh' + s], g * N.shd, 7 * o, -4 * o), mul(t, -14));
      J['k' + S] = p(J2['knee' + s], g * q.k); J['a' + S] = p(J2['ankle' + s], g * q.a); J['t' + S] = p(J2['toe' + s], g * (q.a + 3));
      J['e' + S] = p(J2['elbow' + s], g * q.e); J['w' + S] = p(J2['wrist' + s], g * q.w); J['m' + S] = p(J2['hand' + s], g * q.w);
    }
    return J;
  }
  function musLift(def) {
    const o = [];
    (def.muscles || []).forEach(m => {
      const sg = (m.k[0] + m.k[1]) < 0 ? 'back' : 'front';
      if (m.seg === 'torso') { o.push({ seg: 'torso', side: sg, t: m.t, op: m.op }); return; }
      const near = m.seg.slice(-1) === 'N', b = { thigh: 'th', shin: 'sh', ua: 'ua', fa: 'fa' }[m.seg.slice(0, -1)];
      o.push({ seg: b + (near ? 'R' : 'L'), side: sg, t: m.t, op: m.op }); if (near && !def.uni) o.push({ seg: b + 'L', side: sg, t: m.t, op: m.op });
    });
    return o;
  }

  // ---------------------------------------------------------------- scena: elenco di primitive ordinate per profondità
  function Scene(cam) {
    const L = [], dv = cam.d;
    const S = {
      L,
      cap(a, b, w, col, o) { const A = cam(a), B = cam(b); L.push(Object.assign({ z: (A[2] + B[2]) / 2, pts: [a, b], m: w / 2 + 3, a, b, w, col, type: 'cap' }, o || {})); },
      line(a, b, w, col, bias) { L.push({ z: (cam(a)[2] + cam(b)[2]) / 2 + (bias || 0), pts: [a, b], m: w / 2, a, b, w, col, type: 'line' }); },
      ball(p, r, col, bias) { L.push({ z: cam(p)[2] + (bias || 0), pts: [p], m: r + 2, p, r, col, type: 'ball' }); },
      /** Prisma: poligono nel piano xz (o yz, xy) estruso lungo il terzo asse. */
      prism(poly, axis, lo, hi, cols, bias) {
        const at = (q, v) => axis === 'y' ? [q[0], v, q[1]] : axis === 'x' ? [v, q[0], q[1]] : [q[0], q[1], v];
        const A = poly.map(q => at(q, lo)), B = poly.map(q => at(q, hi)), all = A.concat(B), c = mul(all.reduce(add, [0, 0, 0]), 1 / all.length), faces = [];
        const face = pts => { let n = nrm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[1]))); const fc = mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length); if (dot(n, sub(fc, c)) < 0) n = mul(n, -1); if (dot(n, sub(fc, cam.eye)) < 0) faces.push({ pts, col: n[2] > .5 ? cols[0] : Math.abs(n[1]) > .6 ? cols[1] : cols[2] }); };
        face(A); face(B); for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length; face([A[i], A[j], B[j], B[i]]); }
        L.push({ z: cam(c)[2] + (bias || 0), pts: all, m: 2, faces, type: 'prism', edge: cols[3] });
      },
      box(x0, x1, y0, y1, z0, z1, cols, bias) { S.prism([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], 'y', y0, y1, cols || C.gry, bias); },
      board(a, b, w, y0, y1, cols, bias) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / d * w / 2, (b[0] - a[0]) / d * w / 2]; S.prism([[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]], 'y', y0, y1, cols || C.gry, bias); },
      disk(x, z, r, y0, y1, cols, bias) { const p = []; for (let i = 0; i < 22; i++) p.push([x + r * Math.cos(i * Math.PI / 11), z + r * Math.sin(i * Math.PI / 11)]); S.prism(p, 'y', y0, y1, cols || C.red, bias); },
      barbell(x, z, r, half) { const h = half || 128; for (let i = -3; i < 3; i++) S.line([x, h * i / 3, z], [x, h * (i + 1) / 3, z], 7, C.steel); for (const g of [-1, 1]) S.disk(x, z, r || 40, g > 0 ? h - 26 : -h + 12, g > 0 ? h - 12 : -h + 26, C.red); },
      dumbbell(p, ax) { const u = ax === 'y' ? [0, 1, 0] : ax === 'z' ? [0, 0, 1] : [1, 0, 0]; S.line(add(p, mul(u, -20)), add(p, mul(u, 20)), 8, C.steel, -4); for (const g of [-1, 1]) L.push({ z: cam(p)[2] - 6 - g * dot(u, dv) * -8, pts: [p], m: 34, a: add(p, mul(u, g * 17)), b: add(p, mul(u, g * 29)), w: 25, col: C.red[1], type: 'cap', flat: 1 }); },
      seat(x0, x1, z, w) { S.box(x0, x1, -w, w, z - 24, z, null, 46); const c = (x0 + x1) / 2; S.box(c - 12, c + 12, -12, 12, 0, z - 24, null, 70); },
      bench(x0, x1, z, w) { S.box(x0, x1, -w, w, z - 16, z, null, 46); S.box(x0 + 12, x0 + 24, -w + 6, w - 6, 0, z - 16, null, 70); S.box(x1 - 24, x1 - 12, -w + 6, w - 6, 0, z - 16, null, 70); },
      post(x, y, h) { S.box(x - 11, x + 11, y - 14, y + 14, 0, h, null, 30); }
    };
    return S;
  }
  /** Le stesse chiamate degli attrezzi 2D (anim.js), tradotte in 3D. */
  function Props3(S, def, eq, lat) {
    const wy = lat.w == null ? 47 : lat.w, one = def.uni && def.oneHand;
    const v = (p, y) => [p[0], y || 0, -p[1]];
    return {
      box(k, x0, x1, y) { const h = -y; if (k === 'seat') S.seat(x0, x1, h, 46); else if (k === 'st') S.post((x0 + x1) / 2, 0, h); else if (k === 'blk') { for (const g of [-1, 1]) S.box(x0, x1, g > 0 ? wy - 22 : -wy - 22, g > 0 ? wy + 22 : -wy + 22, 0, h, null, 40); } else if (k === 'bench') S.bench(x0, x1, h, 44); else S.box(x0, x1, -58, 58, 0, h, null, 60); },
      bench(k, x0, x1, y) { S.bench(x0, x1, -y, 38); },
      slab(k, a, b, w) { const wd = k === 'foot' ? 52 : /frame|leg|base/.test(k) ? 9 : 36; S.board([a[0], -a[1]], [b[0], -b[1]], w || 18, -wd, wd, null, 44); },
      pad(k, p, r) { S.L.push({ z: 0, pts: [v(p, -46), v(p, 46)], m: r, a: v(p, -44), b: v(p, 44), w: r * 1.7, col: C.yel, type: 'cap', flat: 1, bias: k === 'hipPad' || k === 'th' ? -10 : -20 }); },
      cable(k, a, b) { S.line(v(a, one ? -wy : def.cableY || 0), v(b, one ? -wy : def.cableY || 0), 3, C.cable); },
      handle(k, p) { if (one) S.line(v(p, -wy - 14), v(p, -wy + 14), 10, C.yel, -14); else if (def.ankleBar) S.line(v(p, -34), v(p, 34), 12, C.yel, -14); else S.line(v(p, -wy - 16), v(p, wy + 16), 9, C.yel, -14); },
      hbar(k, a, b, col) {
        const x = a[0], z = -a[1];
        if (k === 'bar' && def.barX) { for (const g of [-1, 1]) S.line(v(a, g * wy), v(b, g * wy), 11, C.steel); }
        else if (k === 'bar' || k === 'h') { const hx = (a[0] + b[0]) / 2; const xx = k === 'bar' && def.handX != null ? def.handX : hx;
          if (eq === 'neutral') { for (const g of [-1, 1]) S.line([xx - 36, g * wy, z], [xx + 36, g * wy, z], 10, C.steel); S.line([xx - 36, -110, z + 6], [xx - 36, 110, z + 6], 9, C.steel, 20); }
          else { const h = Math.max(wy + 34, 120); for (let i = -2; i < 2; i++) S.line([xx, h * i / 2, z], [xx, h * (i + 1) / 2, z], 10, k === 'h' ? C.yel : C.steel); } }
        else if (k === 'rail') { for (const g of [-1, 1]) S.line([a[0] - 150 + (def.railX || 0), g * 112, 0], [a[0] - 150 + (def.railX || 0), g * 112, -Math.min(a[1], b[1])], 11, C.gry[2], 60); }
        else S.post(x, one ? -wy : 0, Math.max(-a[1], -b[1]));
      },
      disc(k, p, r) { if (k === 'd') S.disk(p[0], -p[1], r, -13, 13, C.red, -40); else S.barbell(p[0], -p[1], r, 132); },
      db(k, p) { for (const g of [-1, 1]) { if (one && g > 0) continue; S.dumbbell(v(p, g * wy), def.dbAxis || 'x'); } },
      kb(k, p, r) { S.ball(v(p, 0), r || 19, C.red[1], -16); S.line(v([p[0], p[1] - (r || 19)], -9), v([p[0], p[1] - (r || 19)], 9), 6, C.red[2], -18); },
      dot(k, p, r) { S.ball(v(p, 0), r || 6, C.yel); }, wall() {}, block(k, x, y, w, h) { S.box(x, x + w, -30, 30, -y - h, -y, null, 40); }, band(k, a, b) { S.line(v(a), v(b), 5, C.yel); }, stick(k, a, b) { S.line(v(a), v(b), 7, C.yel); }
    };
  }

  // ---------------------------------------------------------------- camera e disegno
  function camera(o) {
    const az = (o.az == null ? -46 : o.az) * Math.PI / 180, e = (o.el == null ? 17 : o.el) * Math.PI / 180, dist = 2000, c = o.center || [0, 0, 150];
    const d = [-Math.cos(e) * Math.cos(az), -Math.cos(e) * Math.sin(az), -Math.sin(e)], R = nrm(cross(d, [0, 0, 1])), U = cross(R, d);
    const cam = p => { const r = sub(p, c), z = dist + dot(r, d), k = dist / z; return [dot(r, R) * k, -dot(r, U) * k, z, k]; };
    cam.d = d; cam.eye = add(c, mul(d, -dist)); return cam;
  }
  function build(svg, def, eq) {
    svg.setAttribute('viewBox', '0 0 600 600');
    const three = def.d3, v3 = def.v3 || {}, cam = camera(three || v3), keys = three ? three.keys : def.keys;
    const lat = Object.assign({}, typeof v3.lat === 'function' ? v3.lat(eq) : v3.lat || {}), meta = Object.assign({ uni: v3.uni, oneHand: v3.oneHand, cableY: v3.cableY, ankleBar: v3.ankleBar, barX: v3.barX, handX: v3.handX, dbAxis: v3.dbAxis, railX: v3.railX });
    if (!three && eq === 'plate' && !v3.lat) { lat.w = 62; lat.e = 62; }
    const mus = three ? three.mus : musLift(Object.assign({}, def, { uni: v3.uni }));
    const fl = def.floor !== false, uni = three ? three.uni : v3.uni;
    const scene = t => {
      const S = Scene(cam); let J, J2, P;
      if (three) J = joints(poseAt(keys, t)); else { P = O.poseAt(def, t).P; if (v3.mirror) P = Object.assign({}, P, { armF: P.armN }); J2 = O.sideJoints(P); J = lift(J2, lat); }
      for (const s of ['L', 'R']) {
        const c = uni && s === (three ? 'R' : 'L') ? C.far : C.ink;
        S.cap(J['h' + s], J['k' + s], W.th, c, { key: 'th' + s, hinge: 6 }); S.cap(J['k' + s], J['a' + s], W.shn, c, { key: 'sh' + s, hinge: 5 }); S.cap(J['a' + s], J['t' + s], W.ft, c);
        S.cap(J['sh' + s], J['e' + s], W.ua, c, { key: 'ua' + s, hinge: 5 }); S.cap(J['e' + s], J['w' + s], W.fa, c, { key: 'fa' + s, hinge: 4 }); S.cap(J['w' + s], J['m' + s], W.ha, c);
      }
      S.L.push({ type: 'torso', z: (cam(J.p)[2] + cam(J.c)[2]) / 2, pts: [J.shL, J.shR, J.hL, J.hR], m: 24 }); S.cap(J.c, J.nb, 16, C.ink); S.ball(J.hd, N.head, C.ink); S.L[S.L.length - 1].head = 1;
      const body = S.L.length;
      if (three) { if (three.props) three.props(J, S, eq); } else if (def.props) { const A = Props3(S, meta, eq, lat); def.props(J2, A, A, P, eq); }
      S.L.slice(body).forEach(q => { if (q.type === 'cap' && q.bias != null) q.z = (cam(q.a)[2] + cam(q.b)[2]) / 2 + q.bias; });
      return { S, J, body };
    };
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const T = keys.reduce((a, k) => a + k[1] + k[2], 0), M = def.mat ? [def.mat[0], def.mat[1], -70, 70] : three && three.mat;
    const grow = (p, m) => { const q = cam(p), r = m * q[3]; x0 = Math.min(x0, q[0] - r); x1 = Math.max(x1, q[0] + r); y0 = Math.min(y0, q[1] - r); y1 = Math.max(y1, q[1] + r); };
    for (let i = 0; i < 16; i++) scene(T * i / 16).S.L.forEach(q => q.pts.forEach(p => grow(p, q.m)));
    if (M) [[M[0], M[2]], [M[1], M[2]], [M[0], M[3]], [M[1], M[3]]].forEach(p => grow([p[0], p[1], 0], 2));
    const s = Math.min(1.5, 556 / (x1 - x0), 556 / (y1 - y0)), g = el('g', { transform: `translate(${f1(300 - s * (x0 + x1) / 2)} ${f1(300 - s * (y0 + y1) / 2)}) scale(${(Math.round(s * 1000) / 1000)})` }, svg);
    const pt = q => f1(q[0]) + ',' + f1(q[1]), path = pts => 'M' + pts.map(p => pt(cam(p))).join(' L') + 'Z';
    if (M) el('path', { d: path([[M[0], M[2], 0], [M[1], M[2], 0], [M[1], M[3], 0], [M[0], M[3], 0]]), fill: '#E2E7F2', stroke: '#CDD5E6', 'stroke-width': 2, 'stroke-linejoin': 'round' }, g);
    const live = el('g', {}, g);
    return function frame(t) {
      const { S, J } = scene(t), L = S.L; live.replaceChildren();
      if (fl) {
        const sh = el('g', { opacity: .09 }, live), z0 = p => [p[0], p[1], 0];
        L.forEach(q => { if ((q.type === 'cap' || q.type === 'line') && q.w > 5) el('path', { d: `M${pt(cam(z0(q.a)))} L${pt(cam(z0(q.b)))}`, stroke: C.ink, 'stroke-width': f1(q.w), 'stroke-linecap': 'round' }, sh); });
        el('path', { d: `M${pt(cam(z0(J.p)))} L${pt(cam(z0(J.c)))}`, stroke: C.ink, 'stroke-width': 58, 'stroke-linecap': 'round' }, sh);
      }
      L.sort((a, b) => b.z - a.z);
      const paintMus = key => mus.filter(m => m.seg === key).forEach(m => {
        let A, B, w, off;
        if (key === 'torso') { A = J.p; B = J.c; w = 44; off = m.side === 'back' ? mul(J.front, -16) : m.side === 'left' ? mul(J.s, 30) : m.side === 'right' ? mul(J.s, -30) : mul(J.front, 16);
          if ((m.side === 'front' || m.side === 'back') && dot(off, cam.d) > 6) return; }   // il muscolo è dall'altra parte del busto
        else {
          const s2 = key.slice(-1), k0 = key.slice(0, 2), j = { th: ['h', 'k'], sh: ['k', 'a'], ua: ['sh', 'e'], fa: ['e', 'w'] }[k0]; A = J[j[0] + s2]; B = J[j[1] + s2]; w = k0 === 'th' || k0 === 'sh' ? 26 : 18;
          const d = nrm(sub(B, A)), hx = nrm(sub(J.h, mul(d, dot(J.h, d)))), fr = cross(hx, mul(d, -1)), g2 = s2 === 'L' ? 1 : -1;
          off = mul(m.side === 'in' ? mul(hx, -g2) : m.side === 'out' ? mul(hx, g2) : m.side === 'back' ? mul(fr, -1) : fr, w * .3);
        }
        const a = cam(add(mid(A, B, Math.max(0, m.t ? m.t[0] : .12)), off)), b = cam(add(mid(A, B, Math.min(1, m.t ? m.t[1] : .88)), off));
        el('path', { d: `M${pt(a)} L${pt(b)}`, stroke: C.mus, 'stroke-width': f1(w * .5 * a[3]), 'stroke-linecap': 'round', opacity: m.op || 1 }, live);
      });
      L.forEach(q => {
        if (q.type === 'torso') { const P = [J.shL, J.shR, J.hR, J.hL].map(cam), k = P[0][3], d = 'M' + P.map(pt).join(' L') + 'Z'; for (const [c, w] of [[C.paper, 45], [C.ink, 40]]) el('path', { d, fill: c, stroke: c, 'stroke-width': f1(w * k), 'stroke-linejoin': 'round' }, live); paintMus('torso'); }
        else if (q.type === 'ball') { const h = cam(q.p); el('circle', { cx: f1(h[0]), cy: f1(h[1]), r: f1((q.r + 2.5) * h[3]), fill: C.paper }, live); el('circle', { cx: f1(h[0]), cy: f1(h[1]), r: f1(q.r * h[3]), fill: q.col }, live); }
        else if (q.type === 'prism') q.faces.forEach(f => el('path', { d: path(f.pts), fill: f.col, stroke: f.col === C.red[0] || f.col === C.red[1] || f.col === C.red[2] ? '#B30022' : '#97A3C0', 'stroke-width': 1.3, 'stroke-linejoin': 'round' }, live));
        else { const A = cam(q.a), B = cam(q.b), d = `M${pt(A)} L${pt(B)}`, k = (A[3] + B[3]) / 2;
          if (q.type === 'cap') el('path', { d, stroke: C.paper, 'stroke-width': f1((q.w + 5) * k), 'stroke-linecap': 'round' }, live);
          el('path', { d, stroke: q.col, 'stroke-width': f1(q.w * k), 'stroke-linecap': 'round' }, live);
          if (q.key) paintMus(q.key); if (q.hinge) el('circle', { cx: f1(B[0]), cy: f1(B[1]), r: f1(q.hinge * k), fill: C.paper }, live); }
      });
    };
  }

  const live = new Set(); let raf = 0; const t0 = performance.now();
  function loop(now) { raf = 0; for (const a of live) { if (!a.svg.isConnected) { live.delete(a); continue; } a.frame((now - t0) / 1000); } if (live.size) raf = requestAnimationFrame(loop); }
  /** def: voce di anim.js; eq: carico mostrato. opts.still = fotogramma fermo, opts.t = istante. */
  function mount(host, def, eq, opts) {
    if (!def || !host) return false; opts = opts || {};
    const svg = el('svg', { class: 'sanim anim-svg', role: 'img', fill: 'none', 'aria-label': 'Animazione in prospettiva' });
    host.innerHTML = ''; host.appendChild(svg);
    const frame = build(svg, def, eq);
    if (opts.t != null) { frame(opts.t); return true; }
    const K = def.d3 ? def.d3.keys : def.keys, last = def.still != null && !def.d3 ? def.still : K.length > 2 ? 2 : 1;
    if (opts.still) { let t = 0; for (let i = 0; i <= last && i < K.length; i++) t += K[i][1] + (i < last ? K[i][2] : .01); frame(t); return true; }
    frame((performance.now() - t0) / 1000); live.add({ svg, frame }); if (!raf) raf = requestAnimationFrame(loop);
    return true;
  }
  if (O) O.nrm3 = a => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
  root.Omino3D = { mount };
})(typeof window !== 'undefined' ? window : globalThis);
