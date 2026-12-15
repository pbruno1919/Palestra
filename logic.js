/*
 * logic.js — calcoli dell'app, senza interfaccia.
 * Tenuto separato apposta: è la parte da riscrivere in Python per l'APK.
 * Funziona sia nel browser (window.Logic) sia in Node (module.exports).
 */
(function (root) {
  'use strict';

  // ---------- Tabella RPE (stile RTS / Tuchscherer) ----------
  // n = ripetizioni + (10 - RPE): "ripetizioni equivalenti a cedimento".
  // Valori in % dell'1RM a passi di mezza ripetizione, da n = 1 a n = 16.
  // Fino a n = 12 è la tabella RTS; oltre è un'estrapolazione (meno affidabile).
  const RPE_TABLE = [
    100.0, 97.8, 95.5, 93.9, 92.2, 90.7, 89.2, 87.8, 86.3, 85.0, // n 1 → 5.5
    83.7, 82.4, 81.1, 79.9, 78.6, 77.4, 76.2, 75.1, 73.9, 72.3,  // n 6 → 10.5
    70.7, 69.4, 68.0, 66.7, 65.3, 64.0, 62.6, 61.3, 59.9, 58.6,  // n 11 → 15.5
    57.4                                                          // n 16
  ];
  const N_MAX = 16;
  const N_RELIABLE = 12;

  /** % dell'1RM (0-1) per un certo numero di ripetizioni a un certo RPE. */
  function pct1RM(reps, rpe) {
    if (rpe == null || rpe === '') rpe = 10;
    const n = reps + (10 - rpe);
    if (n < 1) return 1;
    if (n > N_MAX) {
      // oltre la tabella: Epley
      return 1 / (1 + n / 30);
    }
    const idx = (n - 1) * 2;
    const lo = Math.floor(idx);
    const hi = Math.min(lo + 1, RPE_TABLE.length - 1);
    const t = idx - lo;
    return (RPE_TABLE[lo] * (1 - t) + RPE_TABLE[hi] * t) / 100;
  }

  /** true se la combinazione ripetizioni/RPE sta nella parte affidabile della tabella. */
  function isReliable(reps, rpe) {
    return reps + (10 - (rpe == null ? 10 : rpe)) <= N_RELIABLE;
  }

  function epley(load, reps) { return reps <= 1 ? load : load * (1 + reps / 30); }
  function brzycki(load, reps) { return reps >= 37 ? NaN : load * 36 / (37 - reps); }

  /** 1RM stimato da carico, ripetizioni ed RPE (default 10 = cedimento). */
  function e1rm(load, reps, rpe) {
    if (!(load > 0) || !(reps > 0)) return 0;
    return load / pct1RM(reps, rpe);
  }

  function roundTo(x, step) {
    if (!step || step <= 0) return Math.round(x * 10) / 10;
    return Math.round(Math.round(x / step) * step * 100) / 100;
  }

  /**
   * Griglia ripetizioni × RPE con il carico da usare.
   * Ritorna { e1rm, rows: [{reps, cells:[{rpe, load, pct, reliable}]}] }
   */
  function rpeGrid(oneRM, opts) {
    opts = opts || {};
    const step = opts.step || 2.5;
    const repsList = opts.reps || [1,2,3,4,5,6,7,8,9,10,11,12];
    const rpes = opts.rpes || [10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6];
    const offset = opts.offset || 0; // es. zavorra: carico = %·1RM − peso corporeo
    return {
      e1rm: oneRM,
      rpes: rpes,
      rows: repsList.map(r => ({
        reps: r,
        cells: rpes.map(rpe => {
          const p = pct1RM(r, rpe);
          return { rpe, pct: p, load: roundTo(oneRM * p - offset, step), reliable: isReliable(r, rpe) };
        })
      }))
    };
  }

  // ---------- Peso effettivo ----------
  const LBS_TO_KG = 0.45359237;

  /** Carico "totale" usato per l'1RM: peso corporeo + zavorra sugli esercizi a corpo libero. */
  function effectiveLoad(ex, load, bodyweight) {
    load = Number(load) || 0;
    if (ex && ex.bw) return (Number(bodyweight) || 0) + load;
    return load;
  }

  // ---------- Riscaldamento ----------
  /**
   * Serie di avvicinamento verso il carico di lavoro.
   * opts: { bar (peso del bilanciere, 0 se non c'è), step, workReps }
   */
  function warmup(workLoad, opts) {
    opts = opts || {};
    const bar = opts.bar || 0;
    const step = opts.step || 2.5;
    const workReps = opts.workReps || 5;
    if (!(workLoad > 0)) return [];
    const scheme = [[0.4, 5], [0.6, 3], [0.8, 2]];
    if (workReps <= 5) scheme.push([0.9, 1]);
    const out = [];
    if (bar > 0 && workLoad > bar * 1.5) out.push({ load: bar, reps: 10, pct: bar / workLoad });
    let last = bar > 0 ? bar : 0;
    for (const [p, r] of scheme) {
      const l = roundTo(workLoad * p, step);
      if (l <= last || l >= workLoad) continue;
      out.push({ load: l, reps: r, pct: p });
      last = l;
    }
    return out;
  }

  // ---------- Calcolatore dischi ----------
  /**
   * Dischi per lato. available = dischi disponibili (kg), bar = peso del bilanciere.
   * Ritorna { perSide: [..], loaded: carico ottenuto, rest: differenza non caricabile }
   */
  function plates(total, bar, available) {
    available = (available || [25, 20, 15, 10, 5, 2.5]).slice().sort((a, b) => b - a);
    let side = (total - (bar || 0)) / 2;
    const perSide = [];
    if (side < 0) return { perSide, loaded: bar || 0, rest: total - (bar || 0) };
    for (const p of available) {
      while (side >= p - 1e-9) { perSide.push(p); side -= p; }
    }
    const loaded = (bar || 0) + 2 * perSide.reduce((a, b) => a + b, 0);
    return { perSide, loaded: Math.round(loaded * 100) / 100, rest: Math.round((total - loaded) * 100) / 100 };
  }

  // ---------- Metriche di una seduta ----------
  /**
   * Metriche di un esercizio in una seduta.
   * entry = { sets: [{load, reps, rpe}] }
   */
  function entryMetrics(ex, entry, bodyweight) {
    const sets = (entry.sets || []).filter(s => Number(s.reps) > 0 && !s.warmup);
    if (!sets.length) return null;
    let top = null, best = null, volume = 0, totalReps = 0;
    for (const s of sets) {
      const load = Number(s.load) || 0;
      const reps = Number(s.reps);
      const eff = effectiveLoad(ex, load, bodyweight);
      const est = eff > 0 ? e1rm(eff, reps, s.rpe ? Number(s.rpe) : 10) : 0;
      volume += eff * reps;
      totalReps += reps;
      if (!top || load > top.load || (load === top.load && reps > top.reps)) top = { load, reps };
      if (!best || est > best.e1rm) best = { load, reps, e1rm: est };
    }
    return {
      topLoad: top.load,
      repsAtTop: top.reps,
      bestSet: best,
      e1rm: best.e1rm,
      volume,
      totalReps,
      maxReps: Math.max.apply(null, sets.map(s => Number(s.reps))),
      sets: sets.length
    };
  }

  /** Storico di un esercizio: [{date, sessionId, metrics, sets}] in ordine di data. */
  function exerciseHistory(state, exId) {
    const ex = state.exercises[exId];
    const out = [];
    for (const s of state.sessions) {
      if (ex && ex.validFrom && s.date < ex.validFrom) continue;
      const bw = bodyweightAt(state, s.date);
      for (const e of s.entries) {
        if (e.exId !== exId) continue;
        const m = entryMetrics(ex, e, bw);
        if (m) out.push({ date: s.date, sessionId: s.id, metrics: m, sets: e.sets, imported: !!s.imported });
      }
    }
    out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    return out;
  }

  /** Peso corporeo più vicino (precedente) a una data; se manca, quello delle impostazioni. */
  function bodyweightAt(state, date) {
    const list = (state.bodyweight || []).filter(b => b.date <= date).sort((a, b) => a.date < b.date ? -1 : 1);
    if (list.length) return list[list.length - 1].kg;
    return Number(state.settings && state.settings.bodyweight) || 0;
  }

  /** Record personali: miglior 1RM stimato, carico massimo, ripetizioni massime, volume. */
  function personalRecords(history) {
    const pr = { e1rm: null, topLoad: null, maxReps: null, volume: null };
    for (const h of history) {
      const m = h.metrics;
      if (!pr.e1rm || m.e1rm > pr.e1rm.value) pr.e1rm = { value: m.e1rm, date: h.date, set: m.bestSet };
      if (!pr.topLoad || m.topLoad > pr.topLoad.value) pr.topLoad = { value: m.topLoad, date: h.date, reps: m.repsAtTop };
      if (!pr.maxReps || m.maxReps > pr.maxReps.value) pr.maxReps = { value: m.maxReps, date: h.date };
      if (!pr.volume || m.volume > pr.volume.value) pr.volume = { value: m.volume, date: h.date };
    }
    return pr;
  }

  /**
   * Stallo: numero di sedute dall'ultimo miglioramento.
   * Si usa l'1RM stimato se c'è carico, altrimenti le ripetizioni totali.
   */
  function stallInfo(history, threshold) {
    threshold = threshold || 3;
    if (history.length < threshold + 1) return { stalled: false, since: 0 };
    const val = h => h.metrics.e1rm > 0 ? h.metrics.e1rm : h.metrics.totalReps;
    let best = -Infinity, since = 0;
    for (const h of history) {
      const v = val(h);
      if (v > best * 1.005) { best = v; since = 0; } else since++;
    }
    return { stalled: since >= threshold, since };
  }

  // ---------- Progressione ----------
  /**
   * Suggerimento per la volta dopo.
   * target = { sets, reps, load, rpe: "6-8" }, done = [{load, reps, rpe}], step = incremento.
   * Regola del blocco: se la prima serie è più facile del previsto, sali; se è più dura, scendi.
   */
  function suggestNext(target, done, step) {
    step = step || 2.5;
    const work = (done || []).filter(s => Number(s.reps) > 0 && !s.warmup);
    if (!work.length) return null;
    const load = Number(work[0].load) || 0;
    const tReps = Number(target && target.reps) || 0;
    const tSets = Number(target && target.sets) || work.length;
    const rpeMax = parseRpeMax(target && target.rpe);
    const first = work[0];
    const firstRpe = first.rpe ? Number(first.rpe) : null;
    const allHit = tReps > 0 && work.length >= tSets && work.every(s => Number(s.reps) >= tReps);
    const firstMiss = tReps > 0 && Number(first.reps) < tReps;

    if (firstMiss || (firstRpe != null && rpeMax != null && firstRpe > rpeMax + 0.5)) {
      return { action: 'down', load: Math.max(0, roundTo(load - step, step)), text: 'Più dura del previsto: togli ' + fmt(step) + ' kg' };
    }
    if (allHit && (firstRpe == null || rpeMax == null || firstRpe <= rpeMax - 1)) {
      return { action: 'up', load: roundTo(load + step, step), text: 'Obiettivo centrato: prossima volta +' + fmt(step) + ' kg' };
    }
    if (allHit) {
      return { action: 'keep', load, text: 'Obiettivo centrato, ma già al limite di RPE: tieni il carico' };
    }
    return { action: 'keep', load, text: 'Tieni il carico finché non chiudi tutte le serie' };
  }

  function parseRpeMax(s) {
    if (s == null || s === '') return null;
    const nums = String(s).replace(',', '.').match(/\d+(\.\d+)?/g);
    return nums ? Math.max.apply(null, nums.map(Number)) : null;
  }

  // ---------- Serie per muscolo ----------
  /**
   * Serie allenanti per muscolo in un intervallo di date [from, to].
   * Muscoli primari contano 1, secondari 0,5.
   */
  function setsPerMuscle(state, from, to) {
    const out = {};
    for (const s of state.sessions) {
      if (s.date < from || s.date > to || s.imported) continue;
      for (const e of s.entries) {
        const ex = state.exercises[e.exId];
        if (!ex) continue;
        const n = (e.sets || []).filter(x => Number(x.reps) > 0 && !x.warmup).length;
        for (const m of ex.primary || []) out[m] = (out[m] || 0) + n;
        for (const m of ex.secondary || []) out[m] = (out[m] || 0) + n * 0.5;
      }
    }
    return out;
  }

  // ---------- Import da WhatsApp ----------
  function normalize(s) {
    return String(s || '').toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  const STOP = new Set(['con', 'di', 'a', 'al', 'alla', 'su', 'in', 'e', 'il', 'la', 'le', 'i', 'per', 'senza']);

  /** Trova l'esercizio più simile a un nome scritto a mano. */
  function matchExercise(name, exercises) {
    const n = normalize(name);
    const toks = n.split(' ').filter(t => t && !STOP.has(t));
    let best = null;
    for (const id in exercises) {
      const ex = exercises[id];
      const names = [ex.name].concat(ex.aliases || []);
      for (const nm of names) {
        const nn = normalize(nm);
        if (nn === n) return { id, score: 1 };
        const et = nn.split(' ').filter(t => t && !STOP.has(t));
        let hit = 0;
        for (const t of toks) if (et.some(x => x === t || (t.length >= 4 && (x.startsWith(t) || t.startsWith(x))))) hit++;
        const score = toks.length ? hit / Math.max(toks.length, et.length * 0.75) : 0;
        if (!best || score > best.score) best = { id, score };
      }
    }
    return best && best.score >= 0.34 ? best : null;
  }

  const NUM = '(\\+?\\d+(?:[.,]\\d+)?)';

  function num(s) { return Number(String(s).replace(',', '.').replace('+', '')); }

  /** "5-5-4" → [5,5,4]; "4x3" / "4×3" (rip × serie) → [4,4,4] */
  function parseRepsList(s) {
    s = s.trim();
    let m = s.match(/^(\d+)\s*[x×]\s*(\d+)$/i);
    if (m) return Array(Number(m[2])).fill(Number(m[1]));
    return (s.match(/\d+/g) || []).map(Number);
  }

  /**
   * Legge un messaggio nel formato "Esercizio carico: rip-rip-rip (+ carico: rip)".
   * Ritorna { date, items: [{raw, name, match, sets:[{load, reps}], unit}] }
   */
  function parseWhatsApp(text, exercises) {
    const items = [];
    let date = null;
    const lines = String(text || '').split(/\r?\n/);
    for (let raw of lines) {
      let line = raw.trim();
      if (!line) continue;
      // prefisso dell'esportazione WhatsApp: "14/12/26, 18:30 - Nome: ..." o "[14/12/26, 18:30:01] Nome: ..."
      const pre = line.match(/^\[?(\d{1,2})\/(\d{1,2})\/(\d{2,4}),?\s+\d{1,2}:\d{2}(?::\d{2})?\]?\s*-?\s*[^:]{1,40}:\s*/);
      if (pre) {
        date = isoDate(pre[1], pre[2], pre[3]);
        line = line.slice(pre[0].length);
      }
      // riga con sola data
      const dOnly = line.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
      if (dOnly) { date = isoDate(dOnly[1], dOnly[2], dOnly[3]); continue; }

      const unit = /\blbs?\b/i.test(line) ? 'lbs' : null;
      const clean = line.replace(/\b(kg|lbs?)\b/gi, '').replace(/\s+/g, ' ').trim();
      let name = null, sets = [];

      // Formato principale: "Nome carico: 5-5-5 + 90: 4-5"
      const colon = clean.indexOf(':');
      if (colon > 0) {
        const left = clean.slice(0, colon).trim();
        const right = clean.slice(colon + 1).trim();
        const lm = left.match(new RegExp('^(.*?)\\s*(?:(\\d+)\\s*[x×]\\s*)?' + NUM + '?$'));
        name = (lm && lm[1]) ? lm[1].trim() : left;
        let curLoad = lm && lm[3] != null ? num(lm[3]) : 0;
        const groups = right.split(/\s*\+\s*(?=\d)/);
        groups.forEach((g, i) => {
          g = g.replace(/[()]/g, '').trim();
          if (i > 0) {
            const gm = g.match(new RegExp('^' + NUM + '\\s*(?::|[x×])\\s*(.*)$'));
            if (gm) { curLoad = num(gm[1]); g = gm[2]; }
          }
          for (const r of parseRepsList(g)) sets.push({ load: curLoad, reps: r });
        });
      } else {
        // "Nome 85 × 5 × 3" (carico × ripetizioni × serie)
        const m = clean.match(new RegExp('^(.*?)\\s+' + NUM + '\\s*[x×]\\s*(\\d+)(?:\\s*[x×]\\s*(\\d+))?$'));
        if (m) {
          name = m[1].trim();
          const n = m[4] ? Number(m[4]) : 1;
          for (let i = 0; i < n; i++) sets.push({ load: num(m[2]), reps: Number(m[3]) });
        }
      }
      if (!name || !sets.length) continue;
      items.push({ raw: raw.trim(), name, match: matchExercise(name, exercises), sets, unit });
    }
    return { date, items };
  }

  function isoDate(d, m, y) {
    const now = new Date();
    let yy = y ? Number(y) : now.getFullYear();
    if (yy < 100) yy += 2000;
    return yy + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }

  // ---------- Utilità ----------
  function fmt(x, dec) {
    if (x == null || x === '' || isNaN(x)) return '–';
    dec = dec == null ? 1 : dec;
    const r = Math.round(x * Math.pow(10, dec)) / Math.pow(10, dec);
    return String(r).replace('.', ',');
  }

  function todayISO(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function addDays(iso, n) {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return todayISO(d);
  }

  /** Lunedì della settimana di una data. */
  function weekStart(iso) {
    const d = new Date(iso + 'T12:00:00');
    const wd = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - wd);
    return todayISO(d);
  }

  const Logic = {
    RPE_TABLE, N_RELIABLE, LBS_TO_KG,
    pct1RM, isReliable, epley, brzycki, e1rm, roundTo, rpeGrid,
    effectiveLoad, warmup, plates,
    entryMetrics, exerciseHistory, bodyweightAt, personalRecords, stallInfo,
    suggestNext, parseRpeMax, setsPerMuscle,
    normalize, matchExercise, parseWhatsApp, parseRepsList,
    fmt, todayISO, addDays, weekStart
  };

  root.Logic = Logic;
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
})(typeof window !== 'undefined' ? window : globalThis);
