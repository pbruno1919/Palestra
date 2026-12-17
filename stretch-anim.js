/* Palestra — pose degli allungamenti tra le serie, prese dall'app Stretching (stesso motore omino.js).
   Le voci finiscono in OminoDefs con il prefisso "st_".
   Coordinate: y = 0 è il pavimento, y negativo verso l'alto; vista laterale = la figura guarda a destra.
   Angoli in gradi: 0 = su, 90 = destra, 180 = giù, -90 = sinistra.
   Ogni voce: view, keys = [[posa, secondi per arrivarci, secondi di tenuta]], ghost = indice della posa in trasparenza,
   muscles = zone in vermiglio { seg, t: [inizio, fine], k: [bordo, interno] }, props = attrezzi. */
(function () {
  'use strict';
  const A = window.Omino, add = A.add;
  const D = {};
  const at = (x, y) => [x, y];

  // ---------------------------------------------------------------- zone muscolari ricorrenti (vista laterale)
  const M = {
    ham: (seg, op) => ({ seg: seg || 'thighN', t: [.1, .92], k: [-1.03, -.12], op }),
    quad: (seg, op) => ({ seg: seg || 'thighN', t: [.1, .95], k: [1.03, .12], op }),
    calf: (seg, op) => ({ seg: seg || 'shinN', t: [.04, .66], k: [-1.04, -.08], op }),
    flexT: op => ({ seg: 'thighN', t: [-.04, .42], k: [1.03, .2], op }),
    flexB: op => ({ seg: 'torso', t: [-.06, .24], k: [1.03, .25], op }),
    glute: op => ({ seg: 'torso', t: [-.13, .15], k: [-1.03, -.12], op }),
    abs: op => ({ seg: 'torso', t: [.16, .6], k: [1.03, .28], op }),
    pec: op => ({ seg: 'torso', t: [.6, .87], k: [1.03, .3], op }),
    delt: op => ({ seg: 'uaN', t: [0, .45], k: [1.03, .15], op }),
    lat: op => ({ seg: 'torso', t: [.44, .88], k: [-1.03, -.25], op }),
    tri: op => ({ seg: 'uaN', t: [.06, .75], k: [-1.03, -.15], op }),
    low: op => ({ seg: 'torso', t: [.05, .4], k: [-1.03, -.25], op }),
    // vista frontale: B = lato interno della coscia (adduttori), A = esterno
    addL: op => ({ seg: 'thighL', t: [.03, .8], k: [-1.03, -.02], op }),
    addR: op => ({ seg: 'thighR', t: [.03, .8], k: [-1.03, -.02], op }),
    hipL: op => ({ seg: 'thighL', t: [-.02, .36], k: [1.03, .25], op }),
    hipR: op => ({ seg: 'thighR', t: [-.02, .36], k: [1.03, .25], op }),
    flankL: op => ({ seg: 'torso', t: [.3, .93], k: [-1.03, -.35], op }),
    flankR: op => ({ seg: 'torso', t: [.3, .93], k: [1.03, .35], op })
  };
  const hang = { ua: 182, fa: 178 };

  // ================================================================= RISCALDAMENTO
  {
    const base = (kL, kR, torso, extra) => Object.assign({ root: at(0, -100), torso: torso || 0, tk: .8,
      legL: { ankle: at(-82, -9), knee: kL, ft: 235, fk: .55 }, legR: { ankle: at(82, -9), knee: kR, ft: 125, fk: .55 },
      armL: { ik: ['mix', 'pelvis', 'sh', .66, -9, 0] }, armR: { ik: ['mix', 'pelvis', 'sh', .66, 9, 0] } }, extra || {});
    const N = base(at(-106, -118), at(106, -118));
    D.add_squat_drill = { view: 'front', ghost: -1,
      keys: [[N, 1.2, .5], [base(at(-140, -104), at(100, -120)), 1.4, .6], [N, 1.2, .2], [base(at(-100, -120), at(140, -104)), 1.4, .6],
        [N, 1.2, .3], [base(at(-112, -112), at(104, -122), -14, { root: at(-10, -102) }), 1.8, .3], [base(at(-104, -122), at(112, -112), 14, { root: at(10, -102) }), 2.2, .3], [N, 1.6, .5]],
      muscles: [M.addL(.85), M.addR(.85)] };
  }
  D.polp_falso_affondo = { view: 'side', mat: [-140, 150], ghost: 1,
    keys: [[{ root: at(-38, -150), torso: 0, legN: { ik: at(76, -9), ft: 90 }, legF: { th: at(-78, -14), sh: -92, ft: -96 }, armN: { ik: ['kneeN', -6, -16] }, armF: { ik: ['kneeN', -12, -12] } }, 1.4, .3],
      [{ root: at(6, -136), torso: 7, legN: { ik: at(76, -9), ft: 90 }, legF: { th: at(-78, -14), sh: -92, ft: -96 }, armN: { ik: ['kneeN', -6, -16] }, armF: { ik: ['kneeN', -12, -12] } }, 1.6, 1.2]],
    muscles: [{ seg: 'shinN', t: [.04, .8], k: [-1.04, -.08] }] };
  {
    const P = (rootX, torso, kL, kR) => ({ root: at(rootX, -116), torso, tk: .86, pa: 0,
      legL: { ankle: at(-138, -9), knee: kL, ft: 240, fk: .55 }, legR: { ankle: at(138, -9), knee: kR, ft: 120, fk: .55 },
      armL: { ik: ['mix', 'pelvis', 'sh', .66, -9, 0] }, armR: { ik: ['mix', 'pelvis', 'sh', .66, 9, 0] } });
    D.add_sumo = { view: 'front', ghost: -1,
      keys: [[P(0, 0, at(-150, -122), at(150, -122)), 1.2, 1.4], [P(6, -8, at(-152, -120), at(146, -124)), 2, .4], [P(-6, 8, at(-146, -124), at(152, -120)), 2.4, .4], [P(0, 0, at(-150, -122), at(150, -122)), 2, 1]],
      muscles: [M.addL(), M.addR()] };
  }
  {
    const F = 186;
    const P = (s, depth) => {
      const px = s * 124, py = -262 + 142 * depth - (1 - Math.abs(s)) * depth * 26;
      const bendL = s < 0 ? Math.abs(s) * depth : 0, bendR = s > 0 ? s * depth : 0;
      const kL = A.lerpP(A.lerpP([px - 29, py], [-F, -9], .5), [-F - 24, -116], bendL);
      const kR = A.lerpP(A.lerpP([px + 29, py], [F, -9], .5), [F + 24, -116], bendR);
      return { root: at(px, py), torso: -s * 4 * depth, tk: 1 - .16 * depth, pa: -s * 4 * depth,
        legL: { ankle: at(-F, -9), knee: kL, ft: 240 - 150 * Math.max(0, s) * depth, fk: .55 + .25 * Math.max(0, s) * depth },
        legR: { ankle: at(F, -9), knee: kR, ft: 120 + 150 * Math.max(0, -s) * depth, fk: .55 + .25 * Math.max(0, -s) * depth },
        armL: { ik: ['mix', 'pelvis', 'sh', .64, -10, 0] }, armR: { ik: ['mix', 'pelvis', 'sh', .64, 10, 0] },
        mL: Math.max(0, s) * depth, mR: Math.max(0, -s) * depth };
    };
    D.add_cosacco_basso = { view: 'front', ghost: 0,
      keys: [[P(0, 0), 1.6, .8], [P(-1, 1), 2.4, 1.6], [P(0, .7), 1.6, 0], [P(1, 1), 1.6, 1.6], [P(0, 0), 2.4, .6]],
      muscles: [M.addL(p => p.mL), M.addR(p => p.mR)],
      props: (J, b, fr) => fr.kb('kb', add(A.lerpP(J.handL, J.handR, .5), [0, 22])) };
  }
  {
    const P = (x, y, torso) => ({ root: at(x, y), torso, legN: { th: at(-44, -14), sh: -92, ft: -97 }, legF: { ik: at(112, -9), ft: 90 },
      armN: { ik: ['mix', 'nb', 'headTop', .55, -26, 0], bend: -1 }, armF: { ik: ['mix', 'nb', 'headTop', .55, -30, 0], bend: -1 } });
    D.anca_pulsazioni = { view: 'side', mat: [-170, 160], ghost: 2,
      keys: [[P(-22, -146, -2), 1.4, .3], [P(8, -130, -4), 1.6, .2], [P(14, -122, -5), .9, .1], [P(8, -130, -4), .9, .1], [P(14, -122, -5), .9, .1], [P(8, -130, -4), .9, .1], [P(16, -120, -5), .9, .4]],
      muscles: [M.flexT(), M.flexB()] };
  }

  // ================================================================= BLOCCO 1 · A
  {
    const P = (th, pull) => ({ root: at(0, -36), torso: -90, headA: -90,
      legF: { th, sh: th + 92, ft: th + 182 },
      legN: { th: 42, thK: .8, sh: ['kneeF', -10, 10], shK: .9, ft: -60 },
      armN: { ik: ['mix', 'hipF', 'kneeF', pull, -4, 10], bend: -1 }, armF: { ik: ['mix', 'hipF', 'kneeF', pull, -8, 6], bend: -1 } });
    D.glutei_quattro = { view: 'side', mat: [-260, 160], ghost: 1,
      keys: [[P(-4, .8), 1.4, .6], [P(-34, .78), 2.6, 3]],
      muscles: [{ seg: 'thighN', t: [-.04, .4], k: [-1.03, -.15] }, M.glute(.6)] };
  }
  D.polp_muro = { view: 'side', ghost: 1,
    keys: [[{ root: at(-16, -266), torso: 12, legN: { ik: at(-110, -9), ft: 90 }, legF: { ik: at(70, -9), ft: 90 }, armN: { ik: at(146, -398) }, armF: { ik: at(146, -392) } }, 1.4, .5],
      [{ root: at(14, -256), torso: 24, legN: { ik: at(-110, -9), ft: 90 }, legF: { ik: at(70, -9), ft: 90 }, armN: { ik: at(146, -398) }, armF: { ik: at(146, -392) } }, 2.4, 3]],
    muscles: [M.calf()], props: (J, b) => b.wall('w', 148, -620) };
  D.polp_busto = { view: 'side', ghost: 1,
    keys: [[{ root: at(-6, -268), torso: 26, legN: { ik: at(0, -11), ft: 66 }, armN: hang, armF: hang }, 1.4, .5],
      [{ root: at(-40, -258), torso: 112, head: 12, legN: { ik: at(0, -11), ft: 66 }, armN: { ua: 182, fa: 176 }, armF: { ua: 178, fa: 172 } }, 2.6, 3]],
    muscles: [M.calf(), M.ham(null, .55)], props: (J, b) => b.box('st', 8, 64, -20) };
  {
    const P = (th, sh, ft, hold) => ({ root: at(0, -34), torso: -90, headA: -92,
      legF: { th: 92, sh: 92, ft: 2 }, legN: { th, sh, ft },
      armN: { ik: ['mix', 'hipN', 'ankleN', hold, 0, 0], bend: -1 }, armF: { ik: ['mix', 'hipN', 'ankleN', hold, -4, 0], bend: -1 } });
    D.fem_chiusura_sup = { view: 'side', mat: [-260, 310], ghost: 1,
      keys: [[P(-32, 58, 148, .62), 1.4, 1.6], [P(-12, -12, 72, .66), 2.8, 2.6], [P(-32, 58, 148, .62), 2.4, .6]],
      muscles: [M.ham(), M.calf(null, .5)] };
  }
  {
    const P = (x, y, torso, hand) => ({ root: at(x, y), torso, legN: { th: at(-20, -14), sh: -6, ft: -20 }, legF: { ik: at(150, -9), ft: 90 },
      armN: { ik: hand }, armF: { ik: hand } });
    D.anca_couch = { view: 'side', mat: [-38, 200], ghost: 1,
      keys: [[P(6, -142, 30, ['mix', 'hipF', 'kneeF', .95, 0, -14]), 1.4, .6], [P(30, -138, -3, ['mix', 'hipF', 'kneeF', .6, 0, -20]), 2.8, 3]],
      muscles: [M.quad(), M.flexT(), M.flexB()], props: (J, b) => b.wall('w', -64, -560) };
    D.anca_band = Object.assign({}, D.anca_couch, { props: (J, b, fr) => { b.wall('w', -64, -560); b.barsSide('post', 330, -300); fr.band('band', add(J.pelvis, [4, 10]), [330, -150]); } });
  }
  D.glutei_panca = { view: 'side', ghost: 1,
    keys: [[{ root: at(112, -150), torso: 12, legN: { th: at(212, -112), sh: 250, shK: .42, ft: 205 }, legF: { ik: at(-170, -9), ft: 96 }, armN: { ik: at(236, -104) }, armF: { ik: at(230, -104) } }, 1.4, .5],
      [{ root: at(96, -132), torso: 72, head: 8, legN: { th: at(212, -112), sh: 250, shK: .42, ft: 205 }, legF: { ik: at(-170, -9), ft: 96 }, armN: { ik: at(268, -104) }, armF: { ik: at(262, -104) } }, 2.6, 3]],
    muscles: [M.glute(), { seg: 'thighN', t: [-.04, .3], k: [-1.03, -.2] }], props: (J, b) => b.bench('b', 40, 280, -96) };
  {
    const P = (th, sh, ft, torso, head, reach) => ({ root: at(0, -30), torso, head, legN: { th, sh, ft }, armN: { ik: ['mix', 'kneeN', 'ankleN', reach, 0, -10] }, armF: { ik: ['mix', 'kneeN', 'ankleN', reach, -6, -10] } });
    const S = P(90, 90, 4, 36, 0, .5), B = P(52, 126, 30, 66, 14, .78), Cc = P(90, 90, 12, 64, 16, .8);
    D.fem_pike_seduto = { view: 'side', mat: [-130, 330], ghost: 2,
      keys: [[S, 1.4, .5], [B, 2, .8], [Cc, 2.6, 2.4], [B, 1.8, .3], [S, 2, .5]],
      muscles: [M.ham(), M.calf(null, .45)] };
  }
  D.addome_cobra = { view: 'side', mat: [-300, 200], ghost: 1,
    keys: [[{ root: at(0, -24), torso: 90, head: -4, legN: { th: -90, sh: -90, ft: -93 }, armN: { ik: at(128, -8), bend: -1 }, armF: { ik: at(122, -8), bend: -1 } }, 1.4, .6],
      [{ root: at(0, -26), torso: 32, arch: 40, head: -18, legN: { th: -90, sh: -90, ft: -93 }, armN: { ik: at(128, -8), bend: -1 }, armF: { ik: at(122, -8), bend: -1 } }, 2.6, 3]],
    muscles: [M.abs(), M.flexB(.7)] };
  {
    const bridge = (rx, ry, torso, arch, headA, hands, extra) => Object.assign({ root: at(rx, ry), torso, arch, headA, legN: { ik: at(100, -9), ft: 90 }, armN: hands, armF: hands }, extra || {});
    const lie = (hands, headA) => bridge(0, -30, -90, 0, headA == null ? -92 : headA, hands);
    const flat = { ua: 95, fa: 93 };
    D.ponte_corto = { view: 'side', mat: [-260, 170], ghost: 1,
      keys: [[lie(flat), 1.4, .6], [bridge(-6, -138, -128, 14, -96, flat), 2.4, 3]],
      muscles: [M.flexT(), { seg: 'torso', t: [-.06, .55], k: [1.03, .25] }] };
    const hands = { ik: at(-132, -9), bend: -1 };
    D.ponte_basso = { view: 'side', mat: [-260, 170], ghost: 1,
      keys: [[lie(hands), 1.4, .6], [bridge(0, -196, -128, 46, 204, hands), 2.6, 3]],
      muscles: [M.flexT(), { seg: 'torso', t: [-.06, .6], k: [1.03, .25] }] };
    D.ponte_medio = { view: 'side', mat: [-260, 170], ghost: 1,
      keys: [[lie(hands), 1.4, .6], [bridge(-10, -236, -140, 62, 200, { ik: at(-118, -9), bend: -1 }), 2.8, 3]],
      muscles: [M.flexT(), { seg: 'torso', t: [-.06, .62], k: [1.03, .25] }, M.delt(.7)] };
    D.ponte_alto = { view: 'side', mat: [-260, 170], ghost: 1,
      keys: [[lie(hands), 1.4, .6], [bridge(-18, -270, -150, 78, 206, { ik: at(-104, -9), bend: -1 }), 3, 3]],
      muscles: [M.flexT(), { seg: 'torso', t: [-.06, .66], k: [1.03, .25] }, M.delt()] };
    const rz = (rx, ry, torso, arch, headA) => ({ root: at(rx, ry), torso, arch, headA, legN: { ik: at(112, -80), ft: 90 }, armN: hands, armF: hands });
    D.ponte_rialzo = { view: 'side', mat: [-260, 60], ghost: 2,
      keys: [[rz(10, -222, -136, 56, 212), 1.6, 1.2], [rz(-20, -232, -146, 62, 218), 1.1, .2], [rz(-46, -226, -156, 66, 226), 1.1, .3], [rz(-20, -232, -146, 62, 218), 1.1, .2], [rz(-46, -226, -156, 66, 226), 1.1, .3], [rz(10, -222, -136, 56, 212), 1.6, 1]],
      muscles: [M.flexT(), { seg: 'torso', t: [-.06, .62], k: [1.03, .25] }, M.delt()], props: (J, b) => b.box('st', 66, 168, -70) };
  }
  D.spalle_panca = { view: 'side', mat: [-240, 220], ghost: 1,
    keys: [[{ root: at(30, -36), torso: -67, headA: -82, legN: { ik: at(150, -9), ft: 90 }, armN: { ua: 2, fa: 4 }, armF: { ua: 0, fa: 2 } }, 1.4, .6],
      [{ root: at(30, -36), torso: -67, headA: -80, legN: { ik: at(150, -9), ft: 90 }, armN: { ua: -96, fa: -100 }, armF: { ua: -94, fa: -98 } }, 2.8, 3]],
    muscles: [M.lat(), M.tri()], props: (J, b, fr) => { b.box('bx', -150, -62, -64); fr.dot('st', J.wristN, 7); } };

  // ================================================================= BLOCCO 1 · B (vista frontale per le posizioni a gambe aperte)
  {
    // 90/90: gamba davanti verso chi guarda (accorciata), gamba dietro di lato
    const P = (s, torso, tk, lift) => {
      const L = s < 0, front = L ? 'L' : 'R', sg = L ? -1 : 1;
      const legs = {};
      legs['leg' + front] = { knee: at(sg * 62, 24), ankle: at(-sg * 44, 34), ft: L ? 100 : -100, fk: .7 };
      legs['leg' + (L ? 'R' : 'L')] = { knee: at(-sg * 128, -14), ankle: at(-sg * 136, -52 - (lift || 0)), ft: L ? 20 : -20, fk: .6 };
      return Object.assign({ root: at(0, -40), torso, tk, head: torso * .3,
        armL: { ik: at(-92 - (s < 0 ? 0 : 14), -6) }, armR: { ik: at(92 + (s < 0 ? 14 : 0), -6) }, mL: L ? 1 : 0, mR: L ? 0 : 1 }, legs);
    };
    const up = { root: at(0, -40), torso: 0, tk: 1, legL: { knee: at(-58, -104), ankle: at(-112, 32), ft: 200, fk: .6 }, legR: { knee: at(58, -104), ankle: at(112, 32), ft: 160, fk: .6 },
      armL: { ik: at(-106, -6) }, armR: { ik: at(106, -6) }, mL: 0, mR: 0 };
    D.glutei_9090_scambi = { view: 'front', floor: false, ghost: -1,
      keys: [[P(-1, 0, 1), 1.2, .6], [up, 1.6, .1], [P(1, 0, 1), 1.6, .6], [up, 1.6, .1], [P(-1, 0, 1), 1.6, .4]],
      muscles: [M.hipL(p => p.mL), M.hipR(p => p.mR)] };
    D.glutei_9090 = { view: 'front', floor: false, ghost: 1,
      keys: [[P(-1, 0, 1), 1.4, .6], [P(-1, -6, .58), 2.6, 3]],
      muscles: [M.hipL(p => p.mL)] };
    D.glutei_9090_lift = { view: 'front', floor: false, ghost: 1,
      keys: [[P(-1, 2, .96, 0), 1.2, .3], [P(-1, 6, .96, 48), 1.1, 1], [P(-1, 2, .96, 0), 1.1, .3], [P(-1, 6, .96, 48), 1.1, 1], [P(-1, 2, .96, 0), 1.1, .3]],
      muscles: [M.hipL(.6), { seg: 'thighR', t: [-.02, .5], k: [1.03, .2] }] };
  }
  {
    const P = (far, torso, head, legF) => ({ root: at(0, -30), torso, head, legN: { th: 90, sh: 90, ft: 6 }, legF,
      armN: { ik: ['mix', 'kneeN', 'ankleN', .8, 0, -10] }, armF: { ik: ['mix', 'kneeN', 'ankleN', .75, -6, -10] } });
    const fr = { th: 64, thK: .5, sh: 120, shK: .72, ft: 30 }, bk = { th: 116, thK: .5, sh: -96, shK: .8, ft: -98 };
    D.fem_pike_mono = { view: 'side', mat: [-150, 330], ghost: 1,
      keys: [[P(0, 36, 0, fr), 1.4, .5], [P(0, 64, 14, fr), 2.4, 2.4], [P(0, 36, 0, fr), 2, .3], [P(0, 36, 0, bk), 1.4, .3], [P(0, 62, 14, bk), 2.4, 2.4], [P(0, 36, 0, bk), 2, .3], [P(0, 36, 0, fr), 1.4, .3]],
      muscles: [M.ham(), M.calf(null, .45)] };
  }
  {
    const seat = (kx, ky, ax, ay, torso, tk, push) => ({ root: at(0, -38), torso, tk, head: 0,
      legL: { knee: at(-kx, ky + push), ankle: at(-ax, ay), ft: 95, fk: .55 }, legR: { knee: at(kx, ky + push), ankle: at(ax, ay), ft: -95, fk: .55 },
      armL: { ik: ['mix', 'ankleL', 'ankleR', .5, -14, -6] }, armR: { ik: ['mix', 'ankleL', 'ankleR', .5, 14, -6] } });
    D.add_taylor = { view: 'front', floor: false, ghost: 1,
      keys: [[seat(118, -26, 14, 26, 0, 1, 0), 1.4, .6], [seat(124, -22, 14, 26, 0, .56, 0), 2.6, 2], [seat(128, -22, 14, 26, 0, .56, 6), 1, 1.4], [seat(118, -26, 14, 26, 0, 1, 0), 2.2, .5]],
      muscles: [M.addL(), M.addR()] };
    D.add_diamond = { view: 'front', floor: false, ghost: 1,
      keys: [[seat(98, -22, 12, 58, 0, 1, 0), 1.4, .6], [seat(104, -20, 12, 58, 0, .46, 0), 2.6, 2], [seat(108, -20, 12, 58, 0, .46, 6), 1, 1.4], [seat(98, -22, 12, 58, 0, 1, 0), 2.2, .5]],
      muscles: [M.addL(), M.addR()] };
  }
  {
    const P = (kx, ky) => ({ root: at(0, -40), torso: 0, tk: 1, legL: { knee: at(-kx, ky), ankle: at(-14, 84), ft: 90, fk: .5 }, legR: { knee: at(kx, ky), ankle: at(14, 84), ft: -90, fk: .5 },
      armL: { ua: 205, fa: 192 }, armR: { ua: 155, fa: 168 } });
    D.add_frog_sup = { view: 'front', floor: false, ghost: 1,
      keys: [[P(96, 54), 1.4, .6], [P(140, 14), 2.6, 2.2], [P(148, 10), 1, 1.2], [P(96, 54), 2.2, .5]],
      muscles: [M.addL(), M.addR()], props: (J, b, fr) => { fr.plate('pL', J.kneeL); fr.plate('pR', J.kneeR); } };
  }
  {
    const P = th => ({ root: at(0, -40), torso: 0, back: true, legL: { th: 184, sh: 182, ft: 178, fk: .7 }, legR: { th, sh: th + 88, ft: th + 178, fk: .6 },
      armL: { ua: -64, fa: 84 }, armR: { ua: 64, fa: -84 } });
    D.add_frog_prono = { view: 'front', floor: false, ghost: 1,
      keys: [[P(132), 1.4, .6], [P(94), 2.6, 3], [P(132), 2.2, .5]], muscles: [M.addR()] };
  }
  {
    const P = a => ({ root: at(0, -40), torso: 180, tk: .45, hk: .8, legL: { th: -a, sh: -a, ft: -a - 70, fk: .6 }, legR: { th: a, sh: a, ft: a + 70, fk: .6 },
      armL: { ua: 236, fa: 248 }, armR: { ua: 124, fa: 112 }, legsBehind: true });
    D.add_spaccata_muro = { view: 'front', floor: false, ghost: 1,
      keys: [[P(18), 1.4, .6], [P(52), 2.8, 2], [P(56), 1, 1.4], [P(18), 2.4, .5]],
      muscles: [M.addL(), M.addR()], props: (J, b) => b.panel('wall', -330, -520, 660, 470) };
  }
  {
    const P = (torso, reach, rx) => ({ root: at(rx || 0, -236), torso, tk: -.36, hk: -.9, pa: 0,
      legL: { ik: at(-152, -9), bend: 1, ft: 225, fk: .6 }, legR: { ik: at(152, -9), bend: -1, ft: 135, fk: .6 },
      armL: { ik: ['mix', 'hipL', 'hipR', .5 + (reach - .5) * 4.6, -16, 212] }, armR: { ik: ['mix', 'hipL', 'hipR', .5 + (reach - .5) * 4.6, 16, 212] } });
    const stand = { root: at(0, -244), torso: 0, tk: 1, pa: 0, legL: { ik: at(-152, -9), bend: 1, ft: 225, fk: .6 }, legR: { ik: at(152, -9), bend: -1, ft: 135, fk: .6 },
      armL: { ik: ['mix', 'hipL', 'hipR', 0, -16, 40] }, armR: { ik: ['mix', 'hipL', 'hipR', 1, 16, 40] } };
    D.add_standing_pancake = { view: 'front', ghost: 2,
      keys: [[stand, 1.4, .6], [P(0, .5), 2.6, .6], [P(-34, .82, -16), 1.8, .5], [P(34, .18, 16), 2.6, .5], [P(0, .5), 1.8, 1.6], [stand, 2.6, .4]],
      muscles: [M.addL(), M.addR()] };
  }
  D.dorsali_side = { view: 'front', ghost: 1,
    keys: [[{ root: at(0, -268), torso: 0, legL: { ik: at(-30, -9), ft: 200 }, legR: { ik: at(30, -9), ft: 160 }, armL: { ik: at(-126, -330) }, armR: { ik: at(-112, -500), bend: 1 } }, 1.4, .6],
      [{ root: at(52, -262), torso: -30, pa: -8, head: -6, legL: { ik: at(-30, -9), ft: 200 }, legR: { ik: at(30, -9), ft: 160 }, armL: { ik: at(-126, -330) }, armR: { ik: at(-118, -470), bend: 1 } }, 2.6, 3]],
    muscles: [M.flankR(), { seg: 'uaR', t: [0, .55], k: [-1.03, -.2] }], props: (J, b) => b.bars('bars', -170, -600) };
  D.petto_anello = { view: 'side', ghost: 1,
    keys: [[{ root: at(0, -268), torso: 2, legN: { ik: at(-24, -9), ft: 90 }, legF: { ik: at(54, -9), ft: 90 }, armN: { ik: at(-96, -372), bend: 1 }, armF: hang }, 1.4, .6],
      [{ root: at(30, -264), torso: 10, legN: { ik: at(-24, -9), ft: 90 }, legF: { ik: at(54, -9), ft: 90 }, armN: { ik: at(-96, -372), bend: 1 }, armF: hang }, 2.6, 3]],
    muscles: [M.pec(), M.delt()], props: (J, b) => b.ring('r', [-96, -372], -640) };
  D.petto_anelli = { view: 'side', ghost: 1,
    keys: [[{ root: at(-15, -159), torso: 55, head: 6, legN: { ik: at(-230, -9), ft: 100 }, armN: { ik: at(150, -112), bend: 1 }, armF: { ik: at(144, -112), bend: 1 } }, 1.4, .6],
      [{ root: at(20, -70), torso: 76, head: 2, legN: { ik: at(-230, -9), ft: 100 }, armN: { ik: at(150, -112), bend: 1 }, armF: { ik: at(144, -112), bend: 1 } }, 2.8, 3]],
    muscles: [M.pec(), M.delt()], props: (J, b, fr) => { b.ring('r2', [144, -112], -640); fr.ring('r1', [150, -112], -640); } };
  D.spalle_est = { view: 'side', ghost: 1,
    keys: [[{ root: at(0, -272), torso: 0, legN: { ik: at(0, -9), ft: 90 }, armN: { ik: at(-62, -208), bend: 1 }, armF: { ik: at(-66, -208), bend: 1 } }, 1.4, .6],
      [{ root: at(10, -192), torso: 7, legN: { ik: at(0, -9), ft: 90 }, armN: { ik: at(-62, -208), bend: 1 }, armF: { ik: at(-66, -208), bend: 1 } }, 2.6, 3]],
    muscles: [M.pec(), M.delt()], props: (J, b) => b.barsSide('bars', -76, -560) };

  // ================================================================= BLOCCO 2
  D.fem_chiusura_muro = { view: 'side', mat: [-270, 80], ghost: 1,
    keys: [[{ root: at(-16, -30), torso: -90, headA: -92, legN: { th: 14, sh: 14, ft: 96 }, legF: { th: 92, sh: 92, ft: 2 }, armN: { ua: 95, fa: 93 } }, 1.4, .6],
      [{ root: at(6, -30), torso: -90, headA: -92, legN: { th: 2, sh: 2, ft: 86 }, legF: { th: 92, sh: 92, ft: 2 }, armN: { ua: 95, fa: 93 } }, 2.6, 3]],
    muscles: [M.ham(), M.calf(null, .5)], props: (J, b) => b.wall('w', 46, -560) };
  {
    const P = (x, y, torso, head) => ({ root: at(x, y), torso, head, legN: { ik: at(160, -12), bend: -1, ft: 16 }, legF: { th: at(-92, -14), sh: -92, ft: -96 },
      armN: { ik: at(116, -48) }, armF: { ik: at(110, -48) } });
    D.fem_chiusura_sag = { view: 'side', mat: [-230, 220], ghost: 1,
      keys: [[P(-58, -138, 28, 0), 1.4, .6], [P(-80, -118, 72, 12), 2.6, 3]],
      muscles: [M.ham()], props: (J, b) => { b.block('bl', 94, -40, 40, 40); } };
  }
  {
    const P = (nIk, fIk, mN, mF) => ({ root: at(0, -114), torso: 74, head: 10, legN: { ik: nIk, ft: 60 }, legF: { ik: fIk, ft: 60 },
      armN: { ik: ['sh', 36, 124] }, armF: { ik: ['sh', 30, 124] }, mN, mF });
    D.fem_pike_panca = { view: 'side', ghost: -1,
      keys: [[P(at(240, -10), at(150, -10), 1, 0), 1.4, .6], [P(at(150, -10), at(240, -10), 0, 1), 1.6, .6], [P(at(240, -10), at(150, -10), 1, 0), 1.6, .6]],
      muscles: [M.ham('thighN', p => p.mN), M.ham('thighF', p => p.mF)],
      props: (J, b, fr) => { b.bench('b', -120, 30, -94); fr.kb('kb', add(A.lerpP(J.handN, J.handF, .5), [0, 14])); } };
  }
  D.fem_pike_piedi = { view: 'side', ghost: 1,
    keys: [[{ root: at(0, -256), torso: 10, legN: { ik: at(96, -9), ft: 22 }, legF: { ik: at(-82, -9), ft: 90 }, armN: { ik: ['mix', 'hipN', 'kneeN', .7, 8, -6] }, armF: { ik: ['mix', 'hipN', 'kneeN', .7, 2, -6] } }, 1.4, .6],
      [{ root: at(-26, -236), torso: 84, head: 14, legN: { ik: at(96, -9), ft: 22 }, legF: { ik: at(-82, -9), ft: 90 }, armN: { ik: ['mix', 'kneeN', 'ankleN', .3, 0, -14] }, armF: { ik: ['mix', 'kneeN', 'ankleN', .3, -6, -14] } }, 2.6, 3]],
    muscles: [M.ham()] };
  {
    const P = (torso, tk, head, aL, aR) => ({ root: at(0, -38), torso, tk, head, pa: 0,
      legL: { knee: at(-112, -26), ankle: at(-16, 16), ft: 100, fk: .6 }, legR: { ik: at(268, -12), bend: -1, ft: 0, fk: .7 },
      armL: { ik: aL }, armR: { ik: aR } });
    D.add_half_pancake = { view: 'front', floor: false, ghost: 1,
      keys: [[P(0, 1, 0, at(-84, -8), at(84, -8)), 1.4, .6], [P(48, .86, 14, at(150, -80), at(220, -26)), 2.6, 2.2], [P(0, 1, 0, at(-84, -8), at(84, -8)), 2, .4], [P(8, .5, 0, at(30, 10), at(80, 0)), 2.4, 2.2], [P(0, 1, 0, at(-84, -8), at(84, -8)), 2, .4]],
      muscles: [M.addR(), { seg: 'thighR', t: [.1, .9], k: [.4, -.4], op: .35 }] };
  }
  D.spalle_flex_tese = { view: 'side', ghost: 1,
    keys: [[{ root: at(0, -270), torso: 56, legN: { ik: at(0, -9), ft: 90 }, armN: { ik: at(172, -150), bend: 1 }, armF: { ik: at(168, -150), bend: 1 } }, 1.4, .6],
      [{ root: at(-24, -262), torso: 102, head: -12, legN: { ik: at(0, -9), ft: 90 }, armN: { ik: at(172, -150), bend: 1 }, armF: { ik: at(168, -150), bend: 1 } }, 2.6, 3]],
    muscles: [M.lat(), M.tri()], props: (J, b) => b.barsSide('bars', 182, -560) };

  // ================================================================= BLOCCO 3
  {
    const P = (x, y, torso) => ({ root: at(x, y), torso, legN: { th: at(-34, -14), sh: -92, ft: -97 }, legF: { ik: at(120, -9), ft: 90 },
      armN: { ik: ['sh', 34, 58], bend: 1 }, armF: { ik: ['sh', 28, 58], bend: 1 } });
    D.anca_affondo_peso = { view: 'side', mat: [-160, 170], ghost: 1,
      keys: [[P(-18, -148, -1), 1.4, .4], [P(26, -120, -4), 2.6, 2], [P(-18, -148, -1), 1.8, .4]],
      muscles: [M.flexT(), M.flexB(), M.quad(null, .5)], props: (J, b, fr) => fr.kb('kb', add(J.handN, [8, 18]), 17) };
  }
  {
    const P = y => ({ root: at(0, y), torso: 0, legN: { ik: at(-262, -11), bend: -1, ft: -96 }, legF: { ik: at(262, -11), bend: -1, ft: 8 },
      armN: { ik: ['pelvis', 26, -y - 46], bend: 1 }, armF: { ik: ['pelvis', 20, -y - 46], bend: 1 } });
    D.anca_sagittale = { view: 'side', mat: [-300, 300], ghost: 1,
      keys: [[P(-96), 1.4, .6], [P(-70), 2.6, 3]],
      muscles: [M.flexT(), M.flexB(.7), M.ham('thighF')], props: (J, b) => { b.block('bl', -26, -40, 52, 40); b.block('bh', 4, -46, 44, 46); } };
  }
  D.fem_pike_inverso = { view: 'side', mat: [-270, 140], ghost: 1,
    keys: [[{ root: at(0, -34), torso: -90, headA: -92, legN: { th: 0, sh: 0, ft: 90 }, armN: { ik: at(-232, -36), bend: -1 }, armF: { ik: at(-232, -42), bend: -1 } }, 1.2, .3],
      [{ root: at(14, -66), torso: -100, headA: -94, legN: { th: -56, sh: -56, ft: 34 }, armN: { ik: at(-232, -36), bend: -1 }, armF: { ik: at(-232, -42), bend: -1 } }, 1.6, .3],
      [{ root: at(0, -34), torso: -90, headA: -92, legN: { th: 0, sh: 0, ft: 90 }, armN: { ik: at(-232, -36), bend: -1 }, armF: { ik: at(-232, -42), bend: -1 } }, 1.4, .2],
      [{ root: at(18, -74), torso: -102, headA: -94, legN: { th: -62, sh: -62, ft: 28 }, armN: { ik: at(-232, -36), bend: -1 }, armF: { ik: at(-232, -42), bend: -1 } }, 1.8, 2.4]],
    muscles: [M.ham(), M.low(.6)], props: (J, b) => b.barsSide('bars', -244, -520) };
  {
    const P = (x, y, torso, ua) => ({ root: at(x, y), torso, head: -14, legN: { th: at(0, -14), sh: -92, ft: -92 }, armN: { ua, fa: 92 }, armF: { ua, fa: 92 } });
    D.add_frog_rolls = { view: 'side', mat: [-170, 280], ghost: -1,
      keys: [[P(0, -146, 106, 178), 1.4, .4], [P(-62, -100, 98, 168), 1.8, .5], [P(36, -146, 112, 184), 2, .5], [P(0, -146, 106, 178), 1.4, .3]],
      muscles: [{ seg: 'thighN', t: [.06, .78], k: [.62, -.62] }] };
  }
  {
    const P = (feet, y, tk) => ({ root: at(0, y), torso: 0, tk, pa: 0, legL: { ik: at(-feet, -11), bend: 1, ft: 0, fk: .7 }, legR: { ik: at(feet, -11), bend: -1, ft: 0, fk: .7 },
      armL: { ik: at(-34, -50) }, armR: { ik: at(34, -50) } });
    D.add_box_split = { view: 'front', ghost: 1,
      keys: [[P(230, -146, 1), 1.4, .6], [P(272, -86, .98), 2.8, 3], [P(230, -146, 1), 2.4, .5]],
      muscles: [M.addL(), M.addR()], props: (J, b) => { b.block('bl', -46, -44, 92, 44); } };
  }
  {
    const P = (torso, tk, head, aL, aR, mL, mR) => ({ root: at(0, -38), torso, tk, head, pa: 0,
      legL: { ik: at(-268, -12), bend: 1, ft: 0, fk: .7 }, legR: { ik: at(268, -12), bend: -1, ft: 0, fk: .7 }, armL: { ik: aL }, armR: { ik: aR }, mL, mR });
    D.add_lateral_pancake = { view: 'front', floor: false, ghost: 1,
      keys: [[P(0, 1, 0, at(-80, -8), at(80, -8), .4, .4), 1.4, .5], [P(46, 1, 12, at(170, -190), at(200, -20), .3, 1), 2.6, 2.4], [P(0, 1, 0, at(-80, -8), at(80, -8), .4, .4), 2, .3], [P(-46, 1, -12, at(-200, -20), at(-170, -190), 1, .3), 2.6, 2.4], [P(0, 1, 0, at(-80, -8), at(80, -8), .4, .4), 2, .3]],
      muscles: [M.addL(p => p.mL), M.addR(p => p.mR), M.flankL(p => (p.mR - .3) * 1.4), M.flankR(p => (p.mL - .3) * 1.4)] };
  }
  D.spalle_est_attiva = { view: 'side', ghost: 1,
    keys: [[{ root: at(0, -272), torso: 0, legN: { ik: at(0, -9), ft: 90 }, armN: { ua: 190, fa: 188 }, armF: { ua: 188, fa: 186 } }, 1.2, .3],
      [{ root: at(0, -272), torso: -2, legN: { ik: at(0, -9), ft: 90 }, armN: { ua: 238, fa: 236 }, armF: { ua: 236, fa: 234 } }, 1.4, 1.2],
      [{ root: at(0, -272), torso: 0, legN: { ik: at(0, -9), ft: 90 }, armN: { ua: 190, fa: 188 }, armF: { ua: 188, fa: 186 } }, 1.4, .4]],
    muscles: [M.pec(), M.delt()], props: (J, b, fr) => fr.dot('st', J.wristN, 8) };
  D.dorsali_lato = { view: 'side', ghost: 1,
    keys: [[{ root: at(0, -270), torso: 18, legN: { ik: at(16, -9), ft: 90 }, armN: { ik: at(166, -286), bend: 1 }, armF: { ik: at(162, -286), bend: 1 } }, 1.4, .6],
      [{ root: at(-48, -246), torso: 86, head: -6, legN: { ik: at(16, -9), ft: 90 }, armN: { ik: at(166, -286), bend: 1 }, armF: { ik: at(162, -286), bend: 1 } }, 2.6, 3]],
    muscles: [M.lat(), M.tri(.6)], props: (J, b) => b.barsSide('bars', 178, -560) };


  // ================================================================= 0.4.2 · varianti di casa e pose riviste (omino a cerniere)
  {
    // Glutei e piriformi supino: la gamba sotto (lontana) viene tirata al petto, la caviglia vicina è appoggiata sul suo ginocchio
    const P = (th, sh, pull) => ({ root: at(0, -30), torso: -90, headA: -92,
      legF: { th, sh, ft: sh + 88 },
      legN: { ik: ['kneeF', 4, -10], thK: .62, shK: .92, bend: 1, ft: 120 },
      armN: { ik: ['mix', 'hipF', 'kneeF', pull, -6, 8], bend: -1 }, armF: { ik: ['mix', 'hipF', 'kneeF', pull, -10, 4], bend: -1 } });
    D.glutei_quattro = { view: 'side', mat: [-260, 220], ghost: 1,
      keys: [[P(34, 150, .7), 1.4, .6], [P(-8, 82, .82), 2.6, 3]],
      muscles: [M.glute(), { seg: 'thighN', t: [-.04, .5], k: [-1.03, -.15] }] };
  }
  {
    // 90/90 visto di fronte: gamba davanti con il ginocchio in fuori e la tibia di traverso, gamba dietro di lato con la tibia che va indietro
    const P = (torso, tk, lift, extra) => Object.assign({ root: at(0, -46), torso, tk, head: torso * .2,
      legL: { knee: at(-118, -4), ankle: at(36, 14), ft: 96, fk: .7 },
      legR: { knee: at(140, -24), ankle: at(160, -118 - (lift || 0)), ft: 20, fk: .6 },
      armL: { ik: at(-100, 4) }, armR: { ik: at(96, -10) }, mL: 1, mR: 0 }, extra || {});
    const mirror = Q => Object.assign({}, Q, { legL: { knee: at(-140, -24), ankle: at(-160, -118), ft: -20, fk: .6 }, legR: { knee: at(118, -4), ankle: at(-36, 14), ft: -96, fk: .7 },
      armL: { ik: at(-96, -10) }, armR: { ik: at(100, 4) }, mL: 0, mR: 1 });
    const up = { root: at(0, -46), torso: 0, tk: 1, legL: { knee: at(-70, -150), ankle: at(-96, 0), ft: 200, fk: .6 }, legR: { knee: at(70, -150), ankle: at(96, 0), ft: 160, fk: .6 },
      armL: { ik: at(-112, 4) }, armR: { ik: at(112, 4) }, mL: 0, mR: 0 };
    const mat = (J, b) => b.topMat('m', -230, -200, 460, 260);
    D.glutei_9090_scambi = { view: 'front', floor: false, ghost: -1, still: 0,
      keys: [[P(0, 1), 1.2, .8], [up, 1.6, .2], [mirror(P(0, 1)), 1.6, .8], [up, 1.6, .2], [P(0, 1), 1.6, .4]],
      muscles: [M.hipL(p => p.mL), M.hipR(p => p.mR)] };
    D.glutei_9090 = { view: 'front', floor: false, ghost: 1,
      keys: [[P(0, 1), 1.4, .6], [P(-4, .55, 0, { head: 0 }), 2.6, 3]],
      muscles: [M.hipL(), { seg: 'thighL', t: [-.02, .5], k: [-1.03, -.2], op: .5 }] };
    D.glutei_9090_lift = { view: 'front', floor: false, ghost: 1,
      keys: [[P(0, 1, 0), 1.2, .3], [P(4, 1, 52), 1.1, 1], [P(0, 1, 0), 1.1, .3], [P(4, 1, 52), 1.1, 1], [P(0, 1, 0), 1.1, .3]],
      muscles: [M.hipL(.6), { seg: 'thighR', t: [-.02, .5], k: [1.03, .2] }] };
  }
  // Viste dall'alto delle posizioni sdraiate: un tappetino sotto la figura fa capire che è a terra
  D.add_frog_prono = Object.assign({}, D.add_frog_prono, { props: (J, b) => b.topMat('m', -170, -330, 340, 640) });
  D.add_frog_sup = Object.assign({}, D.add_frog_sup, { props: (J, b, fr) => { b.topMat('m', -230, -330, 460, 470); fr.plate('pL', J.kneeL); fr.plate('pR', J.kneeR); } });


  {
    // Spaccata al muro vista dai piedi del tappetino: muro sullo sfondo, gambe aperte a V contro il muro, busto e testa verso chi guarda
    const P = a => ({ root: at(0, -64), torso: 180, tk: .5, hk: .9, head: 0, pa: 0, legL: { th: -a, sh: -a, ft: -a - 70, fk: .6 }, legR: { th: a, sh: a, ft: a + 70, fk: .6 },
      armL: { ua: 124, fa: 110 }, armR: { ua: -124, fa: -110 }, legsBehind: true });
    D.add_spaccata_muro = { view: 'front', floor: false, ghost: 1,
      keys: [[P(16), 1.4, .6], [P(50), 2.8, 2], [P(54), 1, 1.4], [P(16), 2.4, .5]],
      muscles: [M.addL(), M.addR()], props: (J, b) => { b.panel('wall', -360, -560, 720, 500); b.topMat('m', -150, -70, 300, 220); } };
  }
  D.add_lateral_pancake = Object.assign({}, D.add_lateral_pancake);

  // ---------------------------------------------------------------- nuove varianti di casa
  D.glutei_piccione_blocco = { view: 'side', mat: [-300, 230], ghost: 1,
    keys: [[{ root: at(0, -78), torso: 8, legN: { th: at(118, -16), sh: 246, shK: .38, ft: 210 }, legF: { ik: at(-262, -10), ft: -96 }, armN: { ik: at(120, -14), bend: 1 }, armF: { ik: at(112, -14), bend: 1 } }, 1.4, .6],
      [{ root: at(-6, -70), torso: 76, head: 10, legN: { th: at(118, -16), sh: 246, shK: .38, ft: 210 }, legF: { ik: at(-262, -10), ft: -96 }, armN: { ik: at(230, -10), bend: 1 }, armF: { ik: at(222, -10), bend: 1 } }, 2.6, 3]],
    muscles: [M.glute(), { seg: 'thighN', t: [-.04, .35], k: [-1.03, -.2] }], props: (J, b) => b.block('bl', -30, -46, 64, 46) };
  D.spalle_sedia = { view: 'side', mat: [-320, 220], ghost: 1,
    keys: [[{ root: at(40, -34), torso: -58, headA: -74, legN: { ik: at(170, -9), ft: 90 }, armN: { ua: 10, fa: 14 }, armF: { ua: 6, fa: 10 } }, 1.4, .6],
      [{ root: at(40, -34), torso: -58, headA: -72, legN: { ik: at(170, -9), ft: 90 }, armN: { ua: -92, fa: -98 }, armF: { ua: -90, fa: -96 } }, 2.8, 3]],
    muscles: [M.lat(), M.tri()], props: (J, b, fr) => { b.chairFront('ch', -150, -128); fr.stick('st', add(J.wristN, [0, -40]), add(J.wristN, [0, 40])); } };
  D.dorsali_stipite = { view: 'front', ghost: 1,
    keys: [[{ root: at(0, -268), torso: 0, legL: { ik: at(-30, -9), ft: 200 }, legR: { ik: at(30, -9), ft: 160 }, armL: { ik: at(-142, -330) }, armR: { ik: at(-142, -500), bend: 1 } }, 1.4, .6],
      [{ root: at(52, -262), torso: -30, pa: -8, head: -6, legL: { ik: at(-30, -9), ft: 200 }, legR: { ik: at(30, -9), ft: 160 }, armL: { ik: at(-142, -330) }, armR: { ik: at(-142, -470), bend: 1 } }, 2.6, 3]],
    muscles: [M.flankR(), { seg: 'uaR', t: [0, .55], k: [-1.03, -.2] }], props: (J, b, fr) => fr.post('p', -152, -640) };
  D.petto_45 = { view: 'side', ghost: 1,
    keys: [[{ root: at(0, -268), torso: 2, legN: { ik: at(-24, -9), ft: 90 }, legF: { ik: at(54, -9), ft: 90 }, armN: { ik: at(-100, -380), bend: 1 }, armF: hang }, 1.4, .6],
      [{ root: at(30, -264), torso: 10, legN: { ik: at(-24, -9), ft: 90 }, legF: { ik: at(54, -9), ft: 90 }, armN: { ik: at(-100, -380), bend: 1 }, armF: hang }, 2.6, 3]],
    muscles: [M.pec(), M.delt()], props: (J, b) => b.post('p', -112, -640) };
  {
    const knee = at(-150, -14);
    D.petto_sedie = { view: 'side', mat: [-210, 60], ghost: 1,
      keys: [[{ root: at(-91, -141), torso: 40, head: -6, legN: { th: knee, sh: -92, ft: -97 }, armN: { ik: at(104, -132), bend: 1 }, armF: { ik: at(98, -132), bend: 1 } }, 1.4, .6],
        [{ root: at(-28, -78), torso: 66, head: -14, legN: { th: knee, sh: -92, ft: -97 }, armN: { ik: at(104, -132), bend: 1 }, armF: { ik: at(98, -132), bend: 1 } }, 2.8, 3]],
      bounds: [[104, -290]], muscles: [M.pec(), M.delt()], props: (J, b) => b.chairFront('ch', 104, -128, 110) };
  }
  D.spalle_est_sedia = { view: 'side', ghost: 1,
    keys: [[{ root: at(-6, -116), torso: 6, legN: { ik: at(150, -9), ft: 90 }, armN: { ik: at(-78, -130), bend: 1 }, armF: { ik: at(-84, -130), bend: 1 } }, 1.4, .6],
      [{ root: at(52, -62), torso: 10, legN: { ik: at(150, -9), ft: 90 }, armN: { ik: at(-78, -130), bend: 1 }, armF: { ik: at(-84, -130), bend: 1 } }, 2.8, 3]],
    muscles: [M.pec(), M.delt()], bounds: [[-205, -280]], props: (J, b) => b.chairSide('ch', -200, 1, -128, -270) };
  {
    const P = (nIk, fIk, mN, mF) => ({ root: at(0, -78), torso: 74, head: 10, legN: { ik: nIk, ft: 60 }, legF: { ik: fIk, ft: 60 },
      armN: { ik: ['mix', 'kneeN', 'ankleN', .7, 0, -8] }, armF: { ik: ['mix', 'kneeF', 'ankleF', .7, -4, -8] }, mN, mF });
    D.fem_pike_blocchi = { view: 'side', mat: [-80, 320], ghost: -1,
      keys: [[P(at(256, -10), at(150, -10), 1, 0), 1.4, .8], [P(at(150, -10), at(256, -10), 0, 1), 1.6, .8], [P(at(256, -10), at(150, -10), 1, 0), 1.6, .6]],
      muscles: [M.ham('thighN', p => p.mN), M.ham('thighF', p => p.mF)],
      props: (J, b) => { b.block('b1', -48, -46, 96, 23); b.block('b2', -48, -23, 96, 23); } };
  }
  D.spalle_flex_sedia = { view: 'side', ghost: 1,
    keys: [[{ root: at(0, -270), torso: 58, legN: { ik: at(0, -9), ft: 90 }, armN: { ik: at(262, -272), bend: 1 }, armF: { ik: at(256, -272), bend: 1 } }, 1.4, .6],
      [{ root: at(-40, -262), torso: 102, head: -12, legN: { ik: at(0, -9), ft: 90 }, armN: { ik: at(262, -272), bend: 1 }, armF: { ik: at(256, -272), bend: 1 } }, 2.6, 3]],
    muscles: [M.lat(), M.tri()], bounds: [[400, -280]], props: (J, b) => b.chairSide('ch', 268, 1, -140, -272) };
  {
    const P = (x, y, torso, head) => ({ root: at(x, y), torso, head, legN: { ik: at(0, -57), ft: 90 }, armN: { ua: 182, fa: 178 }, armF: { ua: 178, fa: 174 } });
    D.fem_pike_rialzo = { view: 'side', ghost: 2,
      keys: [[P(-6, -322, 20, 0), 1.2, .4], [P(-26, -262, 138, 16), 2, .5], [P(-44, -310, 128, 14), 1.6, .4], [P(-26, -262, 140, 16), 1.4, .4], [P(-44, -312, 132, 16), 1.6, 2.4], [P(-6, -322, 20, 0), 2, .4]],
      muscles: [M.ham(), M.calf(null, .5)], props: (J, b) => { b.block('b1', -40, -46, 100, 23); b.block('b2', -40, -23, 100, 23); } };
  }
  {
    const hands = { ik: at(-132, -9), bend: -1 };
    const rz = (rx, ry, torso, arch, headA) => ({ root: at(rx, ry), torso, arch, headA, legN: { ik: at(138, -142), ft: 90 }, armN: hands, armF: hands });
    D.ponte_sedia = { view: 'side', mat: [-260, 90], ghost: 2,
      keys: [[rz(16, -252, -132, 56, 212), 1.6, 1.2], [rz(-14, -262, -142, 62, 218), 1.1, .2], [rz(-40, -256, -152, 66, 226), 1.1, .3], [rz(-14, -262, -142, 62, 218), 1.1, .2], [rz(-40, -256, -152, 66, 226), 1.1, .3], [rz(16, -252, -132, 56, 212), 1.6, 1]],
      muscles: [M.flexT(), { seg: 'torso', t: [-.06, .62], k: [1.03, .25] }, M.delt()], bounds: [[255, -280], [110, -130]], props: (J, b) => b.chairSide('ch', 250, -1, -128, -270) };
  }
  D.dorsali_tavolo = { view: 'side', ghost: 1,
    keys: [[{ root: at(0, -270), torso: 60, legN: { ik: at(16, -9), ft: 90 }, armN: { ik: at(244, -236), bend: 1 }, armF: { ik: at(238, -236), bend: 1 } }, 1.4, .6],
      [{ root: at(-48, -246), torso: 88, head: -6, legN: { ik: at(16, -9), ft: 90 }, armN: { ik: at(244, -236), bend: 1 }, armF: { ik: at(238, -236), bend: 1 } }, 2.6, 3]],
    muscles: [M.lat(), M.tri(.6)], bounds: [[330, -240]], props: (J, b) => b.table('t', 230, 560, -234) };

  const out = window.OminoDefs = window.OminoDefs || {};
  Object.keys(D).forEach(k => { out['st_' + k] = D[k]; });
})();
