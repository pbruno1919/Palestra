/*
 * data.js — dati iniziali: libreria degli esercizi e stato vuoto.
 * Schede e storico personali non stanno qui: si caricano da un file di backup.
 */
(function (root) {
  'use strict';

  const MUSCLES = ['Petto', 'Dorsali', 'Trapezi', 'Deltoidi anteriori', 'Deltoidi laterali', 'Deltoidi posteriori',
    'Bicipiti', 'Tricipiti', 'Avambracci', 'Quadricipiti', 'Femorali', 'Glutei', 'Adduttori', 'Abduttori',
    'Polpacci', 'Lombari', 'Addominali', 'Collo'];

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

  // ---------- Libreria estesa (The Muscle Ladder + classici + corpo libero) ----------
  // [id, nome, primari, secondari, tipo, attrezzo, opzioni]
  const P = 'Petto', DO = 'Dorsali', DA = 'Deltoidi anteriori', DL = 'Deltoidi laterali', DP = 'Deltoidi posteriori',
    BI = 'Bicipiti', TR = 'Tricipiti', Q = 'Quadricipiti', F = 'Femorali', G = 'Glutei', AD = 'Adduttori', AB = 'Abduttori',
    PO = 'Polpacci', LO = 'Lombari', TP = 'Trapezi', ADD = 'Addominali', AV = 'Avambracci', CO = 'Collo';
  const MORE = [
    // Petto
    ['panca_stretta', 'Panca presa stretta', [TR, P], [DA], 'multi', 'bilanciere', { step: 5, bar: 20 }],
    ['panca_incl_bil', 'Panca inclinata bilanciere', [P], [DA, TR], 'multi', 'bilanciere', { step: 5, bar: 20 }],
    ['panca_decl', 'Panca declinata', [P], [TR], 'multi', 'bilanciere', { step: 5, bar: 20 }],
    ['panca_man', 'Panca piana manubri', [P], [DA, TR], 'multi', 'manubri'],
    ['chest_press', 'Chest press macchina', [P], [DA, TR], 'multi', 'macchina', { step: 5 }],
    ['panca_multipower', 'Panca al multipower', [P], [DA, TR], 'multi', 'multipower', { step: 5, bar: 0 }],
    ['croci_man', 'Croci manubri', [P], [DA], 'iso', 'manubri', { step: 2 }],
    ['croci_cavi_bassi', 'Croci ai cavi dal basso', [P], [DA], 'iso', 'cavo', { step: 2 }],
    ['pullover_man', 'Pullover manubrio', [P, DO], [], 'iso', 'manubri'],
    ['flessioni_classiche', 'Flessioni', [P], [TR, DA], 'multi', 'corpo', { loadType: 'reps' }],
    ['flessioni_elastico', 'Flessioni con elastico', [P], [TR, DA], 'multi', 'corpo', { loadType: 'reps' }],
    ['flessioni_diamante', 'Flessioni diamante', [TR, P], [DA], 'multi', 'corpo', { loadType: 'reps' }],
    ['flessioni_arciere', 'Flessioni arciere', [P], [TR, DA], 'multi', 'corpo', { loadType: 'reps' }],
    ['dip_anelli', 'Dip agli anelli', [P, TR], [DA], 'multi', 'corpo', { bw: true }],
    // Dorsali e schiena
    ['trazioni_supine', 'Trazioni presa supina (chin-up)', [DO, BI], [DP], 'multi', 'corpo', { bw: true }],
    ['trazioni_cl', 'Trazioni a corpo libero', [DO], [BI, DP], 'multi', 'corpo', { loadType: 'reps' }],
    ['lat_machine', 'Lat machine', [DO], [BI, DP], 'multi', 'cavo', { step: 5 }],
    ['lat_machine_stretta', 'Lat machine presa stretta', [DO], [BI], 'multi', 'cavo', { step: 5 }],
    ['pulldown_singolo', 'Pulldown a un braccio', [DO], [BI], 'multi', 'cavo', { step: 2 }],
    ['pendlay', 'Rematore Pendlay', [DO, TP], [DP, BI, LO], 'multi', 'bilanciere', { step: 5, bar: 20 }],
    ['tbar_appoggio', 'T-bar row con appoggio', [TP, DO], [DP, BI], 'multi', 'macchina', { step: 5 }],
    ['pulley', 'Pulley (rematore al cavo basso)', [DO, TP], [BI, DP], 'multi', 'cavo', { step: 5 }],
    ['rematore_macchina', 'Rematore alla macchina', [DO, TP], [BI, DP], 'multi', 'macchina', { step: 5 }],
    ['rematore_panca_incl', 'Rematore manubri su panca inclinata', [TP, DO], [DP], 'multi', 'manubri'],
    ['pullover_braccia_tese', 'Pullover al cavo a braccia tese', [DO], [], 'iso', 'cavo', { step: 3 }],
    ['lat_pull_in', 'Lat pull-in al cavo', [DO], [], 'iso', 'cavo', { step: 2 }],
    ['rematore_inverso', 'Rematore inverso (australian pull-up)', [DO, TP], [BI, DP], 'multi', 'corpo', { loadType: 'reps' }],
    ['muscle_up', 'Muscle-up', [DO, TR], [P, BI], 'multi', 'corpo', { loadType: 'reps' }],
    ['front_lever', 'Front lever (tenuta in secondi)', [DO], [ADD], 'iso', 'corpo', { loadType: 'reps', notes: 'Le ripetizioni sono i secondi di tenuta' }],
    ['back_lever', 'Back lever (tenuta in secondi)', [DO, BI], [P], 'iso', 'corpo', { loadType: 'reps', notes: 'Le ripetizioni sono i secondi di tenuta' }],
    // Spalle
    ['lento_seduto', 'Lento avanti seduto', [DA], [TR, DL], 'multi', 'bilanciere', { step: 5, bar: 20 }],
    ['shoulder_press_man', 'Shoulder press manubri', [DA], [TR, DL], 'multi', 'manubri'],
    ['shoulder_press_macchina', 'Shoulder press macchina', [DA], [TR, DL], 'multi', 'macchina', { step: 5 }],
    ['arnold_press', 'Arnold press', [DA], [DL, TR], 'multi', 'manubri'],
    ['alzate_laterali', 'Alzate laterali manubri', [DL], [], 'iso', 'manubri', { step: 2 }],
    ['tirate_bil', 'Tirate al mento bilanciere', [DL, TP], [], 'multi', 'bilanciere', { step: 5, bar: 20 }],
    ['tirate_cavo', 'Tirate al mento al cavo', [DL, TP], [], 'multi', 'cavo', { step: 3 }],
    ['alzate_frontali', 'Alzate frontali', [DA], [], 'iso', 'manubri', { step: 2 }],
    ['alzate_posteriori', 'Alzate posteriori a busto flesso', [DP], [TP], 'iso', 'manubri', { step: 2 }],
    ['reverse_pec_deck', 'Reverse pec deck', [DP], [TP], 'iso', 'macchina', { step: 5 }],
    ['face_pull', 'Face pull alla corda', [DP, TP], [], 'iso', 'cavo', { step: 3 }],
    ['band_pull_apart', 'Band pull-apart', [DP], [TP], 'iso', 'corpo', { loadType: 'reps' }],
    ['pike_push_up', 'Pike push-up', [DA], [TR], 'multi', 'corpo', { loadType: 'reps' }],
    ['verticale_flessioni', 'Flessioni in verticale', [DA, TR], [TP], 'multi', 'corpo', { loadType: 'reps' }],
    // Bicipiti
    ['curl_bil', 'Curl bilanciere', [BI], [AV], 'iso', 'bilanciere', { step: 5 }],
    ['curl_ez', 'Curl bilanciere EZ', [BI], [AV], 'iso', 'bilanciere', { step: 2.5 }],
    ['curl_man', 'Curl manubri', [BI], [AV], 'iso', 'manubri', { step: 2 }],
    ['curl_martello', 'Curl a martello', [BI, AV], [], 'iso', 'manubri', { step: 2 }],
    ['curl_panca_scott', 'Curl alla panca Scott', [BI], [], 'iso', 'bilanciere', { step: 2.5 }],
    ['curl_cavo', 'Curl al cavo', [BI], [], 'iso', 'cavo', { step: 2 }],
    ['curl_concentrato', 'Curl concentrato', [BI], [], 'iso', 'manubri', { step: 2 }],
    ['curl_spider', 'Spider curl', [BI], [], 'iso', 'manubri', { step: 2 }],
    // Tricipiti
    ['skull_crusher', 'French press (skull crusher)', [TR], [], 'iso', 'bilanciere', { step: 2.5 }],
    ['estensioni_testa_man', 'Estensioni sopra la testa manubrio', [TR], [], 'iso', 'manubri', { step: 2 }],
    ['pushdown', 'Pushdown al cavo', [TR], [], 'iso', 'cavo', { step: 3 }],
    ['pushdown_corda', 'Pushdown alla corda', [TR], [], 'iso', 'cavo', { step: 3 }],
    ['kickback_cavo', 'Kickback al cavo', [TR], [], 'iso', 'cavo', { step: 2 }],
    ['jm_press', 'JM press', [TR], [P], 'multi', 'bilanciere', { step: 2.5, bar: 20 }],
    ['dip_panca', 'Dip tra due panche', [TR], [P, DA], 'multi', 'corpo', { loadType: 'reps' }],
    // Avambracci
    ['wrist_curl', 'Wrist curl manubri', [AV], [], 'iso', 'manubri', { step: 2 }],
    ['wrist_ext', 'Estensioni del polso manubri', [AV], [], 'iso', 'manubri', { step: 2 }],
    ['curl_inverso', 'Curl inverso', [AV, BI], [], 'iso', 'bilanciere', { step: 2.5 }],
    ['farmer', 'Farmer walk', [AV, TP], [ADD], 'multi', 'manubri', { notes: 'Ripetizioni = passi o secondi' }],
    ['dead_hang', 'Dead hang (tenuta in secondi)', [AV], [DO], 'iso', 'corpo', { loadType: 'reps', notes: 'Le ripetizioni sono i secondi di tenuta' }],
    // Trapezi e collo
    ['scrollate_bil', 'Scrollate bilanciere', [TP], [AV], 'iso', 'bilanciere', { step: 5 }],
    ['scrollate_man', 'Scrollate manubri', [TP], [AV], 'iso', 'manubri'],
    ['neck_curl', 'Neck curl con disco', [CO], [], 'iso', 'corpo', { step: 2.5 }],
    ['neck_ext', 'Estensioni del collo con disco', [CO], [TP], 'iso', 'corpo', { step: 2.5 }],
    ['neck_harness', 'Estensioni del collo con imbragatura', [CO], [TP], 'iso', 'corpo', { step: 2.5 }],
    // Quadricipiti
    ['front_squat', 'Front squat', [Q], [G, ADD], 'fond', 'bilanciere', { step: 5, bar: 20 }],
    ['squat_multipower', 'Squat al multipower', [Q], [G, AD], 'multi', 'multipower', { step: 5, bar: 0 }],
    ['hack_squat', 'Hack squat', [Q], [G], 'multi', 'macchina', { step: 5 }],
    ['pressa', 'Leg press (pressa)', [Q], [G, AD], 'multi', 'macchina', { step: 10 }],
    ['pendulum', 'Pendulum squat', [Q], [G], 'multi', 'macchina', { step: 5 }],
    ['affondi_bil', 'Affondi con bilanciere', [Q, G], [AD], 'multi', 'bilanciere', { step: 5, bar: 20 }],
    ['affondi_man', 'Affondi con manubri', [Q, G], [AD], 'multi', 'manubri'],
    ['affondi_camminati', 'Affondi camminati', [Q, G], [AD], 'multi', 'manubri'],
    ['step_up', 'Step-up', [Q, G], [], 'multi', 'manubri'],
    ['leg_ext', 'Leg extension', [Q], [], 'iso', 'macchina', { step: 5 }],
    ['sissy_squat', 'Sissy squat', [Q], [], 'iso', 'corpo', { loadType: 'reps' }],
    ['pistol', 'Pistol squat', [Q, G], [AD], 'multi', 'corpo', { loadType: 'reps' }],
    ['bulgaro_cl', 'Squat bulgaro a corpo libero', [Q, G], [AD], 'multi', 'corpo', { loadType: 'reps' }],
    ['squat_cl', 'Squat a corpo libero', [Q], [G], 'multi', 'corpo', { loadType: 'reps' }],
    ['jump_squat', 'Squat jump', [Q, G], [PO], 'multi', 'corpo', { loadType: 'reps' }],
    // Femorali
    ['leg_curl_sdraiato', 'Leg curl sdraiato', [F], [PO], 'iso', 'macchina', { step: 5 }],
    ['nordic_curl', 'Nordic curl', [F], [], 'iso', 'corpo', { loadType: 'reps' }],
    ['glute_ham', 'Glute-ham raise', [F], [G], 'iso', 'corpo', { loadType: 'reps' }],
    ['good_morning', 'Good morning', [F, LO], [G], 'multi', 'bilanciere', { step: 5, bar: 20 }],
    ['stacco_gambe_tese', 'Stacco a gambe tese', [F], [G, LO], 'multi', 'bilanciere', { step: 5, bar: 20 }],
    ['rdl_man', 'Stacchi rumeni manubri', [F, G], [LO], 'multi', 'manubri'],
    ['rdl_una_gamba', 'Stacco rumeno a una gamba', [F, G], [LO], 'multi', 'manubri'],
    // Glutei
    ['stacco_sumo', 'Stacco sumo', [G, AD], [F, Q, LO], 'fond', 'bilanciere', { step: 5, bar: 20 }],
    ['hip_thrust', 'Hip thrust bilanciere', [G], [F], 'multi', 'bilanciere', { step: 5, bar: 20 }],
    ['hip_thrust_macchina', 'Hip thrust macchina', [G], [F], 'multi', 'macchina', { step: 5 }],
    ['hip_thrust_una_gamba', 'Hip thrust a una gamba', [G], [F], 'multi', 'corpo', { loadType: 'reps' }],
    ['glute_bridge', 'Ponte glutei', [G], [F], 'iso', 'corpo', { loadType: 'reps' }],
    ['back_ext_45', 'Back extension 45°', [LO, G], [F], 'iso', 'corpo'],
    ['reverse_hyper', 'Reverse hyperextension', [G, LO], [F], 'iso', 'macchina', { step: 5 }],
    ['kickback_glutei', 'Kickback glutei al cavo', [G], [], 'iso', 'cavo', { step: 2 }],
    ['abduttori_macchina', 'Abductor machine', [AB], [G], 'iso', 'macchina', { step: 5 }],
    ['copenhagen', 'Copenhagen plank', [AD], [ADD], 'iso', 'corpo', { loadType: 'reps', notes: 'Le ripetizioni sono i secondi di tenuta' }],
    // Polpacci
    ['calf_piedi', 'Calf raise in piedi', [PO], [], 'iso', 'macchina', { step: 5 }],
    ['calf_seduto', 'Calf raise seduto', [PO], [], 'iso', 'macchina', { step: 5 }],
    ['calf_pressa', 'Calf alla pressa', [PO], [], 'iso', 'macchina', { step: 10 }],
    ['calf_una_gamba', 'Calf raise a una gamba', [PO], [], 'iso', 'corpo', { loadType: 'reps' }],
    // Addominali
    ['crunch_cavo', 'Crunch al cavo', [ADD], [], 'iso', 'cavo', { step: 5 }],
    ['leg_raise', 'Leg raise alla sbarra', [ADD], [], 'iso', 'corpo', { loadType: 'reps' }],
    ['sit_up_declinato', 'Sit-up declinato con disco', [ADD], [], 'iso', 'corpo', { step: 2.5 }],
    ['plank', 'Plank (secondi)', [ADD], [], 'iso', 'corpo', { loadType: 'reps', notes: 'Le ripetizioni sono i secondi di tenuta' }],
    ['plank_llpt', 'Plank con retroversione del bacino', [ADD], [], 'iso', 'corpo', { loadType: 'reps', notes: 'Le ripetizioni sono i secondi di tenuta' }],
    ['ab_wheel', 'Ab wheel (ruota)', [ADD], [DO], 'iso', 'corpo', { loadType: 'reps' }],
    ['l_sit', 'L-sit (secondi)', [ADD], [TR], 'iso', 'corpo', { loadType: 'reps', notes: 'Le ripetizioni sono i secondi di tenuta' }],
    ['dragon_flag', 'Dragon flag', [ADD], [DO], 'iso', 'corpo', { loadType: 'reps' }],
    ['hollow', 'Hollow body hold (secondi)', [ADD], [], 'iso', 'corpo', { loadType: 'reps', notes: 'Le ripetizioni sono i secondi di tenuta' }],
    ['pallof', 'Pallof press', [ADD], [], 'iso', 'cavo', { step: 2 }]
  ];
  for (const [id, name, primary, secondary, type, equip, o] of MORE) {
    EXERCISES.push(ex(id, name, Object.assign({ primary, secondary, type, equip }, o || {})));
  }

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
      body: 'm',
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

  const Data = { MUSCLES, MACHINE_FROM, emptyState, defaultSettings, uid, exercisesMap };
  root.Data = Data;
  if (typeof module !== 'undefined' && module.exports) module.exports = Data;
})(typeof window !== 'undefined' ? window : globalThis);
