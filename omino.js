/* Palestra (motore dell'omino a cerniere, preso dall'app Stretching) — motore delle animazioni delle posizioni.
   Figura femminile neutra disegnata in SVG, con contorno unico, chiaroscuro sfumato e il muscolo allungato in vermiglio.
   Ogni esercizio (anim-defs.js) descrive alcune pose chiave; il motore le interpola in modo morbido
   (le parti distali seguono quelle prossimali con un piccolo ritardo, il busto respira durante le tenute).
   Disegni originali: nessuna immagine esterna. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const C = { skin: '#DEDBD5', far: '#C7C4BE', edge: '#A9B2C8', hair: '#75726C', hairFar: '#67645E',
    red: '#FF2E7E', redDark: '#8F361E', redLight: '#E6A08A', prop: '#C3CADB', propEdge: '#A9B2C8', propLight: '#C3CADB', wood: '#FFC20E', woodEdge: '#D9A200' };
  const D2R = Math.PI / 180;
  const LEN = { torso: 150, neck: 18, head: 60, thigh: 140, shin: 128, foot: 34, ua: 82, fa: 70, hand: 17 };

  // ---------------------------------------------------------------- geometria
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (a, k) => [a[0] * k, a[1] * k], len = a => Math.hypot(a[0], a[1]);
  const nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
  const perp = a => [-a[1], a[0]];                       // rotazione oraria di 90° (y verso il basso)
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const lerp = (a, b, t) => a + (b - a) * t, lerpP = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const dir = a => [Math.sin(a * D2R), -Math.cos(a * D2R)]; // 0° = su, 90° = destra
  const angOf = (p, q) => Math.atan2(q[0] - p[0], -(q[1] - p[1])) / D2R;
  const f = n => (Math.round(n * 10) / 10).toString();
  const easeIO = t => (1 - Math.cos(Math.PI * clamp(t, 0, 1))) / 2;   // sinusoidale: partenza e arrivo dolci
  const LIGHT = nrm([-.45, -.9]);

  function smooth(pts, closed) {
    const n = pts.length; if (n < 2) return '';
    const P = i => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
    let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      const c1 = add(p1, mul(sub(p2, p0), 1 / 6)), c2 = sub(p2, mul(sub(p3, p1), 1 / 6));
      d += ` C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`;
    }
    return d + (closed ? 'Z' : '');
  }
  function widthAt(spec, t) {
    if (t <= spec[0][0]) return [spec[0][1], spec[0][2]];
    for (let i = 1; i < spec.length; i++) if (t <= spec[i][0]) {
      const a = spec[i - 1], b = spec[i], k = (t - a[0]) / (b[0] - a[0]);
      return [lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
    }
    const z = spec[spec.length - 1]; return [z[1], z[2]];
  }

  /** Segmento: linea retta (p1→p2) o curva (spina), con la sua tabella di larghezze. frame(t) → [centro, normale verso il lato A]. */
  function straightSeg(p1, p2, spec, sA, wk) {
    const d = nrm(sub(p2, p1)), n = mul(perp(d), sA), L = len(sub(p2, p1));
    return { spec, wk: wk || 1, L, frame: t => [add(p1, mul(d, L * t)), n], tan: () => d };
  }
  function curveSeg(p1, ctrl, p2, spec, sA, wk) {
    const B = t => { const u = 1 - t; return add(add(mul(p1, u * u), mul(ctrl, 2 * u * t)), mul(p2, t * t)); };
    const T = t => nrm(add(mul(sub(ctrl, p1), 2 * (1 - t)), mul(sub(p2, ctrl), 2 * t)));
    return { spec, wk: wk || 1, L: len(sub(p2, p1)), tan: T,
      frame: t => { const tc = clamp(t, 0, 1), c = B(tc), d = T(tc), n = mul(perp(d), sA);
        return [t < 0 ? add(c, mul(d, t * len(sub(ctrl, p1)) * 2)) : t > 1 ? add(c, mul(d, (t - 1) * len(sub(p2, ctrl)) * 2)) : c, n]; } };
  }
  const W = (seg, t) => { const w = widthAt(seg.spec, t); return [w[0] * seg.wk, w[1] * seg.wk]; };
  function atSeg(seg, t, k) { const [c, n] = seg.frame(t), w = W(seg, t); return add(c, mul(n, k >= 0 ? w[0] * k : w[1] * k)); }
  function outline(seg) {
    const A = [], Bs = [], sp = seg.spec;
    for (const row of sp) { const [c, n] = seg.frame(row[0]), w = W(seg, row[0]); A.push(add(c, mul(n, w[0]))); Bs.push(add(c, mul(n, -w[1]))); }
    const [c0] = seg.frame(sp[0][0]), [c1] = seg.frame(sp[sp.length - 1][0]);
    const d0 = seg.tan(0), d1 = seg.tan(1);
    const w0 = Math.min(...W(seg, sp[0][0])) * (seg.cap0 == null ? 1 : seg.cap0), w1 = Math.min(...W(seg, sp[sp.length - 1][0]));
    return smooth([add(c0, mul(d0, -w0 * .55))].concat(A, [add(c1, mul(d1, w1 * .55))], Bs.reverse()), true);
  }
  function band(seg, t0, t1, kOut, kIn, belly) {
    const O = [], I = [], N = 16;
    for (let i = 0; i <= N; i++) {
      const t = lerp(t0, t1, i / N), s = Math.sin(Math.PI * i / N);
      const ki = belly ? lerp(kOut, kIn, Math.pow(s, .75)) : kIn;
      O.push(atSeg(seg, t, kOut)); I.push(atSeg(seg, t, ki));
    }
    return smooth(O.concat(I.reverse()), true);
  }
  const groove = (seg, pts) => smooth(pts.map(([t, k]) => atSeg(seg, t, k)), false);

  /** IK a due ossa: da a verso target; bend +1 = articolazione intermedia ruotata in senso orario. */
  function ik(a, target, l1, l2, bend) {
    const d = sub(target, a), D = Math.max(1, Math.min(len(d), l1 + l2 - .5));
    const base = Math.atan2(d[1], d[0]);
    const A = Math.acos(clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1));
    const ang = base + (bend || 1) * A;
    const m = [a[0] + Math.cos(ang) * l1, a[1] + Math.sin(ang) * l1];
    const e = add(m, mul(nrm(sub(target, m)), l2));
    return [m, e];
  }

  // ---------------------------------------------------------------- tabelle delle sagome (A = davanti o lato esterno)
  const S = {
    // vista laterale
    torso: [[-.13, 14, 25], [-.02, 20, 37], [.1, 22, 36], [.24, 21, 24], [.38, 21, 19], [.5, 24, 20], [.6, 30, 22], [.69, 33, 24], [.78, 29, 26], [.88, 24, 26], [.97, 18, 23], [1.04, 10, 13]],
    thigh: [[-.04, 19, 30], [.08, 23, 31], [.24, 25, 28], [.45, 26, 23], [.66, 24, 19], [.83, 21, 16], [.93, 18, 15], [1, 13, 14]],
    shin: [[0, 13, 15], [.08, 12, 19], [.22, 11, 23], [.4, 10, 19], [.62, 9, 13], [.85, 8, 9], [1, 8, 8]],
    foot: [[-.22, 7, 9], [0, 8, 9], [.35, 7, 7], [.75, 5, 6], [1, 4, 4]],
    head: [[0, 8, 9], [.1, 15, 12], [.28, 23, 22], [.52, 24, 27], [.76, 21, 27], [.92, 14, 20], [1, 7, 10]],
    neck: [[0, 12, 11], [1, 9, 9]],
    ua: [[0, 15, 15], [.18, 13, 15], [.45, 13, 11], [.8, 10, 9], [1, 9, 8]],
    fa: [[0, 10, 9], [.22, 11, 11], [.6, 8, 8], [.92, 6, 6], [1, 5, 5]],
    hand: [[0, 6, 6], [.55, 7, 6], [1, 4, 4]],
    // vista frontale (A = lato esterno, B = interno)
    ftorso: [[.1, 44, 44], [.14, 54, 54], [.24, 47, 47], [.32, 39, 39], [.46, 41, 41], [.6, 46, 46], [.74, 48, 48], [.86, 50, 50], [.95, 44, 44], [1.04, 14, 14]],
    fthigh: [[0, 26, 22], [.1, 28, 29], [.3, 27, 27], [.55, 23, 22], [.76, 19, 20], [.9, 15, 18], [1, 13, 13]],
    fshin: [[0, 14, 14], [.14, 17, 17], [.32, 16, 15], [.6, 11, 11], [.88, 8, 8], [1, 9, 9]],
    ffoot: [[0, 10, 10], [.5, 10, 9], [1, 6, 6]],
    fhead: [[0, 9, 9], [.12, 17, 17], [.38, 23, 23], [.66, 24, 24], [.88, 19, 19], [1, 9, 9]],
    fneck: [[0, 14, 14], [1, 11, 11]],
    fua: [[0, 14, 14], [.22, 13, 13], [.6, 10, 10], [1, 9, 9]],
    ffa: [[0, 9, 9], [.3, 10, 10], [.8, 7, 7], [1, 6, 6]]
  };
  // solchi anatomici sfumati (linee morbide), per tipo di segmento
  const G = {
    torso: [[[.24, .72], [.38, .78], [.52, .72]], [[.48, -.55], [.62, -.5], [.78, -.65]], [[-.1, -.5], [.02, -.82], [.14, -.6]]],
    thigh: [[[.12, .35], [.45, .3], [.84, .45]], [[.2, -.5], [.45, -.35], [.7, -.3]]],
    shin: [[[.06, -.5], [.22, -.52], [.42, -.32], [.6, -.08]], [[.15, .3], [.5, .25], [.85, .2]]],
    ua: [[[.05, .8], [.25, .2], [.42, -.4]], [[.35, -.6], [.6, -.5], [.85, -.4]]],
    ftorso: [[[.5, 0], [.38, 0], [.26, 0]], [[.5, -.68], [.36, -.66], [.25, -.55]], [[.5, .68], [.36, .66], [.25, .55]], [[.82, -.8], [.71, -.62], [.7, -.2]], [[.82, .8], [.71, .62], [.7, .2]], [[.95, -.8], [.92, -.27], [.94, 0], [.92, .27], [.95, .8]]],
    fthigh: [[[.36, .5], [.6, .45], [.86, .52]], [[.66, -.78], [.82, -.32], [.96, -.6]], [[.4, .05], [.65, .02], [.88, 0]]],
    fshin: [[[.1, -.85], [.28, -.55], [.46, -.7]], [[.1, .85], [.26, .6], [.42, .72]]],
    fua: [[[0, .9], [.3, .3], [.45, -.4]]]
  };

  // ---------------------------------------------------------------- disegno a strati
  let uid = 0;
  function el(tag, attrs, parent) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function defsFor(svg) {
    const id = svg.__id, d = el('defs', {}, svg);
    const mk = (n, sd) => { const fl = el('filter', { id: id + n, x: '-25%', y: '-25%', width: '150%', height: '150%' }, d); el('feGaussianBlur', { stdDeviation: sd }, fl); };
    mk('blur', 4.5); mk('soft', 2.2); mk('groove', 1.8);
    const mg = el('linearGradient', { id: id + 'mg', x1: '0', y1: '0', x2: '1', y2: '1' }, d);
    el('stop', { offset: '0%', 'stop-color': C.redLight }, mg); el('stop', { offset: '50%', 'stop-color': C.red }, mg); el('stop', { offset: '100%', 'stop-color': C.redDark }, mg);
    const fl = el('radialGradient', { id: id + 'fl', cx: '50%', cy: '50%', r: '50%' }, d);
    el('stop', { offset: '0%', 'stop-color': 'rgba(38,38,36,.26)' }, fl); el('stop', { offset: '100%', 'stop-color': 'rgba(38,38,36,0)' }, fl);
    return d;
  }
  function Figure(svg, defs, parent, o) {
    o = o || {};
    const id = svg.__id + 'f' + (++uid), sid = svg.__id;
    const root = el('g', { opacity: o.opacity == null ? 1 : o.opacity }, parent);
    const clip = el('clipPath', { id: id + 'c' }, defs);
    const gO = el('g', {}, root), gF = el('g', {}, root);
    const gS = el('g', { 'clip-path': `url(#${id}c)` }, root), gSb = el('g', { filter: `url(#${sid}blur)` }, gS);
    const gM = el('g', { 'clip-path': `url(#${id}c)` }, root), gD0 = el('g', { 'clip-path': `url(#${id}c)` }, root), gD = el('g', { filter: `url(#${sid}groove)` }, gD0);
    const gH = el('g', {}, root);
    const parts = {}, get = (k, mk) => parts[k] || (parts[k] = mk());
    const skin = o.skin || C.skin, used = new Set();
    return {
      begin() { used.clear(); },
      end() { for (const k in parts) if (!used.has(k)) { const p = parts[k]; (p.nodeType ? [p] : Object.values(p)).forEach(n => n.setAttribute('d', '')); } },
      part(k, d) {
        used.add(k);
        const p = get(k, () => ({ o: el('path', { fill: C.edge, stroke: C.edge, 'stroke-width': 3, 'stroke-linejoin': 'round' }, gO), f: el('path', { fill: skin }, gF), c: el('path', {}, clip) }));
        p.o.setAttribute('d', d); p.f.setAttribute('d', d); p.c.setAttribute('d', d);
      },
      hair(k, d) { used.add('h' + k); const p = get('h' + k, () => el('path', { fill: o.far ? C.hairFar : C.hair, stroke: C.edge, 'stroke-width': 1.3, 'stroke-linejoin': 'round' }, gH)); p.setAttribute('d', d); },
      shade(k, d) { used.add('s' + k); const p = get('s' + k, () => el('path', { fill: 'rgba(66,63,58,.3)' }, gSb)); p.setAttribute('d', d); },
      light(k, d) { used.add('l' + k); const p = get('l' + k, () => el('path', { fill: 'rgba(255,255,255,.55)' }, gSb)); p.setAttribute('d', d); },
      muscle(k, d, op) { used.add('m' + k); const p = get('m' + k, () => el('path', { fill: `url(#${sid}mg)`, filter: `url(#${sid}soft)` }, gM)); p.setAttribute('d', d); p.setAttribute('opacity', op == null ? 1 : op); },
      line(k, d, w, eye) { used.add('d' + k); const p = get('d' + k, () => el('path', { fill: 'none', stroke: eye ? 'rgba(70,68,62,.55)' : 'rgba(78,74,68,.2)', 'stroke-width': eye ? 1.6 : 4.5 * (w || 1), 'stroke-linecap': 'round' }, eye ? gD0 : gD)); p.setAttribute('d', d); }
    };
  }
  function drawSeg(F, k, seg, kind) {
    F.part(k, outline(seg));
    const sp = seg.spec, t0 = sp[0][0], t1 = sp[sp.length - 1][0];
    const n = seg.frame(.5)[1], sh = dot(n, LIGHT) > 0 ? -1 : 1;     // ombra sul lato opposto alla luce
    F.shade(k, band(seg, t0, t1, sh * 1.15, sh * -.05, false));
    F.light(k, band(seg, t0 + .08, t1 - .08, -sh * .8, -sh * .38, true));
    (G[kind] || []).forEach((g, i) => F.line(k + 'g' + i, groove(seg, g), 1));
  }

  // ---------------------------------------------------------------- scheletri
  function resolve(J, ref) {
    if (Array.isArray(ref) && typeof ref[0] === 'number') return ref;
    if (typeof ref === 'string') return J[ref];
    if (Array.isArray(ref)) {
      if (ref[0] === 'mix') return add(lerpP(J[ref[1]], J[ref[2]], ref[3]), [ref[4] || 0, ref[5] || 0]);
      return add(J[ref[0]], [ref[1] || 0, ref[2] || 0]);
    }
    return [0, 0];
  }
  /** Vista laterale, la figura guarda a destra. */
  function sideJoints(P) {
    const J = {}, tk = P.tk == null ? 1 : P.tk;
    const root = P.root;
    const tl = LEN.torso * tk, td = dir(P.torso);
    J.pelvis = root; J.sh = add(root, mul(td, tl));
    const arch = P.arch || 0;
    J.spineCtrl = add(lerpP(J.pelvis, J.sh, .5), mul(perp(td), tl * arch / 230));
    const endTan = nrm(sub(J.sh, J.spineCtrl));
    const hd = P.headA != null ? dir(P.headA) : dir(angOf([0, 0], endTan) + (P.head || 0));
    J.nb = add(J.sh, mul(hd, LEN.neck)); J.headTop = add(J.nb, mul(hd, LEN.head * (P.hk || 1)));
    J.hd = hd;
    const OFF = [-7, -4];
    J.hipN = root; J.hipF = add(root, OFF); J.shN = J.sh; J.shF = add(J.sh, OFF);
    const leg = (s, L) => {
      const hip = J['hip' + s];
      let knee, ankle;
      if (L.ik) { [knee, ankle] = ik(hip, resolve(J, L.ik), LEN.thigh * (L.thK || 1), LEN.shin * (L.shK || 1), L.bend || -1); }
      else {
        const ta = Array.isArray(L.th) ? angOf(hip, resolve(J, L.th)) : L.th;
        knee = add(hip, mul(dir(ta), LEN.thigh * (L.thK || 1)));
        const sa = Array.isArray(L.sh) ? angOf(knee, resolve(J, L.sh)) : (L.sh == null ? ta : L.sh);
        ankle = add(knee, mul(dir(sa), LEN.shin * (L.shK || 1)));
      }
      const fa = L.ft != null ? L.ft : angOf(knee, ankle) - 90;
      J['knee' + s] = knee; J['ankle' + s] = ankle; J['toe' + s] = add(ankle, mul(dir(fa), LEN.foot * (L.fk || 1)));
    };
    const arm = (s, A) => {
      const sh = J['sh' + s];
      let el2, wr;
      if (A.ik) { [el2, wr] = ik(sh, resolve(J, A.ik), LEN.ua, LEN.fa, A.bend || 1); }
      else { el2 = add(sh, mul(dir(A.ua), LEN.ua)); wr = add(el2, mul(dir(A.fa == null ? A.ua : A.fa), LEN.fa)); }
      const ha = A.ha != null ? A.ha : angOf(el2, wr);
      J['elbow' + s] = el2; J['wrist' + s] = wr; J['hand' + s] = add(wr, mul(dir(ha), LEN.hand));
    };
    leg('F', P.legF || P.legN); leg('N', P.legN);
    if (P.legF && !P.legF.ik && P.legN.ik === undefined) { /* niente */ }
    arm('N', P.armN); arm('F', P.armF || P.armN);
    return J;
  }
  /** Vista frontale (o dall'alto per le posizioni a terra). L = sinistra dello schermo. */
  function frontJoints(P) {
    const J = {}, tk = P.tk == null ? 1 : P.tk;
    const root = P.root, td = dir(P.torso), r = perp([0, -1]);
    const pr = dir((P.pa != null ? P.pa : P.torso * .25) + 90);         // asse delle anche
    J.pelvis = root; J.up = td; J.right = dir(P.torso + 90);
    J.hipL = add(root, mul(pr, -29)); J.hipR = add(root, mul(pr, 29));
    J.sh = add(root, mul(td, LEN.torso * tk));
    J.shC = add(root, mul(td, LEN.torso * tk * .9));
    const sr = dir(P.torso + 90);
    J.shL = add(J.shC, mul(sr, -50)); J.shR = add(J.shC, mul(sr, 50));
    const hk = P.hk == null ? (tk < 0 ? -1 : 1) : P.hk;
    const hd = dir(P.torso + (P.head || 0));
    J.nb = add(J.sh, mul(hd, LEN.neck * Math.sign(hk || 1))); J.headTop = add(J.nb, mul(hd, LEN.head * hk));
    J.hd = mul(hd, Math.sign(hk || 1));
    const leg = (s, L) => {
      const hip = J['hip' + s], bend = L.bend || (s === 'L' ? 1 : -1);
      let knee, ankle;
      if (L.ik) [knee, ankle] = ik(hip, resolve(J, L.ik), LEN.thigh * (L.thK || 1), LEN.shin * (L.shK || 1), bend);
      else if (L.knee) { ankle = resolve(J, L.ankle); J['ankle' + s] = ankle; knee = resolve(J, L.knee); }
      else {
        const ta = L.th; knee = add(hip, mul(dir(ta), LEN.thigh * (L.thK || 1)));
        ankle = add(knee, mul(dir(L.sh == null ? ta : L.sh), LEN.shin * (L.shK || 1)));
      }
      const fa = L.ft != null ? L.ft : angOf(knee, ankle) + (s === 'L' ? 70 : -70);
      J['knee' + s] = knee; J['ankle' + s] = ankle; J['toe' + s] = add(ankle, mul(dir(fa), LEN.foot * (L.fk == null ? .8 : L.fk)));
    };
    const arm = (s, A) => {
      const sh = J['sh' + s];
      let el2, wr;
      if (A.ik) [el2, wr] = ik(sh, resolve(J, A.ik), LEN.ua * (A.uk || 1), LEN.fa * (A.fk || 1), A.bend || (s === 'L' ? 1 : -1));
      else { el2 = add(sh, mul(dir(A.ua), LEN.ua * (A.uk || 1))); wr = add(el2, mul(dir(A.fa == null ? A.ua : A.fa), LEN.fa * (A.fk || 1))); }
      J['elbow' + s] = el2; J['wrist' + s] = wr; J['hand' + s] = add(wr, mul(nrm(sub(wr, el2)), LEN.hand * .8));
    };
    leg('L', P.legL); leg('R', P.legR || mirrorLeg(P.legL));
    arm('L', P.armL); arm('R', P.armR || mirrorArm(P.armL));
    return J;
  }
  const mirrorLeg = L => Object.assign({}, L, L.th != null ? { th: -L.th, sh: L.sh == null ? null : -L.sh } : {}, L.ft != null ? { ft: -L.ft } : {}, { bend: L.bend ? -L.bend : undefined });
  const mirrorArm = A => Object.assign({}, A, A.ua != null ? { ua: -A.ua, fa: A.fa == null ? null : -A.fa } : {}, { bend: A.bend ? -A.bend : undefined });

  // ---------------------------------------------------------------- disegno della figura
  function sideSegs(J, P, breath) {
    const s = {};
    const tw = 1 + breath * .025;
    s.torso = curveSeg(J.pelvis, J.spineCtrl, J.sh, S.torso, 1, tw);
    s.neck = straightSeg(add(J.sh, mul(J.hd, -6)), J.nb, S.neck, 1);
    s.head = straightSeg(J.nb, J.headTop, S.head, 1);
    for (const x of ['N', 'F']) {
      s['thigh' + x] = straightSeg(J['hip' + x], J['knee' + x], S.thigh, -1);
      s['shin' + x] = straightSeg(J['knee' + x], J['ankle' + x], S.shin, -1);
      s['foot' + x] = straightSeg(J['ankle' + x], J['toe' + x], S.foot, -1);
      s['ua' + x] = straightSeg(J['sh' + x], J['elbow' + x], S.ua, -1);
      s['fa' + x] = straightSeg(J['elbow' + x], J['wrist' + x], S.fa, -1);
      s['hand' + x] = straightSeg(J['wrist' + x], J['hand' + x], S.hand, -1);
    }
    return s;
  }
  function frontSegs(J, P, breath) {
    const s = {}, tw = 1 + breath * .02;
    s.torso = straightSeg(add(J.pelvis, mul(J.up, -8 * Math.sign(P.tk == null ? 1 : P.tk))), J.sh, S.ftorso, 1, tw); s.torso.cap0 = .25;
    s.neck = straightSeg(add(J.sh, mul(J.hd, -4)), J.nb, S.fneck, 1);
    s.head = straightSeg(J.nb, J.headTop, S.fhead, 1);
    const lat = { L: mul(J.right, -1), R: J.right };
    for (const x of ['L', 'R']) {
      const sg = (a, b) => (dot(perp(nrm(sub(b, a))), lat[x]) > 0 ? 1 : -1);   // lato A verso l'esterno
      s['thigh' + x] = straightSeg(J['hip' + x], J['knee' + x], S.fthigh, sg(J['hip' + x], J['knee' + x]));
      s['shin' + x] = straightSeg(J['knee' + x], J['ankle' + x], S.fshin, sg(J['knee' + x], J['ankle' + x]));
      s['foot' + x] = straightSeg(J['ankle' + x], J['toe' + x], S.ffoot, 1);
      s['ua' + x] = straightSeg(J['sh' + x], J['elbow' + x], S.fua, sg(J['sh' + x], J['elbow' + x]));
      s['fa' + x] = straightSeg(J['elbow' + x], J['wrist' + x], S.ffa, 1);
    }
    return s;
  }
  function drawSide(Ffar, Fn, J, P, segs, def) {
    Ffar.begin(); Fn.begin();
    for (const F of [Ffar]) {
      drawSeg(F, 'ua', segs.uaF, 'ua'); drawSeg(F, 'fa', segs.faF, 'fa'); F.part('hand', outline(segs.handF));
      drawSeg(F, 'thigh', segs.thighF, 'thigh'); drawSeg(F, 'shin', segs.shinF, 'shin'); drawSeg(F, 'foot', segs.footF, 'foot');
    }
    const F = Fn;
    const armFront = !P.armBehind;
    if (!armFront) { drawSeg(F, 'ua', segs.uaN, 'ua'); drawSeg(F, 'fa', segs.faN, 'fa'); F.part('hand', outline(segs.handN)); }
    drawSeg(F, 'torso', segs.torso, 'torso');
    drawSeg(F, 'neck', segs.neck, 'neck');
    drawSeg(F, 'head', segs.head, 'head');
    drawSeg(F, 'thigh', segs.thighN, 'thigh'); drawSeg(F, 'shin', segs.shinN, 'shin'); drawSeg(F, 'foot', segs.footN, 'foot');
    if (armFront) { drawSeg(F, 'ua', segs.uaN, 'ua'); drawSeg(F, 'fa', segs.faN, 'fa'); F.part('hand', outline(segs.handN)); }
    // viso e capelli
    const h = segs.head;
    F.line('eye', smooth([atSeg(h, .55, .66), atSeg(h, .54, .84)], false), 1, true);
    F.line('ear', groove(h, [[.4, -.12], [.47, -.3], [.58, -.12]]), .3);
    F.hair('cap', smooth([atSeg(h, .36, -.93), atSeg(h, .6, -1.04), atSeg(h, .84, -1.05), atSeg(h, 1.04, 0), atSeg(h, .9, 1.05), atSeg(h, .8, .45), atSeg(h, .72, -.15), atSeg(h, .55, -.45), atSeg(h, .4, -.55)], true));
    const anc = atSeg(h, .7, -.9), down = [0, 1], back = mul(h.frame(.5)[1], -1);
    const hz = 1 - Math.abs(J.hd[1]);                 // testa orizzontale (sdraiata): la coda resta lungo la nuca
    const tdir = nrm(add(add(mul(down, .75 * (1 - hz) + .08 * hz), mul(back, .55 * (1 - hz))), mul(J.hd, -.95 * hz)));
    F.hair('tail', outline(straightSeg(anc, add(anc, mul(tdir, 44)), [[0, 8, 8], [.35, 10, 9], [.8, 6, 5], [1, 2, 2]], 1)));
    // muscoli
    (def.muscles || []).forEach((m, i) => {
      const seg = segs[m.seg], Fm = /F$/.test(m.seg) ? Ffar : Fn;
      if (!seg) return;
      const op = typeof m.op === 'function' ? m.op(P) : (m.op == null ? 1 : m.op);
      Fm.muscle('mu' + i, op > .01 ? band(seg, m.t[0], m.t[1], m.k[0], m.k[1], m.belly !== false) : '', op);
    });
    Ffar.end(); Fn.end();
  }
  function drawFront(F, J, P, segs, def) {
    F.begin();
    const order = P.armsBehind ? ['arms', 'torso', 'legs', 'head'] : ['torso', 'legs', 'head', 'arms'];
    if (P.legsBehind) { order.splice(order.indexOf('legs'), 1); order.unshift('legs'); }
    for (const o of order) {
      if (o === 'torso') drawSeg(F, 'torso', segs.torso, 'ftorso');
      if (o === 'legs') for (const x of ['L', 'R']) { drawSeg(F, 'thigh' + x, segs['thigh' + x], 'fthigh'); drawSeg(F, 'shin' + x, segs['shin' + x], 'fshin'); drawSeg(F, 'foot' + x, segs['foot' + x], 'ffoot'); }
      if (o === 'head') {
        drawSeg(F, 'neck', segs.neck, 'fneck'); drawSeg(F, 'head', segs.head, 'fhead');
        const h = segs.head, back = P.back;
        const earL = atSeg(h, .5, -1.02), earR = atSeg(h, .5, 1.02);
        if (!back) F.part('earL', outline(straightSeg(add(earL, mul(J.hd, -6)), add(earL, mul(J.hd, 8)), [[0, 3, 4], [.5, 5, 4], [1, 3, 3]], 1)));
        if (!back) F.part('earR', outline(straightSeg(add(earR, mul(J.hd, -6)), add(earR, mul(J.hd, 8)), [[0, 4, 3], [.5, 4, 5], [1, 3, 3]], 1)));
        if (back) F.hair('cap', outline(straightSeg(atSeg(h, .2, 0), atSeg(h, 1.04, 0), [[0, 20, 20], [.3, 25, 25], [.7, 24, 24], [1, 10, 10]], 1)));
        else {
          F.hair('cap', smooth([atSeg(h, .5, 1.04), atSeg(h, .72, 1.04), atSeg(h, .9, 1.03), atSeg(h, 1.04, 0), atSeg(h, .9, -1.03), atSeg(h, .72, -1.04), atSeg(h, .5, -1.04), atSeg(h, .66, -.67), atSeg(h, .76, 0), atSeg(h, .66, .67)], true));
          F.line('eyeL', smooth([atSeg(h, .5, -.52), atSeg(h, .51, -.26)], false), 1, true);
          F.line('eyeR', smooth([atSeg(h, .5, .52), atSeg(h, .51, .26)], false), 1, true);
          F.line('mouth', smooth([atSeg(h, .24, -.22), atSeg(h, .23, 0), atSeg(h, .24, .22)], false), .3);
        }
        F.hair('bun', outline(straightSeg(atSeg(h, 1, 0), add(atSeg(h, 1, 0), mul(J.hd, 18)), [[0, 9, 9], [.45, 13, 13], [1, 5, 5]], 1)));
      }
      if (o === 'arms') for (const x of ['L', 'R']) {
        drawSeg(F, 'ua' + x, segs['ua' + x], 'fua'); drawSeg(F, 'fa' + x, segs['fa' + x], 'ffa');
        F.part('hand' + x, outline(straightSeg(J['wrist' + x], J['hand' + x], [[0, 7, 7], [.5, 8, 8], [1, 5, 5]], 1)));
      }
    }
    (def.muscles || []).forEach((m, i) => {
      const seg = segs[m.seg]; if (!seg) return;
      const op = typeof m.op === 'function' ? m.op(P) : (m.op == null ? 1 : m.op);
      F.muscle('mu' + i, op > .01 ? band(seg, m.t[0], m.t[1], m.k[0], m.k[1], m.belly !== false) : '', op);
    });
    F.end();
  }

  // ---------------------------------------------------------------- stile "manichino" (0.4.2)
  // Omino stilizzato: arti semplici a capsula, articolazioni come cerniere interne, muscolo allungato in vermiglio.
  const MQ = { ink: '#0B1F4B', far: '#9AA6C6', hinge: '#F5F7FC', hingeFar: '#E4E9F4',
    w: { torso: 44, neck: 15, thigh: 30, shin: 22, foot: 12, ua: 20, fa: 16, hand: 11, ftorso: 18 }, head: 27 };
  function Mannequin(parent, o) {
    o = o || {};
    const g = el('g', { opacity: o.opacity == null ? 1 : o.opacity }, parent);
    let col = MQ.ink, hc = MQ.hinge;
    const api = {
      begin() { g.replaceChildren(); },
      end() {},
      tone(far) { col = far ? MQ.far : MQ.ink; hc = far ? MQ.hingeFar : MQ.hinge; },
      // ogni pezzo ha un sottile bordo color carta: dove gli arti si sovrappongono restano distinti
      cap(a, b, w) { const d = `M${f(a[0])},${f(a[1])} L${f(b[0])},${f(b[1])}`; el('path', { d, stroke: MQ.hinge, 'stroke-width': f(w + 5), 'stroke-linecap': 'round', fill: 'none' }, g); el('path', { d, stroke: col, 'stroke-width': f(w), 'stroke-linecap': 'round', fill: 'none' }, g); },
      curve(a, c, b, w) { const d = `M${f(a[0])},${f(a[1])} Q${f(c[0])},${f(c[1])} ${f(b[0])},${f(b[1])}`; el('path', { d, stroke: MQ.hinge, 'stroke-width': f(w + 5), 'stroke-linecap': 'round', fill: 'none' }, g); el('path', { d, stroke: col, 'stroke-width': f(w), 'stroke-linecap': 'round', fill: 'none' }, g); },
      poly(pts, w) { const d = 'M' + pts.map(p => f(p[0]) + ',' + f(p[1])).join(' L') + 'Z'; el('path', { d, fill: MQ.hinge, stroke: MQ.hinge, 'stroke-width': f(w + 5), 'stroke-linejoin': 'round' }, g); el('path', { d, fill: col, stroke: col, 'stroke-width': f(w), 'stroke-linejoin': 'round' }, g); },
      disc(c, r) { el('circle', { cx: f(c[0]), cy: f(c[1]), r: f(r + 2.5), fill: MQ.hinge }, g); el('circle', { cx: f(c[0]), cy: f(c[1]), r: f(r), fill: col }, g); },
      hinge(c, r) { el('circle', { cx: f(c[0]), cy: f(c[1]), r: f(r || 5), fill: hc }, g); },
      muscle(seg, m, w, P) {
        const op = typeof m.op === 'function' ? m.op(P) : (m.op == null ? 1 : m.op);
        if (!seg || op <= .01) return;
        const sg = Math.sign(m.k[0] || 1), t0 = Math.max(m.t[0], 0), t1 = Math.min(m.t[1], 1), pts = [];
        for (let i = 0; i <= 10; i++) { const [c, n] = seg.frame(lerp(t0, t1, i / 10)); pts.push(add(c, mul(n, sg * w * .24))); }
        el('path', { d: 'M' + pts.map(p => f(p[0]) + ',' + f(p[1])).join(' L'), stroke: C.red, 'stroke-width': f(w * .44), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none', opacity: f(op) }, g);
      }
    };
    return api;
  }
  function paintSideM(Mq, J, P, def, breath) {
    const segs = sideSegs(J, P, 0), W = MQ.w, mus = def.muscles || [];
    const mOn = key => mus.forEach(m => { if (m.seg === key) Mq.muscle(segs[key], m, key === 'torso' ? W.torso : W[key.replace(/[NF]$/, '')], P); });
    Mq.begin();
    const limbArm = x => { Mq.cap(J['sh' + x], J['elbow' + x], W.ua); mOn('ua' + x); Mq.cap(J['elbow' + x], J['wrist' + x], W.fa); mOn('fa' + x); Mq.cap(J['wrist' + x], J['hand' + x], W.hand); Mq.hinge(J['elbow' + x], 4.5); Mq.hinge(J['wrist' + x], 3.2); Mq.hinge(J['sh' + x], 6); };
    const limbLeg = x => { Mq.cap(J['hip' + x], J['knee' + x], W.thigh); mOn('thigh' + x); Mq.cap(J['knee' + x], J['ankle' + x], W.shin); mOn('shin' + x); Mq.cap(J['ankle' + x], J['toe' + x], W.foot); Mq.hinge(J['knee' + x], 5.5); Mq.hinge(J['ankle' + x], 4); Mq.hinge(J['hip' + x], 7); };
    Mq.tone(true); limbArm('F'); limbLeg('F');
    Mq.tone(false);
    if (P.armBehind) limbArm('N');
    Mq.curve(J.pelvis, J.spineCtrl, J.sh, W.torso * (1 + breath * .03)); mOn('torso');
    const hc = lerpP(J.nb, J.headTop, .5), hr = MQ.head * Math.abs(P.hk || 1);
    Mq.cap(add(J.sh, mul(J.hd, -4)), J.nb, W.neck);
    Mq.disc(hc, hr);
    Mq.hinge(J.nb, 3.6);
    limbLeg('N');
    if (!P.armBehind) limbArm('N');
    Mq.end();
  }
  function paintFrontM(Mq, J, P, def, breath) {
    const segs = frontSegs(J, P, 0), W = MQ.w, mus = def.muscles || [];
    const mOn = key => mus.forEach(m => { if (m.seg === key) Mq.muscle(segs[key], m, key === 'torso' ? 56 : W[key.replace(/[LR]$/, '')], P); });
    Mq.begin(); Mq.tone(false);
    const tw = 1 + breath * .02, sr = J.right, upS = Math.sign(P.tk == null ? 1 : P.tk);
    const shL = add(J.shC, mul(sr, -38 * tw)), shR = add(J.shC, mul(sr, 38 * tw));
    const hpL = add(J.pelvis, mul(sub(J.hipL, J.pelvis), 1.05)), hpR = add(J.pelvis, mul(sub(J.hipR, J.pelvis), 1.05));
    const torso = () => { Mq.poly([shL, shR, hpR, hpL], W.ftorso); mOn('torso'); };
    const legs = () => ['L', 'R'].forEach(x => { Mq.cap(J['hip' + x], J['knee' + x], W.thigh); mOn('thigh' + x); Mq.cap(J['knee' + x], J['ankle' + x], W.shin); mOn('shin' + x); Mq.cap(J['ankle' + x], J['toe' + x], W.foot); Mq.hinge(J['knee' + x], 5.5); Mq.hinge(J['ankle' + x], 4); Mq.hinge(J['hip' + x], 7); });
    const arms = () => ['L', 'R'].forEach(x => { Mq.cap(J['sh' + x], J['elbow' + x], W.ua); mOn('ua' + x); Mq.cap(J['elbow' + x], J['wrist' + x], W.fa); Mq.cap(J['wrist' + x], J['hand' + x], W.hand); Mq.hinge(J['elbow' + x], 4.5); Mq.hinge(J['wrist' + x], 3.2); Mq.hinge(J['sh' + x], 6); });
    const head = () => { const hc = lerpP(J.nb, J.headTop, .5); Mq.cap(add(J.sh, mul(J.hd, -6 * upS)), J.nb, W.neck); Mq.disc(hc, MQ.head * Math.min(1, Math.abs(P.hk == null ? 1 : P.hk))); };
    const order = P.armsBehind ? [arms, torso, legs, head] : [torso, legs, head, arms];
    if (P.legsBehind) { order.splice(order.indexOf(legs), 1); order.unshift(legs); }
    order.forEach(fn => fn());
    Mq.end();
  }

  // ---------------------------------------------------------------- attrezzi
  function Props(g) {
    const items = {}, used = new Set();
    const get = (k, tag, attrs) => { used.add(k); let e = items[k]; if (!e) { e = items[k] = el(tag, attrs, g); } return e; };
    const api = {
      begin() { used.clear(); },
      end() { for (const k in items) items[k].style.display = used.has(k) ? '' : 'none'; },
      wall(k, x, top) { const e = get(k, 'rect', { fill: '#E8ECF5', stroke: '#D3DAEA', 'stroke-width': 1.5 }); e.setAttribute('x', f(x)); e.setAttribute('y', f(top || -640)); e.setAttribute('width', 26); e.setAttribute('height', f(-(top || -640))); },
      bars(k, x, top) {
        const t = top || -600, e = get(k, 'path', { fill: 'none', stroke: C.wood, 'stroke-width': 6, 'stroke-linecap': 'round' });
        let d = `M${f(x)},0 L${f(x)},${f(t)} M${f(x + 34)},0 L${f(x + 34)},${f(t)}`; for (let y = -30; y > t; y -= 36) d += ` M${f(x)},${f(y)} L${f(x + 34)},${f(y)}`;
        e.setAttribute('d', d);
      },
      barsSide(k, x, top) { const t = top || -600, e = get(k, 'path', { fill: 'none', stroke: C.wood, 'stroke-width': 7, 'stroke-linecap': 'round' }); let d = `M${f(x)},0 L${f(x)},${f(t)}`; for (let y = -30; y > t; y -= 36) d += ` M${f(x - 8)},${f(y)} L${f(x + 8)},${f(y)}`; e.setAttribute('d', d); },
      bench(k, x0, x1, y) { const e = get(k, 'path', { fill: C.prop, stroke: C.propEdge, 'stroke-width': 1.5 }); e.setAttribute('d', `M${f(x0)},${f(y)} h${f(x1 - x0)} v14 h${f(-(x1 - x0))}Z M${f(x0 + 14)},${f(y + 14)} h10 V0 h-10Z M${f(x1 - 24)},${f(y + 14)} h10 V0 h-10Z`); },
      box(k, x0, x1, y) { const e = get(k, 'rect', { fill: C.prop, stroke: C.propEdge, 'stroke-width': 1.5, rx: 3 }); e.setAttribute('x', f(x0)); e.setAttribute('y', f(y)); e.setAttribute('width', f(x1 - x0)); e.setAttribute('height', f(-y)); },
      block(k, x, y, w, h) { const e = get(k, 'rect', { fill: C.wood, stroke: C.woodEdge, 'stroke-width': 1.5, rx: 4 }); e.setAttribute('x', f(x)); e.setAttribute('y', f(y)); e.setAttribute('width', f(w)); e.setAttribute('height', f(h)); },
      ring(k, p, top) { const l = get(k + 's', 'path', { stroke: C.propLight, 'stroke-width': 3, fill: 'none' }); l.setAttribute('d', `M${f(p[0])},${f(top || -640)} L${f(p[0])},${f(p[1] - 11)}`); const c = get(k, 'circle', { fill: 'none', stroke: C.prop, 'stroke-width': 5 }); c.setAttribute('cx', f(p[0])); c.setAttribute('cy', f(p[1])); c.setAttribute('r', 11); },
      band(k, a, b) { const e = get(k, 'path', { fill: 'none', stroke: '#7E8F6A', 'stroke-width': 5, 'stroke-linecap': 'round' }); e.setAttribute('d', `M${f(a[0])},${f(a[1])} L${f(b[0])},${f(b[1])}`); },
      kb(k, p, r) { r = r || 19; const h = get(k + 'h', 'path', { fill: 'none', stroke: '#E4002B', 'stroke-width': 5.5, 'stroke-linecap': 'round' }); h.setAttribute('d', `M${f(p[0] - r * .6)},${f(p[1] - r * .3)} Q${f(p[0])},${f(p[1] - r * 1.9)} ${f(p[0] + r * .6)},${f(p[1] - r * .3)}`); const c = get(k, 'circle', { fill: '#E4002B', stroke: '#B30022', 'stroke-width': 1.4 }); c.setAttribute('cx', f(p[0])); c.setAttribute('cy', f(p[1] + r * .3)); c.setAttribute('r', f(r)); },
      plate(k, p) { const c = get(k, 'ellipse', { fill: C.prop, stroke: C.propEdge, 'stroke-width': 1.4 }); c.setAttribute('cx', f(p[0])); c.setAttribute('cy', f(p[1])); c.setAttribute('rx', 17); c.setAttribute('ry', 9); },
      stick(k, a, b) { const e = get(k, 'path', { fill: 'none', stroke: C.wood, 'stroke-width': 7, 'stroke-linecap': 'round' }); e.setAttribute('d', `M${f(a[0])},${f(a[1])} L${f(b[0])},${f(b[1])}`); },
      panel(k, x, y, w, h) { const e = get(k, 'rect', { fill: '#E8E3D8', stroke: '#D6CFC0', 'stroke-width': 1.5 }); e.setAttribute('x', f(x)); e.setAttribute('y', f(y)); e.setAttribute('width', f(w)); e.setAttribute('height', f(h)); },
      // attrezzi da palestra
      cable(k, a, b2) { const e = get(k, 'path', { fill: 'none', stroke: '#8C98B8', 'stroke-width': 3, 'stroke-linecap': 'round' }); e.setAttribute('d', `M${f(a[0])},${f(a[1])} L${f(b2[0])},${f(b2[1])}`); const c = get(k + 'p', 'circle', { fill: '#8C98B8' }); c.setAttribute('cx', f(b2[0])); c.setAttribute('cy', f(b2[1])); c.setAttribute('r', 7); },
      handle(k, p) { const c = get(k, 'circle', { fill: '#FFC20E', stroke: '#D9A200', 'stroke-width': 1.5 }); c.setAttribute('cx', f(p[0])); c.setAttribute('cy', f(p[1])); c.setAttribute('r', 9); },
      pad(k, p, r) { const c = get(k, 'circle', { fill: '#FFC20E', stroke: '#D9A200', 'stroke-width': 1.5 }); c.setAttribute('cx', f(p[0])); c.setAttribute('cy', f(p[1])); c.setAttribute('r', f(r || 16)); },
      slab(k, a, b2, w) { const e = get(k, 'path', { fill: 'none', stroke: C.prop, 'stroke-width': f(w || 18), 'stroke-linecap': 'round' }); e.setAttribute('d', `M${f(a[0])},${f(a[1])} L${f(b2[0])},${f(b2[1])}`); },
      disc(k, p, r) { const c = get(k, 'circle', { fill: '#E4002B', stroke: '#B30022', 'stroke-width': 2 }); c.setAttribute('cx', f(p[0])); c.setAttribute('cy', f(p[1])); c.setAttribute('r', f(r || 44)); const h = get(k + 'h', 'circle', { fill: '#F5F7FC' }); h.setAttribute('cx', f(p[0])); h.setAttribute('cy', f(p[1])); h.setAttribute('r', 6); },
      db(k, p, front) { const e = get(k, 'rect', { fill: '#E4002B', stroke: '#B30022', 'stroke-width': 1.5, rx: 6 }); const w = front ? 18 : 40, h = front ? 40 : 18; e.setAttribute('x', f(p[0] - w / 2)); e.setAttribute('y', f(p[1] - h / 2)); e.setAttribute('width', w); e.setAttribute('height', h); },
      hbar(k, a, b, col) { const e = get(k, 'path', { fill: 'none', stroke: col || '#0B1F4B', 'stroke-width': 9, 'stroke-linecap': 'round' }); e.setAttribute('d', `M${f(a[0])},${f(a[1])} L${f(b[0])},${f(b[1])}`); },
      // mobili di casa (0.4.2): stipite della porta, sedia vista di lato o di fronte, tavolo
      post(k, x, top) { const e = get(k, 'rect', { fill: C.wood, stroke: C.woodEdge, 'stroke-width': 1.5 }); e.setAttribute('x', f(x - 10)); e.setAttribute('y', f(top || -660)); e.setAttribute('width', 20); e.setAttribute('height', f(-(top || -660))); },
      chairSide(k, xBack, dir, seatY, backTop) {
        const d = dir || 1, sy = seatY || -140, bt = backTop || -290, x2 = xBack + d * 130, e = get(k, 'path', { fill: C.prop, stroke: C.propEdge, 'stroke-width': 1.5, 'stroke-linejoin': 'round' });
        const xa = Math.min(xBack, x2), xb = Math.max(xBack, x2), xp = d > 0 ? xBack : xBack - 12;
        e.setAttribute('d', `M${f(xa)},${f(sy)} H${f(xb)} v12 H${f(xa)}Z M${f(xa + 4)},${f(sy + 12)} h10 V0 h-10Z M${f(xb - 14)},${f(sy + 12)} h10 V0 h-10Z M${f(xp)},${f(bt)} h12 V${f(sy)} h-12Z M${f(Math.min(xp, xp + d * 70))},${f(bt)} h${f(70 + 12)} v14 h${f(-82)}Z`);
      },
      chairFront(k, cx, seatY, w) {
        const sy = seatY || -140, hw = (w || 130) / 2, e = get(k, 'path', { fill: C.prop, stroke: C.propEdge, 'stroke-width': 1.5, 'stroke-linejoin': 'round' });
        e.setAttribute('d', `M${f(cx - hw + 6)},${f(sy - 150)} H${f(cx + hw - 6)} v40 H${f(cx - hw + 6)}Z M${f(cx - hw + 6)},${f(sy - 110)} h10 V${f(sy)} h-10Z M${f(cx + hw - 16)},${f(sy - 110)} h10 V${f(sy)} h-10Z M${f(cx - hw)},${f(sy)} H${f(cx + hw)} v12 H${f(cx - hw)}Z M${f(cx - hw + 4)},${f(sy + 12)} h10 V0 h-10Z M${f(cx + hw - 14)},${f(sy + 12)} h10 V0 h-10Z`);
      },
      table(k, x0, x1, top) { const t = top || -234, e = get(k, 'path', { fill: C.prop, stroke: C.propEdge, 'stroke-width': 1.5 }); e.setAttribute('d', `M${f(x0)},${f(t)} H${f(x1)} v16 H${f(x0)}Z M${f(x0 + 16)},${f(t + 16)} h12 V0 h-12Z M${f(x1 - 28)},${f(t + 16)} h12 V0 h-12Z`); },
      topMat(k, x, y, w, h) { const e = get(k, 'rect', { fill: '#E8E3D8', stroke: '#D6CFC0', 'stroke-width': 1.5, rx: 18 }); e.setAttribute('x', f(x)); e.setAttribute('y', f(y)); e.setAttribute('width', f(w)); e.setAttribute('height', f(h)); },
      dot(k, p, r) { const c = get(k, 'circle', { fill: C.wood, stroke: C.woodEdge, 'stroke-width': 1.4 }); c.setAttribute('cx', f(p[0])); c.setAttribute('cy', f(p[1])); c.setAttribute('r', r || 6); }
    };
    return api;
  }

  // ---------------------------------------------------------------- interpolazione delle pose
  function mix(a, b, u, lagOf, path) {
    if (typeof a === 'number' && typeof b === 'number') return lerp(a, b, lagOf(path, u));
    if (Array.isArray(a) && Array.isArray(b)) return a.map((x, i) => mix(x, b[i] === undefined ? x : b[i], u, lagOf, path));
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      const o = {}; for (const k of new Set(Object.keys(a).concat(Object.keys(b)))) o[k] = a[k] === undefined ? b[k] : b[k] === undefined ? a[k] : mix(a[k], b[k], u, lagOf, path ? path + '.' + k : k);
      return o;
    }
    return u < .5 ? a : b;
  }
  const LAG = { root: 0, torso: 0, arch: 0, tk: 0, head: .12, headA: .12, hk: .12, legN: .04, legF: .05, legL: .04, legR: .04, armN: .1, armF: .12, armL: .1, armR: .1 };
  const lagOf = (path, u) => { const top = (path || '').split('.')[0], l = LAG[top] || 0; return easeIO((u - l) / (1 - l)); };

  /** Posa al tempo t: le pose chiave sono [posa, durata del movimento verso di essa, tenuta]. */
  function poseAt(def, t) {
    const K = def.keys, T = K.reduce((a, k) => a + k[1] + k[2], 0);
    let x = ((t % T) + T) % T;
    for (let i = 0; i < K.length; i++) {
      const prev = K[(i + K.length - 1) % K.length][0], [pose, mv, hold] = K[i];
      if (x < mv) return { P: mix(prev, pose, x / mv, lagOf, ''), holding: false };
      x -= mv;
      if (x < hold) return { P: pose, holding: true };
      x -= hold;
    }
    return { P: K[0][0], holding: false };
  }
  const jointsOf = (def, P) => def.view === 'front' ? frontJoints(P) : sideJoints(P);

  // ---------------------------------------------------------------- montaggio in un elemento
  function fitBox(def) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const grow = p => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); };
    const T = def.keys.reduce((a, k) => a + k[1] + k[2], 0);
    for (let t = 0; t < T; t += T / 24) { const J = jointsOf(def, poseAt(def, t).P); for (const k in J) if (Array.isArray(J[k]) && J[k].length === 2 && k !== 'up' && k !== 'right' && k !== 'hd') grow(J[k]); }
    (def.bounds || []).forEach(grow); if (def.floor !== false) grow([x0, 0]);
    return [x0 - 46, y0 - 46, x1 + 46, (def.floor !== false ? Math.max(y1, 0) : y1 + 30) + 18];
  }
  function build(svg, id) {
    const def = (window.OminoDefs || {})[id];
    if (!def) return null;
    svg.__id = 'sa' + (++uid);
    svg.setAttribute('viewBox', '0 0 600 600');
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const defs = defsFor(svg);
    const [bx0, by0, bx1, by1] = fitBox(def);
    const s = Math.min(1.25, 540 / (bx1 - bx0), 520 / (by1 - by0));
    const tx = 300 - s * (bx0 + bx1) / 2, ty = 572 - s * by1;
    const world = el('g', { transform: `translate(${f(tx)} ${f(ty)}) scale(${f(s)})` }, svg);
    if (def.floor !== false) el('ellipse', { cx: f((bx0 + bx1) / 2), cy: 6, rx: f((bx1 - bx0) / 2), ry: 10, fill: `url(#${svg.__id}fl)` }, world);
    if (def.floor !== false) el('line', { x1: f(bx0 - 400), y1: 0, x2: f(bx1 + 400), y2: 0, stroke: C.edge, 'stroke-width': 1.2, opacity: .35 }, world);
    if (def.mat) el('rect', { x: f(def.mat[0]), y: 0, width: f(def.mat[1] - def.mat[0]), height: 9, rx: 4, fill: C.prop }, world);
    const back = el('g', {}, world), ghostG = el('g', {}, world), figG = el('g', {}, world), front = el('g', {}, world);
    const pb = Props(back), pf = Props(front);
    const ghostIdx = def.ghost == null ? 1 : def.ghost;
    const side = def.view !== 'front';
    const ghost = Mannequin(ghostG, { opacity: .14 }), fig = Mannequin(figG);
    const paint = (Mq, P, breath, withMuscles) => {
      const J = jointsOf(def, P), d2 = withMuscles ? def : Object.assign({}, def, { muscles: [] });
      if (side) paintSideM(Mq, J, P, d2, breath); else paintFrontM(Mq, J, P, d2, breath);
      return J;
    };
    if (ghostIdx >= 0) paint(ghost, def.keys[ghostIdx][0], 0, false);
    const breathT = 6;
    return {
      def,
      frame(t) {
        const { P } = poseAt(def, t);
        const breath = Math.sin(2 * Math.PI * t / breathT);
        const J = paint(fig, P, breath, true);
        if (def.props) { pb.begin(); pf.begin(); def.props(J, pb, pf, P); pb.end(); pf.end(); }
      }
    };
  }

  const live = new Set();
  let raf = 0, t0 = performance.now();
  function loop(now) {
    raf = 0;
    for (const a of live) { if (!a.svg.isConnected) { live.delete(a); continue; } if (!a.paused) a.r.frame((now - t0) / 1000 * a.speed); }
    if (live.size) raf = requestAnimationFrame(loop);
  }
  /** Monta l'animazione dell'esercizio id dentro el. Restituisce false se non esiste. */
  function mount(host, id, opts) {
    if (!host || !(window.OminoDefs || {})[id]) return false;
    const svg = el('svg', { class: 'sanim anim-svg', role: 'img', 'aria-label': 'Animazione della posizione' });
    host.innerHTML = ''; host.appendChild(svg);
    const r = build(svg, id); if (!r) return false;
    const a = { svg, r, speed: (opts && opts.speed) || 1, paused: false };
    if (opts && opts.still) { const K = r.def.keys, g = r.def.ghost == null ? 1 : r.def.ghost, gi = r.def.still != null ? r.def.still : g < 0 ? Math.min(1, K.length - 1) : g; let t = 0; for (let i = 0; i <= gi; i++) t += K[i][1] + (i < gi ? K[i][2] : .01); r.frame(t); return true; }
    if (opts && opts.t != null) { r.frame(opts.t); return true; }
    r.frame(0); live.add(a);
    if (!raf) raf = requestAnimationFrame(loop);
    return true;
  }
  const has = id => !!(window.OminoDefs || {})[id];
  window.Omino = { mount, has, LEN, dir, angOf, add, mul, lerpP, sideJoints, poseAt };
})();
