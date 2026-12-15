/*
 * data.js — dati iniziali: libreria degli esercizi e stato vuoto.
 * Schede e storico personali non stanno qui: si caricano da un file di backup.
 */
(function (root) {
  'use strict';

  const MUSCLES = ['Petto', 'Dorsali', 'Deltoidi anteriori', 'Deltoidi laterali', 'Deltoidi posteriori',
    'Bicipiti', 'Tricipiti', 'Quadricipiti', 'Femorali', 'Glutei', 'Adduttori', 'Abduttori',
    'Polpacci', 'Lombari', 'Trapezi', 'Addominali'];

  const MACHINE_FROM = null; // data da cui valgono i dati di macchine e cavi (si imposta per esercizio)

  // type: fond (fondamentale), multi (multiarticolare), iso (isolamento)
  // equip: bilanciere | multipower | manubri | cavo | macchina | corpo
  // loadType: 'load' (carico) | 'reps' (solo ripetizioni)
  // bw: true = il carico è zavorra sul peso corporeo
  // bar: peso fisso per il calcolatore dischi (20 bilanciere, 0 multipower = solo dischi)
  // tempo: fasi del metronomo in secondi
  function ex(id, name, o) {
    return Object.assign({
      id, name, aliases: [], primary: [], secondary: [], type: 'multi', equip: 'manubri',
      unit: 'kg', bw: false, loadType: 'load', step: 2.5, bar: null, tempo: null,
      rest: null, validFrom: null, mediaUrl: '', notes: ''
    }, o);
  }

  const EXERCISES = [
    // Upper
    ex('panca', 'Panca piana', { aliases: ['panca', 'panca piana bilanciere', 'bench'], primary: ['Petto'], secondary: ['Tricipiti', 'Deltoidi anteriori'], type: 'fond', equip: 'bilanciere', step: 5, bar: 20 }),
    ex('traz_neutre', 'Trazioni neutre zavorrate', { aliases: ['trazioni neutre', 'trazioni presa neutra'], primary: ['Dorsali'], secondary: ['Bicipiti'], type: 'fond', equip: 'corpo', bw: true, step: 2.5 }),
    ex('rematore_man', 'Rematore manubrio', { aliases: ['rematore', 'rematore singolo'], primary: ['Dorsali'], secondary: ['Deltoidi posteriori', 'Bicipiti', 'Trapezi'], type: 'multi', equip: 'manubri' }),
    ex('alzate_y', 'Alzate laterali a Y', { aliases: ['alzate a y', 'y raise'], primary: ['Deltoidi laterali'], type: 'iso', equip: 'manubri', step: 2 }),
    ex('croci_cavi', 'Croci ai cavi', { aliases: ['croci cavi', 'croci ai cavi alt 7'], primary: ['Petto'], type: 'iso', equip: 'cavo', step: 2, validFrom: MACHINE_FROM, notes: 'Altezza cavo 7' }),
    ex('bayesian', 'Bayesian curl', { aliases: ['bayesian', 'curl bayesian'], primary: ['Bicipiti'], type: 'iso', equip: 'cavo', step: 2, validFrom: MACHINE_FROM }),
    // Lower
    ex('adduttori', 'Adduttori (chiusura)', { aliases: ['adduttori', 'chiusura adduttori', 'adductor'], primary: ['Adduttori'], type: 'iso', equip: 'macchina', unit: 'lbs', step: 7, validFrom: MACHINE_FROM }),
    ex('goblet', 'Goblet squat (riscaldamento)', { aliases: ['goblet', 'goblet squat'], primary: ['Quadricipiti'], secondary: ['Glutei', 'Adduttori'], type: 'multi', equip: 'manubri', step: 2, rest: 90,
      tempo: [{ label: 'Giù', sec: 4 }, { label: 'Pausa', sec: 5 }, { label: 'Su', sec: 1 }], notes: '4 s giù + 5 s pausa in basso' }),
    ex('squat', 'Squat', { aliases: ['squat bilanciere', 'back squat'], primary: ['Quadricipiti', 'Glutei'], secondary: ['Adduttori', 'Lombari'], type: 'fond', equip: 'bilanciere', step: 5, bar: 20 }),
    ex('rdl', 'Stacchi rumeni', { aliases: ['rumeni', 'stacco rumeno', 'rdl', 'stacchi rumeni'], primary: ['Femorali', 'Glutei'], secondary: ['Lombari', 'Adduttori'], type: 'fond', equip: 'bilanciere', step: 5, bar: 20,
      tempo: [{ label: 'Giù', sec: 3 }, { label: 'Su', sec: 1 }], notes: 'Discesa in 3 s' }),
    ex('hyper', 'Hyperextension 45° glutei', { aliases: ['hyperextension', 'hyper', 'iperestensioni'], primary: ['Glutei'], secondary: ['Femorali', 'Lombari'], type: 'iso', equip: 'corpo' }),
    // Push
    ex('panca_incl_man', 'Panca inclinata manubri', { aliases: ['panca inclinata', 'inclinata manubri'], primary: ['Petto'], secondary: ['Deltoidi anteriori', 'Tricipiti'], type: 'multi', equip: 'manubri', notes: 'Panca a 7. Carico per manubrio' }),
    ex('military', 'Military press', { aliases: ['military', 'lento avanti', 'ohp'], primary: ['Deltoidi anteriori'], secondary: ['Tricipiti', 'Deltoidi laterali'], type: 'multi', equip: 'bilanciere', step: 5, bar: 20 }),
    ex('alzate_incl', 'Alzate laterali su panca inclinata', { aliases: ['alzate laterali panca inclinata', 'alzate inclinata'], primary: ['Deltoidi laterali'], type: 'iso', equip: 'manubri' }),
    ex('flessioni', 'Flessioni deficit + pausa', { aliases: ['flessioni', 'piegamenti', 'push up'], primary: ['Petto'], secondary: ['Tricipiti', 'Deltoidi anteriori'], type: 'multi', equip: 'corpo', loadType: 'reps' }),
    ex('alzate_cavo', 'Alzate laterali cavo', { aliases: ['alzate cavo', 'alzate laterali al cavo'], primary: ['Deltoidi laterali'], type: 'iso', equip: 'cavo', step: 1, validFrom: MACHINE_FROM }),
    ex('tric_alto', 'Tricipiti cavo dall\'alto', { aliases: ['tricipiti alto', 'tricipiti dall alto', 'estensione sopra la testa'], primary: ['Tricipiti'], type: 'iso', equip: 'cavo', step: 3, validFrom: MACHINE_FROM }),
    ex('tric_basso', 'Tricipiti cavo dal basso (singolo)', { aliases: ['tricipiti basso', 'tricipiti dal basso'], primary: ['Tricipiti'], type: 'iso', equip: 'cavo', step: 2, validFrom: MACHINE_FROM }),
    ex('croci_macchina', 'Croci macchina', { aliases: ['croci macchina', 'pec deck', 'chest fly'], primary: ['Petto'], type: 'iso', equip: 'macchina', step: 5, validFrom: MACHINE_FROM }),
    // Pull
    ex('traz_larghe', 'Trazioni larghe zavorrate', { aliases: ['trazioni larghe', 'trazioni', 'trazioni presa larga'], primary: ['Dorsali'], secondary: ['Bicipiti', 'Deltoidi posteriori'], type: 'multi', equip: 'corpo', bw: true }),
    ex('pullover', 'Pullover cavo alto', { aliases: ['pullover', 'pullover cavo'], primary: ['Dorsali'], type: 'iso', equip: 'cavo', step: 3, validFrom: MACHINE_FROM }),
    ex('cross_body', 'Cross body pull down', { aliases: ['cross body', 'cross body pulldown'], primary: ['Dorsali'], type: 'multi', equip: 'cavo', step: 3, validFrom: MACHINE_FROM, notes: 'Cavo a 9' }),
    ex('delt_post', 'Deltoidi posteriori cavo', { aliases: ['deltoidi posteriori', 'delt post', 'rear delt'], primary: ['Deltoidi posteriori'], type: 'iso', equip: 'cavo', step: 3, validFrom: MACHINE_FROM, notes: 'Cavo a 10' }),
    ex('curl_incl', 'Curl panca inclinata', { aliases: ['curl inclinata', 'curl su panca inclinata'], primary: ['Bicipiti'], type: 'iso', equip: 'manubri' }),
    // Legs
    ex('leg_curl', 'Leg curl seduto', { aliases: ['leg curl', 'leg curl seduto'], primary: ['Femorali'], type: 'iso', equip: 'macchina', step: 6, validFrom: MACHINE_FROM }),
    ex('multipower', 'Squat multipower parziali bassi', { aliases: ['multipower', 'squat multipower', 'squat multipower in stretch'], primary: ['Quadricipiti'], secondary: ['Glutei', 'Adduttori'], type: 'multi', equip: 'multipower', step: 5, bar: 0, notes: 'Carico = solo dischi' }),
    ex('bulgaro', 'Bulgaro manubri, senza rialzo', { aliases: ['bulgaro', 'bulgari', 'squat bulgaro'], primary: ['Quadricipiti', 'Glutei'], secondary: ['Adduttori'], type: 'multi', equip: 'manubri', notes: 'Carico per manubrio, ripetizioni per gamba' }),
    ex('rev_nordic', 'Reverse Nordic', { aliases: ['reverse nordic', 'nordic inverso'], primary: ['Quadricipiti'], type: 'iso', equip: 'corpo', loadType: 'reps', bw: false }),
    ex('aperture', 'Aperture cosce', { aliases: ['alzata cosce', 'aperture cosce', 'abduttori'], primary: ['Abduttori'], secondary: ['Glutei'], type: 'iso', equip: 'macchina', step: 6, validFrom: MACHINE_FROM }),
    // Altri
    ex('rematore_bil', 'Rematore bilanciere', { aliases: ['rematore bilanciere'], primary: ['Dorsali'], secondary: ['Deltoidi posteriori', 'Trapezi', 'Lombari'], type: 'multi', equip: 'bilanciere', step: 5, bar: 20 }),
    ex('dip', 'Dip zavorrati', { aliases: ['dip', 'parallele'], primary: ['Petto', 'Tricipiti'], secondary: ['Deltoidi anteriori'], type: 'multi', equip: 'corpo', bw: true }),
    ex('stacco', 'Stacco da terra', { aliases: ['stacco', 'stacco da terra', 'deadlift'], primary: ['Glutei', 'Femorali'], secondary: ['Lombari', 'Quadricipiti', 'Trapezi'], type: 'fond', equip: 'bilanciere', step: 5, bar: 20 }),
  ];

  function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }

  function defaultSettings() {
    return {
      name: '',
      bodyweight: null,
      barWeight: 20,
      plates: [25, 20, 15, 10, 5, 2.5],
      rest: { fond: 240, multi: 150, iso: 105 },
      vibrate: true,
      wakeLock: true,
      sound: true,
      notify: false,
      theme: 'auto',
      stallThreshold: 3,
      setsRange: [10, 20]
    };
  }

  function exercisesMap() {
    const m = {};
    for (const x of EXERCISES) m[x.id] = JSON.parse(JSON.stringify(x));
    return m;
  }

  /** Stato vuoto, per un'altra persona: libreria esercizi sì, scheda e storico no. */
  function emptyState(name) {
    const st = {
      schema: 1,
      settings: defaultSettings(),
      exercises: exercisesMap(),
      programs: [{ id: uid(), name: 'La mia scheda', weeks: 4, deloadWeek: null, days: [
        { id: uid(), name: 'Giorno A', kind: '', items: [] }
      ] }],
      block: null,
      sessions: [],
      bodyweight: [],
      active: null
    };
    st.settings.name = name || '';
    st.block = { programId: st.programs[0].id, startDate: null, currentWeek: 1 };
    return st;
  }

  const Data = { MUSCLES, MACHINE_FROM, emptyState, defaultSettings, uid };
  root.Data = Data;
  if (typeof module !== 'undefined' && module.exports) module.exports = Data;
})(typeof window !== 'undefined' ? window : globalThis);
