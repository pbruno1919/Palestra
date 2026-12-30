/*
 * anim.js — animazioni degli esercizi con l'omino a cerniere (motore in omino.js).
 * Omino blu, articolazioni a cerniera, lato lontano più chiaro, muscolo che lavora in rosa.
 * Coordinate: y = 0 è il pavimento, y negativo verso l'alto; vista laterale = la figura guarda a destra.
 * Angoli: 0 = su, 90 = destra, 180 = giù, -90 = sinistra.
 * Ogni movimento: keys = [[posa, secondi per arrivarci, secondi di tenuta]], muscles, props(J, dietro, davanti, P, carico).
 * Il carico ("plate" bilanciere, "db" manubri, "kb" kettlebell, "none") si può cambiare per esercizio: MAP "chiave|carico".
 */
(function (root) {
  'use strict';
  const O = root.Omino, add = O.add, lerpP = O.lerpP;
  const at = (x, y) => [x, y];
  const D = {};

  // ---------------------------------------------------------------- zone muscolari (vista laterale)
  const M = {
    quad: (seg, op) => ({ seg: seg || 'thighN', t: [.1, .95], k: [1.03, .12], op }),
    ham: (seg, op) => ({ seg: seg || 'thighN', t: [.1, .92], k: [-1.03, -.12], op }),
    calf: (seg, op) => ({ seg: seg || 'shinN', t: [.04, .66], k: [-1.04, -.08], op }),
    glute: op => ({ seg: 'torso', t: [-.13, .15], k: [-1.03, -.12], op }),
    abs: op => ({ seg: 'torso', t: [.16, .6], k: [1.03, .28], op }),
    pec: op => ({ seg: 'torso', t: [.6, .87], k: [1.03, .3], op }),
    lat: op => ({ seg: 'torso', t: [.44, .88], k: [-1.03, -.25], op }),
    low: op => ({ seg: 'torso', t: [.05, .4], k: [-1.03, -.25], op }),
    trap: op => ({ seg: 'torso', t: [.82, 1], k: [-1.03, -.2], op }),
    delt: op => ({ seg: 'uaN', t: [0, .4], k: [1.03, .15], op }),
    rdelt: op => ({ seg: 'uaN', t: [0, .4], k: [-1.03, -.15], op }),
    tri: op => ({ seg: 'uaN', t: [.06, .75], k: [-1.03, -.15], op }),
    bic: op => ({ seg: 'uaN', t: [.1, .8], k: [1.03, .15], op }),
    fore: op => ({ seg: 'faN', t: [.05, .7], k: [1.03, .2], op }),
    neck: op => ({ seg: 'torso', t: [.9, 1.04], k: [1.03, .2], op }),
    neckB: op => ({ seg: 'torso', t: [.9, 1.04], k: [-1.03, -.2], op }),
    // vista frontale
    deltL: op => ({ seg: 'uaL', t: [0, .45], k: [1.03, -.2], op }), deltR: op => ({ seg: 'uaR', t: [0, .45], k: [1.03, -.2], op }),
    addL: op => ({ seg: 'thighL', t: [.03, .8], k: [-1.03, -.02], op }), addR: op => ({ seg: 'thighR', t: [.03, .8], k: [-1.03, -.02], op }),
    abdL: op => ({ seg: 'thighL', t: [-.02, .4], k: [1.03, .25], op }), abdR: op => ({ seg: 'thighR', t: [-.02, .4], k: [1.03, .25], op }),
    flankL: op => ({ seg: 'torso', t: [.3, .9], k: [-1.03, -.35], op }), flankR: op => ({ seg: 'torso', t: [.3, .9], k: [1.03, .35], op }),
    pecL: op => ({ seg: 'torso', t: [.64, .9], k: [-1.03, -.2], op }), pecR: op => ({ seg: 'torso', t: [.64, .9], k: [1.03, .2], op })
  };
  const hang = { ua: 180, fa: 180 }, hangF = { ua: 178, fa: 178 };

  // ---------------------------------------------------------------- carico in mano o sulle spalle
  function load(fr, p, eq, front, k, r) {
    k = k || 'ld';
    if (!p || eq === 'none') return;
    if (eq === 'db') fr.db(k, p, front);
    else if (eq === 'kb') fr.kb(k, add(p, [0, 16]), 18);
    else fr.disc(k, p, r || 40);
  }
  function loadFront(fr, J, eq, y) {   // vista frontale: bilanciere orizzontale o due manubri
    if (eq === 'none') return;
    if (eq === 'plate') { const a = add(J.handL, [-70, y || 0]), b = add(J.handR, [70, y || 0]); fr.hbar('bar', a, b, '#0B1F4B'); fr.disc('pL', a, 36); fr.disc('pR', b, 36); }
    else { fr.db('dL', J.handL, true); fr.db('dR', J.handR, true); }
  }
  const seatBox = (b, x0, x1, y) => b.box('seat', x0, x1, y);

  // ================================================================= GAMBE
  {
    const P = (x, y, torso, arms) => Object.assign({ root: at(x, y), torso, head: -torso * .55, legN: { ik: at(14, -9), ft: 90 } }, arms);
    const bar = { armN: { ik: ['sh', -22, 14], bend: -1 }, armF: { ik: ['sh', -26, 16], bend: -1 } };
    D.squat = { name: 'Squat', view: 'side', ghost: 1, keys: [[P(-6, -270, 6, bar), 1.2, .4], [P(-96, -118, 42, bar), 1.8, .5]],
      muscles: [M.quad(), M.glute()], props: (J, b, fr, P, eq) => load(fr, add(J.sh, [-18, -6]), eq, false, 'ld', 30) };
    const gob = { armN: { ik: ['sh', 34, 58], bend: 1 }, armF: { ik: ['sh', 28, 58], bend: 1 } };
    D.goblet = { name: 'Goblet squat', load: 'kb', view: 'side', ghost: 1, keys: [[P(-4, -270, 3, gob), 1.2, .4], [P(-78, -112, 24, gob), 1.9, .5]],
      muscles: [M.quad(), M.glute()], props: (J, b, fr, P, eq) => load(fr, add(J.handN, [6, -6]), eq) };
    D.smith_squat = { name: 'Squat al multipower', view: 'side', ghost: 1, keys: [[P(-30, -262, 12, bar), 1.2, .4], [P(-110, -122, 36, bar), 1.6, .5]],
      muscles: [M.quad(), M.glute()], bounds: [[150, -640]],
      props: (J, b, fr, P, eq) => { b.hbar('rail', at(150, -640), at(150, 0), '#C3CADB'); load(fr, add(J.sh, [-18, -6]), eq, false, 'ld', 30); } };
  }
  {
    const P = (x, y, torso, kx) => ({ root: at(x, y), torso, head: -torso * .4, legN: { ik: at(kx || 10, -9), ft: 90 }, armN: hang, armF: hangF });
    D.rdl = { name: 'Stacco rumeno', view: 'side', ghost: 1, keys: [[P(-4, -270, 4), 1.2, .4], [P(-62, -250, 78), 2.2, .5]],
      muscles: [M.ham(), M.glute()], props: (J, b, fr, P, eq) => load(fr, add(J.wristN, [0, 12]), eq) };
    const dl = (x, y, torso) => ({ root: at(x, y), torso, head: -torso * .5, legN: { ik: at(10, -9), ft: 90 }, armN: { ik: at(34, -62) }, armF: { ik: at(30, -62) } });
    D.deadlift = { name: 'Stacco', view: 'side', ghost: 1, keys: [[{ root: at(-4, -270), torso: 4, legN: { ik: at(10, -9), ft: 90 }, armN: hang, armF: hangF }, 1.4, .4], [dl(-70, -168, 58), 1.4, .5]],
      muscles: [M.ham(), M.glute(), M.low(.7), M.quad(null, .6)], props: (J, b, fr, P, eq) => load(fr, add(J.wristN, [0, 14]), eq) };
  }
  {
    const P = (x, y, torso, rear) => ({ root: at(x, y), torso, legN: { ik: at(70, -9), ft: 90 }, legF: rear, armN: hang, armF: hangF });
    const rearUp = { ik: at(-170, -122), ft: -100 }, rearDn = { ik: at(-176, -122), ft: -100 };
    D.bulgarian = { name: 'Squat bulgaro', load: 'db', view: 'side', ghost: 1, keys: [[P(-34, -258, 4, rearUp), 1.2, .4], [P(-56, -148, 12, rearDn), 1.8, .5]],
      muscles: [M.quad(), M.glute()], props: (J, b, fr, P, eq) => { b.bench('b', -280, -150, -110); load(fr, add(J.wristN, [0, 12]), eq); } };
    const L = (x, y, torso, rk) => ({ root: at(x, y), torso, legN: { ik: at(84, -9), ft: 90 }, legF: { ik: at(-150, -9), ft: rk }, armN: hang, armF: hangF });
    D.lunge = { name: 'Affondi', load: 'db', view: 'side', ghost: 1, keys: [[L(-30, -258, 2, 150), 1.2, .4], [L(-40, -146, 6, 170), 1.7, .5]],
      muscles: [M.quad(), M.glute()], props: (J, b, fr, P, eq) => load(fr, add(J.wristN, [0, 12]), eq) };
  }
  {
    const knee = at(0, -14);
    const P = ang => { const r = add(knee, [140 * Math.sin(ang * Math.PI / 180), -140 * Math.cos(ang * Math.PI / 180)]); return { root: r, torso: ang, legN: { th: knee, sh: -92, ft: -97 }, armN: { ua: 90 + ang, fa: 90 + ang }, armF: { ua: 86 + ang, fa: 86 + ang } }; };
    D.reverse_nordic = { name: 'Reverse Nordic', view: 'side', mat: [-170, 60], ghost: 1, keys: [[P(0), 1.2, .4], [P(-42), 2.4, .6]], muscles: [M.quad()] };
    const N = ang => { const r = add(knee, [140 * Math.sin(ang * Math.PI / 180), -140 * Math.cos(ang * Math.PI / 180)]); return { root: r, torso: ang, head: -ang * .3, legN: { th: knee, sh: -92, ft: -97 }, armN: { ua: 150, fa: 130 }, armF: { ua: 146, fa: 126 } }; };
    D.nordic_curl = { name: 'Nordic curl', view: 'side', mat: [-170, 260], ghost: 1, keys: [[N(0), 1.2, .4], [N(62), 2.8, .4]],
      muscles: [M.ham(), M.calf(null, .4)], props: (J, b, fr) => fr.pad('anc', add(J.ankleN, [0, -18]), 15) };
    const kneeG = at(0, -200);
    const G = ang => { const r = add(kneeG, [140 * Math.sin(ang * Math.PI / 180), -140 * Math.cos(ang * Math.PI / 180)]); return { root: r, torso: ang, head: -ang * .3, legN: { th: kneeG, sh: -96, ft: -100 }, armN: { ua: 150, fa: 130 }, armF: { ua: 146, fa: 126 } }; };
    D.glute_ham = { name: 'Glute-ham raise', view: 'side', ghost: 1, keys: [[G(0), 1.4, .4], [G(90), 2, .4]],
      muscles: [M.ham(), M.glute()], bounds: [[-150, 0]],
      props: (J, b, fr) => { b.slab('pad', at(-20, -180), at(40, -180), 30); b.hbar('leg', at(10, -170), at(10, 0), '#C3CADB'); fr.pad('anc', add(J.ankleN, [0, -18]), 15); } };
  }
  {
    // macchine: seduto, schienale, cuscinetto sulla caviglia
    const seat = (sh, extra) => Object.assign({ root: at(0, -150), torso: -8, legN: { th: 90, sh, ft: sh - 90 }, armN: { ua: 176, fa: 150 }, armF: { ua: 176, fa: 150 } }, extra || {});
    const mach = (J, b, fr) => { b.box('seat', -50, 120, -128); b.slab('back', at(-40, -150), at(-60, -390), 22); fr.pad('pad', add(J.ankleN, [4, -2]), 16); };
    D.leg_curl = { name: 'Leg curl seduto', view: 'side', ghost: 1, keys: [[seat(100), 1, .4], [seat(206), 1.6, .4]], muscles: [M.ham(), M.calf(null, .4)], props: (J, b, fr) => { mach(J, b, fr); fr.pad('th', add(J.kneeN, [-40, -26]), 14); } };
    D.leg_ext = { name: 'Leg extension', view: 'side', ghost: 1, keys: [[seat(182), 1, .4], [seat(95), 1.6, .4]], muscles: [M.quad()], props: mach };
  }
  {
    const P = (rx, ry, torso) => ({ root: at(rx, ry), torso, headA: torso, legN: { ik: at(-150, -70), ft: -40 }, armN: { ua: torso + 150, fa: torso - 20 }, armF: { ua: torso + 146, fa: torso - 24 } });
    D.hyper = { name: 'Hyperextension 45°', view: 'side', ghost: 1, keys: [[P(0, -230, 170), 1.6, .3], [P(0, -230, 38), 1.4, .6]],
      muscles: [M.glute(), M.low(), M.ham(null, .6)],
      props: (J, b, fr) => { b.slab('frame', at(-170, -50), at(30, -230), 14); fr.pad('hipPad', add(J.pelvis, [22, 18]), 22); fr.pad('feet', at(-140, -88), 14); } };
  }
  {
    const P = (rx, ry, torso) => ({ root: at(rx, ry), torso, headA: torso + 8, legN: { ik: at(150, -9), ft: 90 }, armN: { ua: 180, fa: 120 }, armF: { ua: 176, fa: 116 } });
    D.hip_thrust = { name: 'Hip thrust', view: 'side', ghost: 1, keys: [[P(26, -66, -58), 1.2, .3], [P(60, -150, -94), 1.3, .7]],
      muscles: [M.glute(), M.ham(null, .4)], props: (J, b, fr, P, eq) => { b.bench('b', -230, -70, -140); load(fr, add(J.pelvis, [6, -40]), eq); } };
  }
  {
    // aperture e chiusure alla macchina, vista di fronte
    const P = kx => ({ root: at(0, -160), torso: 0, tk: .95, pa: 0, legL: { knee: at(-kx, -150), ankle: at(-kx - 4, -20), ft: 200, fk: .5 }, legR: { knee: at(kx, -150), ankle: at(kx + 4, -20), ft: 160, fk: .5 },
      armL: { ik: at(-76, -150) }, armR: { ik: at(76, -150) } });
    const props = (J, b, fr) => { b.box('seat', -110, 110, -138); fr.pad('kL', J.kneeL, 18); fr.pad('kR', J.kneeR, 18); };
    D.adductor = { name: 'Adduttori', view: 'front', ghost: 1, keys: [[P(140), 1, .4], [P(40), 1.6, .4]], muscles: [M.addL(), M.addR()], props };
    D.abductor = { name: 'Abduttori', view: 'front', ghost: 1, keys: [[P(40), 1, .4], [P(140), 1.6, .4]], muscles: [M.abdL(), M.abdR()], props };
  }
  {
    const P = (y, ft) => ({ root: at(0, y), torso: 2, legN: { ik: at(0, y + 261), ft }, armN: hang, armF: hangF });
    D.calf = { name: 'Calf raise in piedi', view: 'side', ghost: 1, keys: [[P(-310, 120), 1, .4], [P(-352, 52), 1.4, .6]],
      muscles: [M.calf()], props: (J, b, fr, P, eq) => { b.box('step', -10, 70, -46); load(fr, add(J.wristN, [0, 12]), eq); } };
    D.calf_one = { name: 'Calf raise a una gamba', view: 'side', ghost: 1,
      keys: [[Object.assign(P(-310, 120), { legF: { th: 196, sh: 256, ft: 170 } }), 1, .4], [Object.assign(P(-352, 52), { legF: { th: 196, sh: 256, ft: 170 } }), 1.4, .6]],
      muscles: [M.calf()], props: (J, b, fr, P, eq) => { b.box('step', -10, 70, -46); load(fr, add(J.wristN, [0, 12]), eq); } };
    const S = (ky, ft) => ({ root: at(0, -150), torso: 0, legN: { th: 90, sh: 180, ft }, armN: { ik: ['kneeN', -10, -14] }, armF: { ik: ['kneeN', -18, -14] } });
    D.calf_seated = { name: 'Calf raise seduto', view: 'side', ghost: 1, keys: [[S(0, 120), 1, .4], [S(0, 54), 1.4, .6]],
      muscles: [M.calf()], props: (J, b, fr) => { b.box('seat', -60, 60, -128); fr.pad('knee', add(J.kneeN, [0, -22]), 18); } };
  }
  {
    const P = (lg) => ({ root: at(0, -230), torso: 26, legN: { ik: at(16, -9), ft: 90, bend: -1 }, legF: lg, armN: { ik: at(150, -330) }, armF: { ik: at(144, -330) } });
    D.kickback = { name: 'Kickback glutei', view: 'side', ghost: 1, keys: [[P({ th: 170, sh: 190, ft: 100 }), 1, .3], [P({ th: -46, sh: -10, ft: 70 }), 1.4, .5]],
      muscles: [{ seg: 'thighF', t: [-.04, .5], k: [-1.03, -.15] }, M.glute()],
      bounds: [[200, -360]], props: (J, b) => { b.hbar('post', at(170, -560), at(170, 0), '#C3CADB'); b.cable('c', J.ankleF, at(170, -40)); } };
  }

  // ================================================================= SPINTA
  {
    const P = (ua, fa, ik) => ({ root: at(0, -270), torso: 0, head: ik ? -12 : 0, legN: { ik: at(14, -9), ft: 90 }, armN: ik ? { ik: ['sh', 30, -4], bend: 1 } : { ua, fa }, armF: ik ? { ik: ['sh', 24, -4], bend: 1 } : { ua: ua - 2, fa: fa - 2 } });
    D.ohp = { name: 'Lento avanti', view: 'side', ghost: -1, still: 0, keys: [[P(0, 0, true), 1.4, .4], [P(4, 0), 1.2, .6]],
      muscles: [M.delt(), M.tri(.6)], props: (J, b, fr, P, eq) => load(fr, J.wristN, eq) };
    const S = (ik) => ({ root: at(0, -150), torso: -2, legN: { th: 90, sh: 180, ft: 90 }, armN: ik ? { ik: ['sh', 26, -6], bend: 1 } : { ua: 2, fa: 0 }, armF: ik ? { ik: ['sh', 20, -6], bend: 1 } : { ua: 0, fa: -2 } });
    D.shoulder_press = { name: 'Shoulder press', view: 'side', ghost: -1, still: 0, keys: [[S(true), 1.4, .4], [S(false), 1.2, .6]],
      muscles: [M.delt(), M.tri(.6)], props: (J, b, fr) => { b.box('seat', -60, 80, -128); b.slab('back', at(-40, -150), at(-46, -420), 22); fr.handle('h', J.wristN); } };
    const C = (ext) => ({ root: at(0, -150), torso: 0, legN: { th: 90, sh: 180, ft: 90 }, armN: { ik: ['sh', ext ? 160 : 34, 14], bend: 1 }, armF: { ik: ['sh', ext ? 154 : 28, 14], bend: 1 } });
    D.chest_press = { name: 'Chest press', view: 'side', ghost: -1, still: 0, keys: [[C(false), 1.4, .4], [C(true), 1.2, .6]],
      muscles: [M.pec(), M.tri(.6), M.delt(.5)], props: (J, b, fr) => { b.box('seat', -60, 80, -128); b.slab('back', at(-40, -150), at(-46, -420), 22); fr.handle('h', J.wristN); } };
  }
  {
    const P = up => ({ root: at(70, -122), torso: -90, headA: -92, legN: { ik: at(170, -9), ft: 90 }, legF: { ik: at(178, -9), ft: 90 },
      armN: up ? { ua: 0, fa: 0 } : { ik: ['sh', 14, -34], bend: 1 }, armF: up ? { ua: -2, fa: -2 } : { ik: ['sh', 10, -34], bend: 1 } });
    D.bench = { name: 'Panca piana', view: 'side', ghost: -1, still: 0, keys: [[P(true), 1, .4], [P(false), 1.8, .4]],
      muscles: [{ seg: 'torso', t: [.6, .9], k: [-1.03, -.3] }, M.tri()], props: (J, b, fr, P, eq) => { b.bench('b', -120, 110, -96); load(fr, J.wristN, eq); } };
    const I = up => ({ root: at(40, -150), torso: -52, headA: -40, legN: { ik: at(180, -9), ft: 90 }, legF: { ik: at(188, -9), ft: 90 },
      armN: up ? { ua: 10, fa: 8 } : { ik: ['sh', 30, -10], bend: 1 }, armF: up ? { ua: 8, fa: 6 } : { ik: ['sh', 26, -10], bend: 1 } });
    D.bench_incline = { name: 'Panca inclinata', load: 'db', view: 'side', ghost: -1, still: 0, keys: [[I(true), 1, .4], [I(false), 1.8, .4]],
      muscles: [{ seg: 'torso', t: [.62, .92], k: [-1.03, -.3] }, M.delt(.6)],
      props: (J, b, fr, P, eq) => { b.box('seat', -30, 90, -128); b.slab('back', add(J.pelvis, [-26, 16]), add(J.sh, [-30, 10]), 20); load(fr, J.wristN, eq); } };
  }
  {
    const P = (x, y) => { const feet = at(-245, -9), sh = at(x, y), dx = sh[0] - feet[0], dy = feet[1] - sh[1], a = Math.atan2(dx, dy) * 180 / Math.PI;
      const r = [sh[0] - 150 * Math.sin(a * Math.PI / 180), sh[1] + 150 * Math.cos(a * Math.PI / 180)];
      return { root: r, torso: a, head: -6, legN: { ik: feet, ft: 160 }, armN: { ik: at(150, -9), bend: 1 }, armF: { ik: at(144, -9), bend: 1 } }; };
    D.pushup = { name: 'Flessioni', view: 'side', ghost: -1, still: 0, keys: [[P(140, -160), 1, .4], [P(128, -62), 1.6, .4]], muscles: [M.pec(), M.tri(.7)] };
    const Q = (x, y) => Object.assign(P(x, y), { armN: { ik: at(150, -54), bend: 1 }, armF: { ik: at(144, -54), bend: 1 } });
    D.pushup_deficit = { name: 'Flessioni deficit', view: 'side', ghost: -1, still: 0, keys: [[Q(140, -206), 1, .4], [Q(124, -80), 1.7, .4]],
      muscles: [M.pec(), M.tri(.7)], props: (J, b) => b.box('blk', 120, 180, -44) };
    const Dp = (y, el) => ({ root: at(-10, y), torso: 10, legN: { th: 170, sh: 215, ft: 130 }, legF: { th: 176, sh: 222, ft: 136 }, armN: { ik: at(20, -470), bend: 1 }, armF: { ik: at(14, -470), bend: 1 } });
    D.dip = { name: 'Dip', view: 'side', ghost: -1, still: 0, floor: false, keys: [[Dp(-480), 1, .4], [Dp(-400), 1.6, .4]],
      muscles: [M.pec(), M.tri()], bounds: [[-120, -640], [150, -260]], props: (J, b) => { b.hbar('bar', at(-90, -470), at(120, -470), '#C3CADB'); } };
  }
  {
    const P = (a, ys) => ({ root: at(0, -270), torso: 0, pa: 0, legL: { ik: at(-34, -9), ft: 200, fk: .6 }, legR: { ik: at(34, -9), ft: 160, fk: .6 }, armL: { ua: -180 + a, fa: -180 + a * 1.02 }, armR: { ua: 180 - a, fa: 180 - a * 1.02 } });
    D.lateral = { name: 'Alzate laterali', load: 'db', view: 'front', ghost: 1, keys: [[P(12), 1, .4], [P(88), 1.6, .6]],
      muscles: [M.deltL(), M.deltR()], props: (J, b, fr, P, eq) => { if (eq !== 'none') { fr.db('dL', J.handL, true); fr.db('dR', J.handR, true); } } };
    D.y_raise = { name: 'Alzate a Y', load: 'db', view: 'front', ghost: 1, keys: [[P(14), 1, .4], [P(146), 1.8, .6]],
      muscles: [M.deltL(), M.deltR()], props: (J, b, fr, P, eq) => { if (eq !== 'none') { fr.db('dL', J.handL, true); fr.db('dR', J.handR, true); } } };
    const F = (open) => ({ root: at(0, -270), torso: 0, pa: 0, legL: { ik: at(-40, -9), ft: 200, fk: .6 }, legR: { ik: at(40, -9), ft: 160, fk: .6 },
      armL: open ? { ua: -96, fa: -100 } : { ik: at(-12, -380), uk: .9, fk: .7 }, armR: open ? { ua: 96, fa: 100 } : { ik: at(12, -380), uk: .9, fk: .7 } });
    D.fly = { name: 'Croci', view: 'front', ghost: -1, still: 0, keys: [[F(true), 1, .4], [F(false), 1.6, .5]],
      muscles: [M.pecL(), M.pecR()], props: (J, b, fr) => { fr.handle('hL', J.handL); fr.handle('hR', J.handR); } };
    D.fly_cable = { name: 'Croci ai cavi', view: 'front', ghost: -1, still: 0, keys: [[F(true), 1, .4], [F(false), 1.6, .5]],
      muscles: [M.pecL(), M.pecR()], bounds: [[-300, -560], [300, -560]],
      props: (J, b, fr) => { b.cable('cL', J.handL, at(-300, -560)); b.cable('cR', J.handR, at(300, -560)); fr.handle('hL', J.handL); fr.handle('hR', J.handR); } };
    D.rear_fly = { name: 'Deltoidi posteriori', view: 'front', ghost: -1, still: 0, keys: [[F(false), 1, .4], [F(true), 1.6, .5]],
      muscles: [M.deltL(), M.deltR()], props: (J, b, fr) => { fr.handle('hL', J.handL); fr.handle('hR', J.handR); } };
  }

  // ================================================================= TIRATA
  {
    const P = (y, el) => ({ root: at(6, y), torso: -4, legN: { th: 190, sh: 196, ft: 120 }, legF: { th: 184, sh: 190, ft: 120 }, armN: { ik: at(30, -690), bend: el }, armF: { ik: at(22, -690), bend: el } });
    D.pullup = { name: 'Trazioni', view: 'side', ghost: 1, floor: false, keys: [[P(-338, 1), 1, .4], [P(-480, 1), 1.6, .5]],
      muscles: [M.lat(), M.bic()], bounds: [[-120, -700], [140, -60]], props: (J, b) => b.hbar('bar', at(-110, -690), at(150, -690)) };
    const L = (tuck) => ({ root: at(-170, -470), torso: 90, headA: 80, legN: tuck ? { th: -40, sh: -170, ft: -80 } : { th: -90, sh: -90, ft: -90 }, armN: { ik: at(0, -640), bend: 1 }, armF: { ik: at(-6, -640), bend: 1 } });
    D.front_lever = { name: 'Front lever', view: 'side', ghost: -1, still: 1, floor: false, keys: [[L(true), 1.4, .8], [L(false), 1.6, 2]],
      muscles: [M.lat(), M.abs(.6)], bounds: [[-460, -660], [120, -400]], props: (J, b) => b.hbar('bar', at(-110, -640), at(120, -640)) };
    const B = (tuck) => ({ root: at(-170, -500), torso: 90, headA: 120, legN: tuck ? { th: -40, sh: -170, ft: -80 } : { th: -90, sh: -90, ft: -90 }, armN: { ik: at(-10, -640), bend: -1 }, armF: { ik: at(-16, -640), bend: -1 } });
    D.back_lever = { name: 'Back lever', view: 'side', ghost: -1, still: 1, floor: false, keys: [[B(true), 1.4, .8], [B(false), 1.6, 2]],
      muscles: [M.pec(), M.bic(.6)], bounds: [[-460, -660], [120, -420]], props: (J, b) => b.hbar('bar', at(-110, -640), at(120, -640)) };
  }
  {
    const P = (down) => ({ root: at(0, -150), torso: down ? -12 : -6, legN: { th: 86, sh: 182, ft: 90 }, legF: { th: 88, sh: 184, ft: 90 },
      armN: down ? { ik: ['sh', 40, 40], bend: 1 } : { ik: ['sh', 30, -160] }, armF: down ? { ik: ['sh', 34, 40], bend: 1 } : { ik: ['sh', 24, -160] } });
    D.pulldown = { name: 'Lat machine', view: 'side', ghost: -1, still: 0, keys: [[P(false), 1, .4], [P(true), 1.5, .5]],
      muscles: [M.lat(), M.bic(.6)], bounds: [[0, -720]],
      props: (J, b, fr) => { b.box('seat', -60, 80, -128); fr.pad('th', add(J.kneeN, [-30, -24]), 16); b.cable('c', J.wristN, at(J.wristN[0], -720)); fr.hbar('h', add(J.wristN, [-30, 0]), add(J.wristN, [30, 0]), '#FFC20E'); } };
    const R = (pull) => ({ root: at(0, -40), torso: pull ? -6 : 18, legN: { ik: at(222, -80), ft: 20 }, legF: { ik: at(228, -80), ft: 20 },
      armN: pull ? { ik: ['pelvis', 70, -96], bend: 1 } : { ik: ['sh', 150, 44] }, armF: pull ? { ik: ['pelvis', 64, -96], bend: 1 } : { ik: ['sh', 144, 44] } });
    D.cable_row = { name: 'Pulley', view: 'side', ghost: -1, still: 0, mat: [-80, 300], keys: [[R(false), 1, .4], [R(true), 1.5, .5]],
      muscles: [M.lat(), M.bic(.6), M.rdelt(.6)],
      props: (J, b, fr) => { b.slab('foot', at(250, -40), at(240, -130), 16); b.cable('c', J.wristN, at(330, -110)); fr.handle('h', J.wristN); } };
    const Rw = (pull) => ({ root: at(-40, -238), torso: 72, head: -40, legN: { ik: at(10, -9), ft: 90 }, armN: pull ? { ik: ['pelvis', 26, -60], bend: 1 } : hang, armF: pull ? { ik: ['pelvis', 20, -60], bend: 1 } : hangF });
    D.row_db = { name: 'Rematore', load: 'db', view: 'side', ghost: -1, still: 0, keys: [[Rw(false), 1, .4], [Rw(true), 1.4, .5]],
      muscles: [M.lat(), M.rdelt(.7), M.bic(.5)], props: (J, b, fr, P, eq) => load(fr, add(J.wristN, [0, 8]), eq) };
    D.row_bb = { name: 'Rematore bilanciere', view: 'side', ghost: -1, still: 0, keys: [[Rw(false), 1, .4], [Rw(true), 1.4, .5]],
      muscles: [M.lat(), M.rdelt(.7), M.bic(.5)], props: (J, b, fr, P, eq) => load(fr, add(J.wristN, [0, 8]), eq) };
    const Pv = (down) => ({ root: at(-20, -264), torso: 30, head: -20, legN: { ik: at(10, -9), ft: 90 }, armN: down ? { ua: 170, fa: 170 } : { ua: 34, fa: 36 }, armF: down ? { ua: 168, fa: 168 } : { ua: 32, fa: 34 } });
    D.pullover_cable = { name: 'Pullover al cavo', view: 'side', ghost: -1, still: 0, keys: [[Pv(false), 1, .4], [Pv(true), 1.6, .5]],
      muscles: [M.lat(), M.tri(.5)], bounds: [[300, -720]], props: (J, b, fr) => { b.cable('c', J.handN, at(300, -720)); fr.handle('h', J.handN); } };
  }
  {
    const P = (fa, ua) => ({ root: at(0, -270), torso: 0, legN: { ik: at(14, -9), ft: 90 }, armN: { ua: ua || 182, fa }, armF: { ua: 178, fa: 178 } });
    D.curl_stand = { name: 'Curl', load: 'db', view: 'side', ghost: -1, still: 0, keys: [[P(180), 1, .4], [P(26, 176), 1.5, .5]],
      muscles: [M.bic(), M.fore(.5)], props: (J, b, fr, P, eq) => load(fr, J.handN, eq) };
    const I = fa => ({ root: at(30, -150), torso: -34, headA: -20, legN: { ik: at(200, -9), ft: 90 }, armN: { ua: 182, fa }, armF: { ua: 180, fa: 178 } });
    D.curl_incline = { name: 'Curl su panca inclinata', load: 'db', view: 'side', ghost: -1, still: 0, keys: [[I(182), 1, .4], [I(36), 1.6, .5]],
      muscles: [M.bic()], props: (J, b, fr, P, eq) => { b.box('seat', -40, 90, -128); b.slab('back', add(J.pelvis, [-26, 16]), add(J.sh, [-28, 6]), 20); load(fr, J.handN, eq); } };
    const By = fa => ({ root: at(0, -268), torso: 10, legN: { ik: at(40, -9), ft: 90 }, legF: { ik: at(-60, -9), ft: 110 }, armN: { ua: 214, fa }, armF: hangF });
    D.bayesian = { name: 'Bayesian curl', view: 'side', ghost: -1, still: 0, keys: [[By(214), 1, .4], [By(40), 1.6, .5]],
      muscles: [M.bic()], bounds: [[-260, -300]], props: (J, b, fr) => { b.hbar('post', at(-260, -620), at(-260, 0), '#C3CADB'); b.cable('c', J.handN, at(-260, -300)); fr.handle('h', J.handN); } };
    const T = fa => ({ root: at(0, -264), torso: 30, head: -10, legN: { ik: at(40, -9), ft: 90 }, legF: { ik: at(-70, -9), ft: 110 }, armN: { ua: 26, fa }, armF: { ua: 22, fa } });
    D.tri_overhead = { name: 'Estensioni sopra la testa', view: 'side', ghost: -1, still: 0, keys: [[T(206), 1, .4], [T(30), 1.6, .5]],
      muscles: [M.tri()], bounds: [[-260, -300]], props: (J, b, fr) => { b.hbar('post', at(-260, -620), at(-260, 0), '#C3CADB'); b.cable('c', J.handN, at(-260, -260)); fr.handle('h', J.handN); } };
    const Pd = fa => ({ root: at(0, -270), torso: 10, legN: { ik: at(14, -9), ft: 90 }, armN: { ua: 186, fa }, armF: { ua: 184, fa: fa - 2 } });
    D.pushdown = { name: 'Pushdown', view: 'side', ghost: -1, still: 0, keys: [[Pd(60), 1, .4], [Pd(178), 1.4, .5]],
      muscles: [M.tri()], bounds: [[150, -680]], props: (J, b, fr) => { b.cable('c', J.handN, at(150, -680)); fr.handle('h', J.handN); } };
    const W = ha => ({ root: at(0, -150), torso: 30, head: -20, legN: { th: 90, sh: 180, ft: 90 }, armN: { ik: ['kneeN', 0, -24], bend: 1, ha }, armF: { ik: ['kneeN', -6, -24], bend: 1, ha } });
    D.wrist_curl = { name: 'Wrist curl', load: 'db', view: 'side', ghost: -1, still: 0, keys: [[W(160), 1, .3], [W(40), 1.2, .4]],
      muscles: [M.fore()], props: (J, b, fr, P, eq) => { b.box('seat', -60, 60, -128); load(fr, J.handN, eq); } };
    D.wrist_ext = { name: 'Estensioni del polso', load: 'db', view: 'side', ghost: -1, still: 0, keys: [[W(160), 1, .3], [W(50), 1.2, .4]],
      muscles: [{ seg: 'faN', t: [.05, .7], k: [-1.03, -.2] }], props: (J, b, fr, P, eq) => { b.box('seat', -60, 60, -128); load(fr, J.handN, eq); } };
    const Sh = tk => ({ root: at(0, -270), torso: 0, tk, legN: { ik: at(14, -9), ft: 90 }, armN: hang, armF: hangF });
    D.shrug = { name: 'Scrollate', load: 'db', view: 'side', ghost: -1, still: 0, keys: [[Sh(1), 1, .3], [Sh(1.09), 1, .6]],
      muscles: [M.trap()], props: (J, b, fr, P, eq) => load(fr, add(J.wristN, [0, 12]), eq) };
    const Fw = s => ({ root: at(0, -268), torso: 2, legN: { ik: at(40 * s, -9), ft: 90 }, legF: { ik: at(-40 * s, -9), ft: 90 }, armN: hang, armF: hangF });
    D.farmer = { name: 'Farmer walk', load: 'db', view: 'side', ghost: -1, still: 0, keys: [[Fw(1), .7, 0], [Fw(-1), .7, 0]],
      muscles: [M.fore(), M.trap(.7)], props: (J, b, fr, P, eq) => load(fr, add(J.wristN, [0, 12]), eq) };
  }

  // ================================================================= COLLO E CORE
  {
    const P = h => ({ root: at(40, -130), torso: -90, headA: h, legN: { ik: at(150, -9), ft: 90 }, armN: { ua: 120, fa: 140 }, armF: { ua: 116, fa: 136 } });
    D.neck_curl = { name: 'Neck curl', view: 'side', ghost: -1, still: 0, keys: [[P(-140), 1, .3], [P(-40), 1.4, .4]],
      muscles: [M.neck()], props: (J, b, fr) => { b.bench('b', -100, 120, -104); fr.disc('d', A_head(J), 30); } };
    const Q = h => ({ root: at(40, -134), torso: -90, headA: h, legN: { ik: at(150, -9), ft: 90 }, armN: { ua: 200, fa: 200 }, armF: { ua: 196, fa: 196 } });
    D.neck_ext = { name: 'Estensioni del collo', view: 'side', ghost: -1, still: 0, keys: [[Object.assign(Q(-140), { torso: -90 }), 1, .3], [Q(-60), 1.4, .4]],
      muscles: [M.neckB()], props: (J, b, fr) => { b.bench('b', -100, 120, -104); fr.disc('d', A_head(J), 30); } };
  }
  function A_head(J) { return lerpP(J.nb, J.headTop, .55); }
  {
    const P = (t) => ({ root: at(0, -34), torso: t, headA: t + 20, legN: { th: 40, sh: 150, ft: 90 }, armN: { ik: ['nb', -10, -16] }, armF: { ik: ['nb', -14, -18] } });
    D.crunch = { name: 'Addominali', view: 'side', mat: [-200, 170], ghost: -1, still: 1, keys: [[P(-90), 1, .3], [P(-52), 1.2, .5]], muscles: [M.abs()] };
    const Pl = y => ({ root: at(0, y), torso: 90, headA: 96, legN: { ik: at(-262, -9), ft: 150 }, armN: { ik: at(140, -9), bend: -1 }, armF: { ik: at(134, -9), bend: -1 } });
    D.plank = { name: 'Plank', view: 'side', ghost: -1, still: 0, keys: [[Pl(-96), 2, 1], [Pl(-104), 2, 1]], muscles: [M.abs(), M.quad(null, .4)] };
    const Ls = (tuck) => ({ root: at(0, -80), torso: 0, legN: tuck ? { th: 40, sh: 170, ft: 90 } : { th: 90, sh: 90, ft: 20 }, armN: { ik: at(6, -48) }, armF: { ik: at(0, -48) } });
    D.l_sit = { name: 'L-sit', view: 'side', ghost: -1, still: 1, keys: [[Ls(true), 1.2, .6], [Ls(false), 1.4, 2]],
      muscles: [M.abs(), { seg: 'thighN', t: [-.04, .4], k: [1.03, .2] }, M.tri(.5)], props: (J, b) => b.box('blk', -30, 40, -38) };
    const H = (a) => ({ root: at(0, -40), torso: -90 + a * .3, headA: -70, legN: { th: 64 - a, sh: 64 - a, ft: 0 }, armN: { ua: -80, fa: -80 }, armF: { ua: -84, fa: -84 } });
    D.hollow = { name: 'Hollow body', view: 'side', mat: [-330, 280], ghost: -1, still: 0, keys: [[H(0), 1.6, 1], [H(10), 1.6, 1]], muscles: [M.abs()] };
    const Cp = y => ({ root: at(0, y), torso: -80, headA: -76, legN: { ik: at(250, -196), ft: 30 }, legF: { th: 118, sh: 196, ft: 120 },
      armN: { ik: at(-150, -12), bend: -1 }, armF: { ik: ['pelvis', 14, -30] } });
    D.copenhagen = { name: 'Copenhagen plank', view: 'side', ghost: -1, still: 0, keys: [[Cp(-112), 1.6, .8], [Cp(-138), 1.6, .8]],
      muscles: [{ seg: 'thighN', t: [.05, .85], k: [1.03, .15] }, M.abs(.5)], props: (J, b) => b.box('bench', 200, 330, -190) };
    const Pa = (ext) => ({ root: at(0, -268), torso: 0, pa: 0, legL: { ik: at(-50, -9), ft: 200, fk: .6 }, legR: { ik: at(50, -9), ft: 160, fk: .6 },
      armL: { ik: at(-6, ext ? -400 : -380), uk: ext ? .9 : .7, fk: ext ? .9 : .6 }, armR: { ik: at(6, ext ? -400 : -380), uk: ext ? .9 : .7, fk: ext ? .9 : .6 } });
    D.pallof = { name: 'Pallof press', view: 'front', ghost: -1, still: 1, keys: [[Pa(false), 1, .4], [Pa(true), 1.2, 1]],
      muscles: [M.flankL(), M.flankR(.5)], bounds: [[300, -380]],
      props: (J, b, fr) => { b.cable('c', J.handR, at(300, -380)); fr.handle('h', lerpP(J.handL, J.handR, .5)); } };
  }

  // Esercizio → animazione ("chiave|carico" per cambiare il carico mostrato)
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
    bulgaro: 'bulgarian', j_bulgaro: 'bulgarian', bulgaro_cl: 'bulgarian|none', affondi_bil: 'lunge|none', affondi_man: 'lunge', atg_split: 'lunge|none', affondi_camminati: 'lunge', step_up: 'lunge',
    rev_nordic: 'reverse_nordic',
    hip_thrust: 'hip_thrust', j_hip: 'hip_thrust|kb', hip_thrust_macchina: 'hip_thrust|none', hip_thrust_una_gamba: 'hip_thrust|none', glute_bridge: 'hip_thrust|none',
    chest_press: 'chest_press', j_chest: 'chest_press',
    shoulder_press_macchina: 'shoulder_press', j_shoulder: 'shoulder_press',
    adduttori: 'adductor', j_chiudi: 'adductor', aperture: 'abductor', j_apri: 'abductor', j_alza: 'abductor', abduttori_macchina: 'abductor',
    pullover: 'pullover_cable', pullover_braccia_tese: 'pullover_cable', lat_pull_in: 'pullover_cable', pullover_man: 'pullover_cable|none',
    j_abs: 'crunch', crunch_cavo: 'crunch', sit_up_declinato: 'crunch', leg_raise: 'crunch', ab_wheel: 'crunch', dragon_flag: 'crunch',
    // nuove (1.7.0)
    front_lever: 'front_lever', back_lever: 'back_lever', wrist_curl: 'wrist_curl', wrist_ext: 'wrist_ext', farmer: 'farmer',
    scrollate_bil: 'shrug|plate', scrollate_man: 'shrug', neck_curl: 'neck_curl', neck_ext: 'neck_ext', neck_harness: 'neck_ext',
    nordic_curl: 'nordic_curl', glute_ham: 'glute_ham', kickback_glutei: 'kickback', copenhagen: 'copenhagen',
    calf_piedi: 'calf|none', calf_seduto: 'calf_seated', calf_pressa: 'calf_seated', calf_una_gamba: 'calf_one|none',
    plank: 'plank', plank_llpt: 'plank', l_sit: 'l_sit', hollow: 'hollow', pallof: 'pallof'
  };

  function forExercise(exId, override) {
    const m = override || MAP[exId]; if (!m) return null;
    const [key, eq] = m.split('|');
    return D[key] ? { key, def: D[key], equip: eq || null } : null;
  }
  // Ogni combinazione movimento + carico diventa una voce del motore
  const defs = root.OminoDefs = root.OminoDefs || {};
  function regId(a) {
    const eq = a.equip || a.def.load || 'plate', id = a.key + '|' + eq;
    if (!defs[id]) { const base = a.def; defs[id] = Object.assign({}, base, { props: base.props ? (J, b, fr, P) => base.props(J, b, fr, P, eq) : null }); }
    return id;
  }
  /** Avvia un'animazione dentro un elemento. opts: { key: movimento scelto a mano, still: true per l'anteprima ferma }. */
  function mount(el, exId, opts) {
    opts = opts || {};
    const a = forExercise(exId, opts.key);
    if (!a || !el) return null;
    const box = document.createElement('div'); box.style.cssText = 'width:100%;height:100%';
    el.appendChild(box);
    const reduce = root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    O.mount(box, regId(a), opts.still != null || reduce ? { still: true } : {});
    return { stop() { box.remove(); } };
  }
  root.Anim = { DEF: D, MAP, forExercise, mount, has: (id, key) => !!forExercise(id, key) };
})(typeof window !== 'undefined' ? window : globalThis);
