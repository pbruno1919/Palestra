/*
 * stretch.js — allungamenti da fare durante il recupero tra le serie (presi dall'app Stretching).
 * Regola: si allungano solo muscoli che NON lavorano nella seduta di oggi (né come principali né come secondari),
 * con tenute brevi (30″ per lato, statiche, niente PNF) nella prima parte del recupero.
 * Le animazioni sono in stretch-anim.js (voci "st_<id>" del motore omino.js).
 */
(function (root) {
  'use strict';
  const SEC = 30, SWITCH = 5;
  // group / g2: gruppi del muscolo allungato, con i nomi dell'app Stretching
  const LIST = [
    { id: 'petto_anello', name: 'Pettorale al montante', group: 'petto', g2: ['spalle', 'braccia'], sides: 2,
      how: 'Mano al montante del rack o all’anello, all’altezza della spalla, braccio teso dietro.',
      cues: ['Fai un passo avanti e ruota il busto dalla parte opposta.', 'Spalla bassa, lontana dall’orecchio.'] },
    { id: 'petto_45', name: 'Pettorale con braccio a 45°', group: 'petto', g2: ['spalle'], sides: 2,
      how: 'Palmo sul montante o al muro, braccio teso obliquo verso l’alto.',
      cues: ['Ruota piano il busto dalla parte opposta.', 'Senti tirare sotto la clavicola, non nella spalla.'] },
    { id: 'spalle_panca', name: 'Spalle con panca sotto la schiena', group: 'spalle', g2: ['dorsali', 'petto'], sides: 1,
      how: 'Seduto a terra, scapole sul bordo della panca, bilanciere scarico o bastone tra le mani oltre la testa.',
      cues: ['Bacino basso, gomiti che scendono verso terra.', 'Costole giù: si apre la spalla, non la schiena.'] },
    { id: 'spalle_flex_tese', name: 'Spalle a braccia tese', group: 'spalle', g2: ['dorsali'], sides: 1,
      how: 'Mani alla spalliera, al rack o su una panca alta, busto che scende tra le braccia.',
      cues: ['Gambe sotto le anche, busto parallelo a terra.', 'Lascia cadere il petto, braccia tese.'] },
    { id: 'spalle_est', name: 'Estensione spalle a braccia tese', group: 'spalle', g2: ['petto', 'braccia'], sides: 1,
      how: 'Di spalle alla spalliera o alla panca, mani dietro, scendi piegando le gambe.',
      cues: ['Braccia tese, petto aperto.', 'Spalle lontane dalle orecchie.'] },
    { id: 'dorsali_lato', name: 'Dorsale alla spalliera di lato', group: 'dorsali', g2: ['spalle'], sides: 2,
      how: 'Fianco verso la spalliera o il rack, mano in alto, bacino che si allontana di lato.',
      cues: ['Il corpo fa un arco.', 'Respira nel fianco che si allunga.'] },
    { id: 'dorsali_side', name: 'Side bend alla spalliera', group: 'dorsali', g2: ['lombari', 'addome'], sides: 2,
      how: 'In piedi di lato alla spalliera, braccio sopra la testa, piegati come un arco.',
      cues: ['Piedi vicini alla spalliera.', 'Bacino in fuori, costole che si aprono.'] },
    { id: 'addome_cobra', name: 'Cobra', group: 'addome', g2: ['anca', 'lombari'], sides: 1,
      how: 'Prono sul tappetino, mani sotto le spalle, spingi il petto in alto.',
      cues: ['Bacino a terra.', 'Spalle basse.'] },
    { id: 'anca_couch', name: 'Ileopsoas alla panca', group: 'anca', g2: ['quadricipiti'], sides: 2,
      how: 'Ginocchio a terra vicino alla panca o al muro, collo del piede appoggiato dietro, busto eretto.',
      cues: ['Gluteo contratto, bacino in retroversione.', 'Sali col busto solo se il bacino resta neutro.'] },
    { id: 'add_frog_prono', name: 'Frog prono a una gamba', group: 'adduttori', g2: [], sides: 2,
      how: 'Prono sul tappetino, una gamba di lato con il ginocchio a 90°.',
      cues: ['Lascia scendere il bacino verso terra.', 'L’altra gamba resta distesa.'] },
    { id: 'add_cosacco_basso', name: 'Cossack basso', group: 'adduttori', g2: ['glutei', 'femorali'], sides: 2,
      how: 'In basso su una gamba, l’altra tesa di lato; un manubrio o un kettlebell tenuto davanti.',
      cues: ['Tallone della gamba piegata a terra.', 'Il peso davanti ti tiene in equilibrio.'] },
    { id: 'add_standing_pancake', name: 'Standing pancake', group: 'adduttori', g2: ['femorali'], sides: 1,
      how: 'In piedi a gambe larghe e tese, busto giù a schiena lunga.',
      cues: ['Mani a terra o su un manubrio.', 'Ginocchia tese, peso sugli avampiedi.'] },
    { id: 'glutei_panca', name: 'Buttock stretch su panca', group: 'glutei', g2: [], sides: 2,
      how: 'Tibia sulla panca quasi di traverso, gamba di appoggio indietro, busto che scende sulla tibia.',
      cues: ['Bacino dritto.', 'Schiena lunga.'] },
    { id: 'glutei_9090', name: '90/90 con gamba dietro tesa', group: 'glutei', g2: ['anca'], sides: 2,
      how: 'Sul tappetino: gamba avanti piegata a 90°, l’altra distesa dietro, busto sulla gamba piegata.',
      cues: ['Bacino frontale.', 'Petto verso la tibia davanti.'] },
    { id: 'fem_pike_panca', name: 'Pike seduto sulla panca', group: 'femorali', g2: ['polpacci'], sides: 1,
      how: 'Seduto sul bordo della panca, gambe tese davanti, busto giù; un manubrio leggero in mano aiuta.',
      cues: ['Piega dalle anche, schiena lunga.', 'Ginocchia tese.'] },
    { id: 'fem_pike_piedi', name: 'Pike in piedi a una gamba', group: 'femorali', g2: [], sides: 2,
      how: 'In piedi, una gamba avanti tesa con il tallone a terra, l’altra piegata dietro.',
      cues: ['Busto avanti a schiena lunga.', 'Petto verso il ginocchio teso.'] },
    { id: 'polp_muro', name: 'Polpaccio al muro', group: 'polpacci', g2: [], sides: 2,
      how: 'Mani al muro o al rack, una gamba dietro tesa con il tallone a terra.',
      cues: ['Ginocchio teso.', 'Porta il bacino verso il muro.'] },
    { id: 'polp_busto', name: 'Polpacci su un disco', group: 'polpacci', g2: ['femorali'], sides: 1,
      how: 'Avampiedi su un disco, talloni a terra, busto che scende in avanti a gambe tese.',
      cues: ['Gambe tese.', 'Peso sui talloni.'] }
  ];
  const GNAME = { collo: 'Collo', petto: 'Petto', spalle: 'Spalle', braccia: 'Braccia', dorsali: 'Dorsali', lombari: 'Schiena bassa', addome: 'Addome',
    anca: 'Flessori dell’anca', quadricipiti: 'Quadricipiti', adduttori: 'Adduttori', glutei: 'Glutei', femorali: 'Femorali', polpacci: 'Polpacci' };
  // Muscoli di Palestra → gruppi di Stretching che non vanno allungati se quei muscoli lavorano oggi
  const MUSCLE = {
    'Petto': ['petto'], 'Tricipiti': ['braccia'], 'Bicipiti': ['braccia'], 'Avambracci': ['braccia'],
    'Deltoidi anteriori': ['spalle', 'petto'], 'Deltoidi laterali': ['spalle'], 'Deltoidi posteriori': ['spalle'],
    'Dorsali': ['dorsali'], 'Trapezi': ['collo', 'spalle'], 'Collo': ['collo'], 'Lombari': ['lombari'],
    'Glutei': ['glutei'], 'Quadricipiti': ['quadricipiti', 'anca'], 'Femorali': ['femorali'], 'Adduttori': ['adduttori'],
    'Abduttori': ['glutei'], 'Polpacci': ['polpacci'], 'Addome': ['addome'], 'Core': ['addome'], 'Obliqui': ['addome']
  };
  const dur = s => s.sides * SEC + (s.sides > 1 ? SWITCH : 0);

  /** Gruppi da non allungare oggi, dagli esercizi della seduta (muscoli principali e secondari). */
  function blocked(exercises) {
    const out = new Set();
    for (const ex of exercises) {
      if (!ex) continue;
      for (const m of [].concat(ex.primary || [], ex.secondary || [])) (MUSCLE[m] || []).forEach(g => out.add(g));
    }
    return out;
  }
  /** Allungamenti possibili oggi, che stanno nel recupero lasciando almeno 45″ (o il 40%) di riposo vero. */
  function candidates(block, restSec) {
    const room = restSec - Math.max(45, restSec * .4);
    return LIST.filter(s => !block.has(s.group) && !s.g2.some(g => block.has(g)) && dur(s) <= room);
  }
  /** Sceglie il prossimo: il gruppo meno allungato finora nella seduta, senza ripetere l'ultimo; skip = già scartati in questo recupero. */
  function pick(block, restSec, log, skip, last) {
    const c = candidates(block, restSec).filter(s => !(skip || []).includes(s.id));
    if (!c.length) return null;
    const done = {}; (log || []).forEach(l => { done[l.group] = (done[l.group] || 0) + l.sec; });
    c.sort((a, b) => ((done[a.group] || 0) - (done[b.group] || 0)) || ((a.id === last) - (b.id === last)));
    const best = done[c[0].group] || 0, top = c.filter(s => (done[s.group] || 0) === best && s.id !== last);
    return (top.length ? top : c)[Math.floor(Math.random() * (top.length || c.length))];
  }
  /** Fasi del mini timer: lato 1, cambio lato, lato 2. */
  function phases(s) {
    return s.sides > 1 ? [{ label: 'Lato 1', sec: SEC }, { label: 'Cambia lato', sec: SWITCH, sw: true }, { label: 'Lato 2', sec: SEC }] : [{ label: 'Tieni', sec: SEC }];
  }
  root.StretchCat = { LIST, GNAME, SEC, byId: id => LIST.find(s => s.id === id), dur, blocked, candidates, pick, phases };
})(typeof window !== 'undefined' ? window : globalThis);
