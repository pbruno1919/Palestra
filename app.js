/*
 * app.js — interfaccia della web app Palestra.
 * I calcoli stanno in logic.js, i dati iniziali in data.js.
 */
(function () {
  'use strict';
  const L = window.Logic, D = window.Data;
  const VERSION = '1.0.1';
  const fmt = L.fmt;

  let S = null;                 // stato dell'app (salvato in IndexedDB)
  const ui = {
    tab: 'train',
    progEx: null, progMetric: 'e1rm', progImported: true, muscleOffset: 0,
    schedaWeek: null, schedaEdit: false,
    calc: { load: '', reps: '', rpe: 10, step: 2.5, exId: '', half: false, sel: null },
    pct1rm: '', plate: { load: '', bar: 20 }, warm: { load: '', reps: 5, bar: 20, step: 5 },
    sessionMenu: null, warmOpen: {}
  };
  let rest = null;              // { end, total, label, fired, firedAt }
  let tickHandle = null;
  let wakeLock = null;
  let audioCtx = null;
  let charts = [];
  let metro = null;
  let swReg = null;
  const mediaUrls = {};         // exId -> objectURL

  // ======================================================================
  // Archivio (IndexedDB, con ripiego su localStorage)
  // ======================================================================
  const DB = {
    db: null, fallback: false,
    open() {
      return new Promise((res) => {
        try {
          const r = indexedDB.open('palestra', 1);
          r.onupgradeneeded = () => { const db = r.result; db.createObjectStore('kv'); db.createObjectStore('media'); };
          r.onsuccess = () => { this.db = r.result; res(); };
          r.onerror = () => { this.fallback = true; res(); };
        } catch (e) { this.fallback = true; res(); }
      });
    },
    tx(store, mode, fn) {
      return new Promise((res, rej) => {
        const t = this.db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        t.oncomplete = () => res(req && req.result);
        t.onerror = () => rej(t.error);
      });
    },
    async get(store, key) {
      if (this.fallback) { try { return JSON.parse(localStorage.getItem(store + ':' + key)); } catch (e) { return null; } }
      return this.tx(store, 'readonly', s => s.get(key));
    },
    async put(store, key, val) {
      if (this.fallback) { try { localStorage.setItem(store + ':' + key, JSON.stringify(val)); } catch (e) {} return; }
      return this.tx(store, 'readwrite', s => s.put(val, key));
    },
    async del(store, key) {
      if (this.fallback) { try { localStorage.removeItem(store + ':' + key); } catch (e) {} return; }
      return this.tx(store, 'readwrite', s => s.delete(key));
    },
    async keys(store) {
      if (this.fallback) return [];
      return this.tx(store, 'readonly', s => s.getAllKeys());
    }
  };

  let saveTimer = null;
  function save(now) {
    clearTimeout(saveTimer);
    const doIt = () => DB.put('kv', 'state', S).catch(e => toast('Errore di salvataggio: ' + e));
    if (now) return doIt();
    saveTimer = setTimeout(doIt, 250);
  }

  // ======================================================================
  // Utilità
  // ======================================================================
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function num(v) { if (v === '' || v == null) return null; const n = Number(String(v).replace(',', '.')); return isNaN(n) ? null : n; }
  function dateIT(iso, withYear) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return d + '/' + m + (withYear === false ? '' : '/' + y.slice(2));
  }
  function mmss(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  function hms(sec) { sec = Math.max(0, Math.floor(sec)); const h = Math.floor(sec / 3600); return (h ? h + ':' + String(Math.floor(sec % 3600 / 60)).padStart(2, '0') : Math.floor(sec / 60)) + ':' + String(sec % 60).padStart(2, '0'); }
  function unitOf(ex) { return ex && ex.unit === 'lbs' ? 'lbs' : 'kg'; }
  function loadLabel(ex, load) {
    if (!ex || ex.loadType === 'reps') return load ? '+' + fmt(load) + ' kg' : '';
    if (load == null || load === '') return '?';
    return (ex.bw ? '+' : '') + fmt(load) + ' ' + unitOf(ex);
  }
  /** "85 × 5-5-5 + 90 × 4" */
  function setsString(ex, sets) {
    const work = (sets || []).filter(s => Number(s.reps) > 0);
    if (!work.length) return '–';
    if (ex && ex.loadType === 'reps' && work.every(s => !Number(s.load))) return work.map(s => s.reps).join('-') + ' rip';
    const groups = [];
    for (const s of work) {
      const l = Number(s.load) || 0;
      const g = groups[groups.length - 1];
      if (g && g.load === l) g.reps.push(s.reps); else groups.push({ load: l, reps: [s.reps] });
    }
    return groups.map(g => (ex && ex.bw ? (g.load ? '+' + fmt(g.load) : 'c.l.') : fmt(g.load)) + ' × ' + g.reps.join('-')).join(' + ');
  }
  function targetString(ex, t, it) {
    if (!t) return '';
    let s = '<b>' + t.sets + '×' + (t.reps || '?') + '</b>';
    if (ex.loadType !== 'reps' || t.load) s += t.load != null ? ' @ <b>' + loadLabel(ex, t.load) + '</b>' : '';
    if (it && it.rpe) s += ' · RPE ' + esc(it.rpe);
    s += ' · rec ' + mmss(restFor(ex));
    return s;
  }
  function toast(msg, ms) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms || 2200);
  }
  function exName(id) { return S.exercises[id] ? S.exercises[id].name : id; }
  function exList() { return Object.values(S.exercises).sort((a, b) => a.name.localeCompare(b.name, 'it')); }
  function exOptions(sel, withEmpty) {
    return (withEmpty ? '<option value="">—</option>' : '') + exList().map(e => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${esc(e.name)}</option>`).join('');
  }
  function restFor(ex) { return (ex && ex.rest) || (S.settings.rest && S.settings.rest[ex && ex.type]) || 120; }
  function program() { return S.programs.find(p => S.block && p.id === S.block.programId) || S.programs[0]; }
  function bw() { return Number(S.settings.bodyweight) || L.bodyweightAt(S, L.todayISO()) || 0; }
  function dayDone(dayId, week) { return S.sessions.some(s => !s.imported && s.dayId === dayId && s.week === week); }
  function nextDayId() {
    const p = program(); if (!p) return null;
    const d = p.days.find(d => !dayDone(d.id, S.block.currentWeek));
    return d ? d.id : null;
  }
  function weekLabel(p, w) { return 'S' + w + (p.deloadWeek === w ? ' (scarico)' : ''); }
  function lastEntry(exId, excludeId) {
    for (let i = S.sessions.length - 1; i >= 0; i--) {
      const s = S.sessions[i];
      if (s.id === excludeId) continue;
      const ex = S.exercises[exId];
      if (ex && ex.validFrom && s.date < ex.validFrom) continue;
      const e = s.entries.find(e => e.exId === exId && e.sets && e.sets.length);
      if (e) return { date: s.date, entry: e, session: s };
    }
    return null;
  }
  function itemFor(dayId, exId) {
    const p = program(); const d = p && p.days.find(d => d.id === dayId);
    return d ? d.items.find(i => i.exId === exId) : null;
  }
  function destroyCharts() { charts.forEach(c => { try { c.destroy(); } catch (e) {} }); charts = []; }

  // ======================================================================
  // Avvio
  // ======================================================================
  async function init() {
    await DB.open();
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
    S = await DB.get('kv', 'state');
    if (S) migrate();
    renderNav();
    if (!S) return showWelcome();
    render();
    if (S.active) { acquireWakeLock(); ensureTick(); }
    registerSW();
  }

  function migrate() {
    S.settings = Object.assign(D.defaultSettings(), S.settings || {});
    S.bodyweight = S.bodyweight || [];
    S.sessions = S.sessions || [];
    if (!S.block) S.block = { programId: S.programs[0] && S.programs[0].id, startDate: null, currentWeek: 1 };
  }

  function registerSW() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    navigator.serviceWorker.register('sw.js').then(reg => {
      swReg = reg;
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw && nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('Nuova versione pronta: riapri l\'app per aggiornarla', 4000);
        });
      });
    }).catch(() => {});
  }

  function showWelcome() {
    $('#nav').style.display = 'none';
    $('#main').innerHTML = `
      <div class="welcome">
        <div class="logo">🏋️</div>
        <h1>Palestra</h1>
        <p class="muted">Schede, timer dei recuperi e progressi. I dati restano solo su questo telefono.</p>
        <div class="stack" style="margin-top:20px">
          <button class="btn primary block" data-act="importBackup">Ho un backup: ripristina i miei dati</button>
          <button class="btn block" data-act="welcomeEmpty">Nuovo utente: parto da zero</button>
        </div>
      </div>`;
  }

  function startApp(state) {
    S = state; migrate(); save(true);
    $('#nav').style.display = '';
    ui.tab = 'train';
    renderNav(); render(); registerSW();
  }

  // ======================================================================
  // Navigazione
  // ======================================================================
  const ICONS = {
    train: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/></svg>',
    scheda: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
    prog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18M5 16l4-5 4 3 6-8"/></svg>',
    tools: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M16 11h0M8 15h2M12 15h2M8 18h2M12 18h2M16 15v3"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.1-2.7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 2.7-1.1V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1.3z"/></svg>'
  };
  const TABS = [['train', 'Allenamento'], ['scheda', 'Scheda'], ['prog', 'Progressi'], ['tools', 'Strumenti'], ['more', 'Altro']];
  function renderNav() {
    $('#nav').innerHTML = TABS.map(([id, label]) =>
      `<button class="${ui.tab === id ? 'on' : ''}" data-act="tab" data-tab="${id}">${ICONS[id]}<span>${label}</span></button>`).join('');
  }

  function render() {
    destroyCharts();
    const main = $('#main');
    const views = { train: viewTrain, scheda: viewScheda, prog: viewProg, tools: viewTools, more: viewMore };
    main.innerHTML = views[ui.tab]();
    if (ui.tab === 'prog') mountProgCharts();
    renderTimerBar();
  }

  // ======================================================================
  // ALLENAMENTO
  // ======================================================================
  function viewTrain() {
    if (S.active) return viewSession();
    const p = program();
    if (!p) return '<div class="empty">Nessuna scheda. Creane una nella sezione Scheda.</div>';
    const wk = S.block.currentWeek || 1;
    const next = nextDayId();
    const days = p.days.map(d => {
      const done = dayDone(d.id, wk);
      return `<div class="card tight day-card ${done ? 'done' : ''} ${d.id === next ? 'next' : ''}" data-act="startDay" data-day="${d.id}">
        <div class="row between">
          <div class="row"><span class="dot ${done ? 'ok' : ''}"></span><div><h3>${esc(d.name)}</h3>
          <small>${esc(d.kind || '')}${d.kind ? ' · ' : ''}${d.items.length} esercizi</small></div></div>
          ${done ? '<span class="badge ok">Fatto</span>' : d.id === next ? '<span class="badge accent">Prossimo</span>' : ''}
        </div></div>`;
    }).join('');
    const weekOpts = Array.from({ length: p.weeks }, (_, i) => `<option value="${i + 1}" ${wk === i + 1 ? 'selected' : ''}>${weekLabel(p, i + 1)}</option>`).join('');
    const recent = S.sessions.filter(s => !s.imported).slice(-6).reverse();
    return `
      <div class="row between"><h1>Ciao${S.settings.name ? ' ' + esc(S.settings.name) : ''}</h1></div>
      <div class="card">
        <div class="row between"><div class="grow"><small>Scheda</small><div><b>${esc(p.name)}</b></div></div>
        <div style="width:130px"><small>Settimana</small><select data-act="setWeek">${weekOpts}</select></div></div>
      </div>
      <h2>Scegli il giorno</h2>
      ${days}
      <div class="grid2" style="margin-top:4px">
        <button class="btn" data-act="startDay" data-day="">Seduta libera</button>
        <button class="btn" data-act="openWhatsApp">Importa da WhatsApp</button>
      </div>
      <h2>Ultime sedute</h2>
      <div class="card tight">${recent.length ? recent.map(sessionRow).join('') : '<div class="empty">Nessuna seduta ancora</div>'}</div>
      <button class="btn ghost block" data-act="allSessions">Tutte le sedute</button>`;
  }

  function sessionTitle(s) {
    const p = program();
    const d = p && p.days.find(d => d.id === s.dayId);
    return d ? d.name : (s.label || 'Seduta libera');
  }
  function sessionRow(s) {
    const n = s.entries.reduce((a, e) => a + e.sets.length, 0);
    return `<div class="list-item" data-act="editSession" data-id="${s.id}" style="cursor:pointer">
      <div class="grow"><b>${esc(sessionTitle(s))}</b>${s.week ? ' <small>· S' + s.week + '</small>' : ''}<br>
      <small>${dateIT(s.date)} · ${s.entries.length} esercizi · ${n} serie${s.durationSec ? ' · ' + Math.round(s.durationSec / 60) + ' min' : ''}</small></div>
      <span class="muted">›</span></div>`;
  }

  // ---------- Seduta in corso ----------
  function makeEntry(exId, t, it) {
    const ex = S.exercises[exId];
    const last = lastEntry(exId);
    let load = t && t.load != null ? t.load : null;
    if (load == null && last) {
      const m = L.entryMetrics(ex, last.entry, bw());
      load = m ? m.topLoad : null;
    }
    if (ex && ex.loadType === 'reps' && load == null) load = 0;
    const nSets = (t && t.sets) || 3;
    const reps = (t && t.reps) || '';
    return {
      exId,
      target: t ? { sets: t.sets, reps: t.reps, load: t.load, note: t.note || '', rpe: it ? it.rpe : '', itemNote: it ? it.note : '' } : null,
      sets: Array.from({ length: nSets }, () => ({ load: load == null ? '' : load, reps, rpe: '', done: false })),
      note: ''
    };
  }

  function startSession(dayId) {
    const p = program();
    const day = p && p.days.find(d => d.id === dayId);
    const wk = S.block.currentWeek || 1;
    const entries = day ? day.items.map(it => makeEntry(it.exId, it.weeks[wk - 1] || it.weeks[it.weeks.length - 1], it)) : [];
    S.active = { id: D.uid(), date: L.todayISO(), dayId: day ? day.id : null, week: day ? wk : null, startedAt: Date.now(), entries, notes: '' };
    unlockAudio();
    save(true);
    acquireWakeLock();
    ensureTick();
    window.scrollTo(0, 0);
    render();
  }

  function viewSession() {
    const a = S.active;
    const title = a.dayId ? sessionTitle(a) : 'Seduta libera';
    const cards = a.entries.map((e, i) => sessionCard(e, i)).join('');
    return `
      <div class="row between"><div><h1 style="margin-bottom:0">${esc(title)}</h1>
        <small>${a.week ? weekLabel(program(), a.week) + ' · ' : ''}${dateIT(a.date)}</small></div>
        <button class="btn small" data-act="sessionDate">Data</button></div>
      <div style="height:10px"></div>
      ${cards || '<div class="empty">Aggiungi il primo esercizio</div>'}
      <button class="btn block" data-act="addExToSession">+ Aggiungi esercizio</button>
      <label class="f">Note della seduta</label>
      <textarea data-bind-active="notes" style="min-height:70px">${esc(a.notes || '')}</textarea>
      <div class="grid2" style="margin-top:12px">
        <button class="btn danger" data-act="discardSession">Annulla seduta</button>
        <button class="btn ok" data-act="finishSession">Fine seduta</button>
      </div>`;
  }

  function sessionCard(e, i) {
    const ex = S.exercises[e.exId] || { name: e.exId, type: 'multi', loadType: 'load' };
    const t = e.target;
    const it = S.active.dayId ? itemFor(S.active.dayId, e.exId) : null;
    const last = lastEntry(e.exId, S.active.id);
    const hist = L.exerciseHistory(S, e.exId);
    const pr = L.personalRecords(hist);
    const stall = L.stallInfo(hist.filter(h => !h.imported), S.settings.stallThreshold);
    const doneCount = e.sets.filter(s => s.done).length;
    const allDone = e.sets.length > 0 && doneCount === e.sets.length;
    const isReps = ex.loadType === 'reps';

    let info = '';
    if (t) info += `<div class="target">${targetString(ex, t, it || t)}</div>`;
    else info += `<div class="target">rec ${mmss(restFor(ex))}</div>`;
    if (t && (t.note || t.itemNote)) info += `<div class="target">📝 ${esc([t.itemNote, t.note].filter(Boolean).join(' · '))}</div>`;
    if (ex.notes) info += `<div class="target">ℹ️ ${esc(ex.notes)}</div>`;
    if (last) info += `<div class="target">Ultima: ${esc(setsString(ex, last.entry.sets))} <small>(${dateIT(last.date)})</small></div>`;
    if (pr.e1rm && pr.e1rm.value > 0 && !isReps) info += `<div class="target">PR: 1RM stimato <b>${fmt(pr.e1rm.value)}</b> ${ex.bw ? 'kg (corpo + zavorra)' : unitOf(ex)} · max ${loadLabel(ex, pr.topLoad.value)} × ${pr.topLoad.reps}</div>`;
    if (stall.stalled) info += `<div class="hint warn">Fermo da ${stall.since} sedute: valuta di cambiare ripetizioni, variante o di fare uno scarico.</div>`;

    // confronto con l'ultima volta e suggerimento
    let after = '';
    if (doneCount) {
      const now = L.entryMetrics(ex, { sets: e.sets.filter(s => s.done).map(s => ({ load: num(s.load), reps: num(s.reps), rpe: num(s.rpe) })) }, bw());
      const prev = last ? L.entryMetrics(ex, last.entry, L.bodyweightAt(S, last.date)) : null;
      if (now && prev) {
        const parts = [];
        const dl = now.topLoad - prev.topLoad;
        if (dl) parts.push((dl > 0 ? '+' : '') + fmt(dl) + ' ' + unitOf(ex));
        const dr = now.repsAtTop - prev.repsAtTop;
        if (!dl && dr) parts.push((dr > 0 ? '+' : '') + dr + ' rip');
        if (parts.length) after += `<div class="hint ${dl > 0 || (!dl && dr > 0) ? 'up' : 'keep'}">Rispetto all'ultima volta: ${parts.join(', ')}</div>`;
        if (!isReps && now.e1rm > 0 && pr.e1rm && now.e1rm > pr.e1rm.value * 1.001) after += `<div class="hint up">🏆 Nuovo record di 1RM stimato: ${fmt(now.e1rm)}</div>`;
      }
    }
    if (allDone && t && !isReps) {
      const sug = L.suggestNext(t, e.sets.map(s => ({ load: num(s.load), reps: num(s.reps), rpe: num(s.rpe) })), ex.step);
      if (sug) after += `<div class="hint ${sug.action}">${esc(sug.text)}${sug.action !== 'keep' ? ' → <b>' + loadLabel(ex, sug.load) + '</b>' : ''}</div>`;
    }

    // riscaldamento
    let warm = '';
    if (ui.warmOpen[i] && !isReps) {
      const work = num(e.sets[0] && e.sets[0].load) || (t && t.load) || 0;
      const total = ex.bw ? 0 : work;
      const list = L.warmup(total, { bar: ex.bar == null ? 0 : ex.bar, step: ex.step || 2.5, workReps: num(e.sets[0] && e.sets[0].reps) || 5 });
      warm = `<div class="warm">${list.length ? list.map(w => {
        const pl = ex.bar != null ? L.plates(w.load, ex.bar, S.settings.plates) : null;
        return `<div class="wl"><span>${fmt(w.load)} ${unitOf(ex)} × ${w.reps}</span><span class="plates">${pl && pl.perSide.length ? 'per lato: ' + pl.perSide.map(x => fmt(x)).join(' + ') : pl ? 'solo bilanciere' : Math.round(w.pct * 100) + '%'}</span></div>`;
      }).join('') : '<small>Carico troppo basso per un riscaldamento a rampa.</small>'}
      ${ex.bar != null && work ? `<div class="wl"><b>Lavoro: ${fmt(work)} ${unitOf(ex)}</b><span class="plates">per lato: ${L.plates(work, ex.bar, S.settings.plates).perSide.map(x => fmt(x)).join(' + ') || '—'}</span></div>` : ''}
      </div>`;
    }

    const rpeOpts = v => ['', 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map(x => `<option value="${x}" ${String(v) === String(x) ? 'selected' : ''}>${x === '' ? 'RPE' : fmt(x)}</option>`).join('');
    const rows = e.sets.map((s, j) => `
      <div class="set-row ${s.done ? 'done' : ''}">
        <div class="set-n">${j + 1}</div>
        <div class="stepper">${isReps && !ex.bw ? '' : `<button data-act="stepSet" data-e="${i}" data-s="${j}" data-f="load" data-d="-1">−</button>`}
          <input type="text" inputmode="decimal" value="${esc(s.load === '' || s.load == null ? '' : fmt(s.load, 2))}" data-set="${i}:${j}:load" placeholder="${isReps ? '+kg' : unitOf(ex)}">
          ${isReps && !ex.bw ? '' : `<button data-act="stepSet" data-e="${i}" data-s="${j}" data-f="load" data-d="1">+</button>`}</div>
        <div class="stepper"><button data-act="stepSet" data-e="${i}" data-s="${j}" data-f="reps" data-d="-1">−</button>
          <input type="text" inputmode="numeric" value="${esc(s.reps)}" data-set="${i}:${j}:reps" placeholder="rip">
          <button data-act="stepSet" data-e="${i}" data-s="${j}" data-f="reps" data-d="1">+</button></div>
        <select data-set="${i}:${j}:rpe">${rpeOpts(s.rpe)}</select>
        <button class="check ${s.done ? 'on' : ''}" data-act="toggleSet" data-e="${i}" data-s="${j}">✓</button>
      </div>`).join('');

    const menuOpen = ui.sessionMenu === i;
    return `<div class="card ex-card ${allDone ? '' : ''}" id="ex-${i}">
      <div class="row between"><h3 class="grow">${esc(ex.name)}</h3>
        <div class="row">
          <button class="btn icon small" data-act="showMedia" data-ex="${e.exId}" title="GIF">▶</button>
          <button class="btn icon small" data-act="sessionMenu" data-e="${i}">⋯</button>
        </div></div>
      ${menuOpen ? `<div class="chips" style="margin:8px 0">
          ${!isReps ? `<span class="chip ${ui.warmOpen[i] ? 'on' : ''}" data-act="toggleWarm" data-e="${i}">Riscaldamento</span>` : ''}
          ${ex.tempo && ex.tempo.length ? `<span class="chip" data-act="openMetro" data-ex="${e.exId}">Metronomo</span>` : ''}
          <span class="chip" data-act="openMetro" data-ex="${e.exId}" data-custom="1">${ex.tempo && ex.tempo.length ? 'Tempo diverso' : 'Metronomo'}</span>
          <span class="chip" data-act="replaceEx" data-e="${i}">Sostituisci</span>
          <span class="chip" data-act="moveEx" data-e="${i}" data-d="-1">↑</span>
          <span class="chip" data-act="moveEx" data-e="${i}" data-d="1">↓</span>
          <span class="chip" data-act="removeEx" data-e="${i}">Rimuovi</span>
        </div>` : (ex.tempo && ex.tempo.length ? `<div class="chips" style="margin-top:6px"><span class="chip" data-act="openMetro" data-ex="${e.exId}">⏱ Tempo ${ex.tempo.map(p => p.sec).join('-')}</span>${!isReps ? `<span class="chip ${ui.warmOpen[i] ? 'on' : ''}" data-act="toggleWarm" data-e="${i}">Riscaldamento</span>` : ''}</div>`
          : (!isReps && ex.type === 'fond' ? `<div class="chips" style="margin-top:6px"><span class="chip ${ui.warmOpen[i] ? 'on' : ''}" data-act="toggleWarm" data-e="${i}">Riscaldamento</span></div>` : ''))}
      ${info}
      ${warm}
      <div class="set-row head"><div>#</div><div style="text-align:center">${isReps ? 'zavorra' : ex.bw ? 'zavorra' : unitOf(ex)}</div><div style="text-align:center">rip</div><div style="text-align:center">RPE</div><div></div></div>
      ${rows}
      <div class="row" style="margin-top:8px">
        <button class="btn small" data-act="addSet" data-e="${i}">+ Serie</button>
        ${e.sets.length > 1 ? `<button class="btn small ghost" data-act="delSet" data-e="${i}">− Serie</button>` : ''}
        <div class="grow"></div>
        <button class="btn small ghost" data-act="startRestManual" data-e="${i}">⏱ ${mmss(restFor(ex))}</button>
      </div>
      ${after}
    </div>`;
  }

  function toggleSet(i, j) {
    const e = S.active.entries[i];
    const s = e.sets[j];
    if (!s.done && !(num(s.reps) > 0)) { toast('Inserisci le ripetizioni'); return; }
    s.done = !s.done;
    if (s.done) {
      // propaga carico e ripetizioni alle serie successive non ancora fatte, se vuote
      for (let k = j + 1; k < e.sets.length; k++) {
        if (e.sets[k].done) continue;
        if (e.sets[k].load === '' || e.sets[k].load == null) e.sets[k].load = s.load;
        if (e.sets[k].reps === '' || e.sets[k].reps == null) e.sets[k].reps = s.reps;
      }
      const ex = S.exercises[e.exId];
      const isLastOfEntry = e.sets.every(x => x.done);
      startRest(restFor(ex), isLastOfEntry ? 'Prossimo esercizio' : ex.name);
    }
    save();
    renderKeepScroll();
  }

  function renderKeepScroll() {
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }

  async function finishSession() {
    const a = S.active;
    const entries = a.entries.map(e => ({
      exId: e.exId,
      sets: e.sets.filter(s => s.done && num(s.reps) > 0).map(s => ({ load: num(s.load) || 0, reps: num(s.reps), rpe: num(s.rpe) })),
      note: e.note || ''
    })).filter(e => e.sets.length);
    if (!entries.length) {
      if (await confirmBox('Nessuna serie segnata come fatta. Chiudere la seduta senza salvarla?', 'Chiudi senza salvare')) discardSession();
      return;
    }
    // record battuti
    const prs = [];
    for (const e of entries) {
      const ex = S.exercises[e.exId];
      if (!ex || ex.loadType === 'reps') continue;
      const prev = L.personalRecords(L.exerciseHistory(S, e.exId));
      const now = L.entryMetrics(ex, e, bw());
      if (now && prev.e1rm && now.e1rm > prev.e1rm.value * 1.001) prs.push(ex.name + ': 1RM stimato ' + fmt(now.e1rm));
      else if (now && prev.topLoad && now.topLoad > prev.topLoad.value) prs.push(ex.name + ': carico massimo ' + loadLabel(ex, now.topLoad));
    }
    const dur = Math.round((Date.now() - a.startedAt) / 1000);
    const session = { id: a.id, date: a.date, dayId: a.dayId, week: a.week, imported: false, entries, notes: a.notes || '', durationSec: dur };
    S.sessions.push(session);
    S.sessions.sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : 0);
    S.active = null;
    rest = null; ui.warmOpen = {}; ui.sessionMenu = null;
    releaseWakeLock();
    save(true);
    const nSets = entries.reduce((x, e) => x + e.sets.length, 0);
    const vol = entries.reduce((x, e) => { const m = L.entryMetrics(S.exercises[e.exId], e, bw()); return x + (m ? m.volume : 0); }, 0);
    const p = program();
    const weekComplete = session.week && p && p.days.every(d => dayDone(d.id, session.week)) && session.week === S.block.currentWeek && session.week < p.weeks;
    render();
    openModal(`
      <div class="sheet-head"><h2>Seduta salvata 💪</h2><button class="btn icon small" data-act="closeModal">✕</button></div>
      <div class="stats">
        <div class="stat"><div class="v">${hms(dur)}</div><div class="k">Durata</div></div>
        <div class="stat"><div class="v">${nSets}</div><div class="k">Serie</div></div>
        <div class="stat"><div class="v">${fmt(vol / 1000, 1)} t</div><div class="k">Volume (kg × rip)</div></div>
        <div class="stat"><div class="v">${prs.length}</div><div class="k">Record</div></div>
      </div>
      ${prs.length ? '<h2>🏆 Record</h2>' + prs.map(x => `<div class="hint up">${esc(x)}</div>`).join('') : ''}
      ${weekComplete ? `<div class="sep"></div><p>Hai completato tutti i giorni di <b>${weekLabel(p, session.week)}</b>.</p>
        <button class="btn primary block" data-act="nextWeek">Passa a ${weekLabel(p, session.week + 1)}</button>` : ''}
      <div style="height:8px"></div>
      <button class="btn block" data-act="closeModal">Chiudi</button>`);
  }

  function discardSession() {
    S.active = null; rest = null; ui.warmOpen = {}; ui.sessionMenu = null;
    releaseWakeLock(); save(true); render();
  }

  // ======================================================================
  // Timer di recupero, vibrazione, schermo acceso
  // ======================================================================
  function startRest(sec, label) {
    rest = { end: Date.now() + sec * 1000, total: sec, label: label || '', fired: false };
    ensureTick();
    renderTimerBar();
  }
  function ensureTick() {
    if (tickHandle) return;
    tickHandle = setInterval(tick, 250);
  }
  function tick() {
    if (!S || (!S.active && !rest)) { clearInterval(tickHandle); tickHandle = null; renderTimerBar(); return; }
    if (rest && !rest.fired && Date.now() >= rest.end) { rest.fired = true; rest.firedAt = Date.now(); onRestEnd(); }
    if (rest && rest.fired && Date.now() - rest.firedAt > 15000) rest = null;
    updateTimerBar();
  }
  function renderTimerBar() {
    const tb = $('#timerbar');
    if (!S || !S.active) { tb.classList.remove('show'); tb.innerHTML = ''; return; }
    tb.classList.add('show');
    tb.innerHTML = `<div class="tb">
      <div class="grow">
        <div class="row"><div class="rest-num" id="restNum">–</div>
          <div class="grow"><div id="restLabel" style="font-size:13px"></div><div class="elapsed" id="elapsed"></div></div></div>
        <div class="rest-bar"><i id="restFill" style="width:0"></i></div>
      </div>
      <div class="row" id="restBtns">
        <button class="btn small" data-act="restAdd" data-d="-30">−30</button>
        <button class="btn small" data-act="restAdd" data-d="30">+30</button>
        <button class="btn small" data-act="restStop">✕</button>
      </div></div>`;
    updateTimerBar();
  }
  function updateTimerBar() {
    const n = $('#restNum'); if (!n) return;
    const el = $('#elapsed'), lab = $('#restLabel'), fill = $('#restFill'), btns = $('#restBtns');
    if (S.active) el.textContent = 'Seduta ' + hms((Date.now() - S.active.startedAt) / 1000);
    if (!rest) {
      n.textContent = '–'; n.classList.remove('done'); lab.textContent = 'Nessun recupero in corso'; fill.style.width = '0'; btns.style.visibility = 'hidden';
      return;
    }
    btns.style.visibility = 'visible';
    const left = (rest.end - Date.now()) / 1000;
    if (rest.fired) { n.textContent = 'Vai!'; n.classList.add('done'); lab.textContent = 'Recupero finito'; fill.style.width = '100%'; }
    else { n.textContent = mmss(Math.ceil(left)); n.classList.remove('done'); lab.textContent = 'Recupero · ' + rest.label; fill.style.width = (100 * (1 - left / rest.total)) + '%'; }
  }
  function onRestEnd() {
    const st = S.settings;
    if (st.vibrate && navigator.vibrate) navigator.vibrate([350, 150, 350, 150, 700]);
    if (st.sound) beep([880, 880, 1320], 0.18);
    if (st.notify && document.hidden && swReg && 'Notification' in window && Notification.permission === 'granted') {
      try { swReg.showNotification('Recupero finito', { body: rest && rest.label ? rest.label : 'Prossima serie', tag: 'rest', renotify: true, vibrate: [350, 150, 350, 150, 700], icon: 'icons/icon-192.png' }); } catch (e) {}
    }
  }
  function unlockAudio() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) {}
  }
  function beep(freqs, dur) {
    try {
      unlockAudio(); if (!audioCtx) return;
      let t = audioCtx.currentTime;
      for (const f of freqs) {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.frequency.value = f; o.type = 'sine';
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + dur + 0.02);
        t += dur + 0.06;
      }
    } catch (e) {}
  }
  async function acquireWakeLock() {
    if (!S.settings.wakeLock || !S.active || !('wakeLock' in navigator)) return;
    try { wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
  }
  function releaseWakeLock() { try { wakeLock && wakeLock.release(); } catch (e) {} wakeLock = null; }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { if (S && S.active) acquireWakeLock(); tick(); }
    else if (S) save(true);
  });

  // ---------- Metronomo ----------
  function openMetro(exId, custom) {
    const ex = S.exercises[exId];
    const phases = (!custom && ex.tempo && ex.tempo.length) ? ex.tempo : null;
    if (!phases) {
      openModal(`<div class="sheet-head"><h2>Metronomo</h2><button class="btn icon small" data-act="closeModal">✕</button></div>
        <p class="muted">Scrivi i secondi di ogni fase separati da trattini. Esempi: <b>3-1</b> (giù, su), <b>4-5-1</b> (giù, pausa, su), <b>3-1-1-1</b> (giù, pausa, su, pausa in alto).</p>
        <input type="text" id="metroTempo" value="${ex.tempo ? ex.tempo.map(p => p.sec).join('-') : '3-1-1'}" inputmode="numeric">
        <label class="switch"><span>Salva come tempo di ${esc(ex.name)}</span><input type="checkbox" id="metroSave"></label>
        <button class="btn primary block" data-act="metroCustomGo" data-ex="${exId}">Avvia</button>`);
      return;
    }
    startMetro(ex, phases);
  }
  function tempoFromString(str) {
    const secs = String(str).split(/[-\s/]+/).map(Number).filter(x => x >= 0 && !isNaN(x));
    const names = { 1: ['Movimento'], 2: ['Giù', 'Su'], 3: ['Giù', 'Pausa', 'Su'], 4: ['Giù', 'Pausa', 'Su', 'Pausa in alto'] }[secs.length] || secs.map((_, i) => 'Fase ' + (i + 1));
    return secs.map((s, i) => ({ label: names[i], sec: s })).filter(p => p.sec > 0);
  }
  function startMetro(ex, phases) {
    unlockAudio();
    metro = { ex, phases, idx: 0, phaseEnd: 0, rep: 0, running: false, countdown: 3 };
    openModal(`<div class="sheet-head"><h2>${esc(ex.name)}</h2><button class="btn icon small" data-act="metroStop">✕</button></div>
      <div class="metro"><div class="phase" id="mPhase">Pronto</div><div class="count" id="mCount">3</div><div class="reps" id="mReps">Tempo ${phases.map(p => p.sec).join('-')}</div></div>
      <div class="grid2"><button class="btn primary" data-act="metroToggle" id="mBtn">Avvia</button><button class="btn" data-act="metroStop">Chiudi</button></div>`);
  }
  function metroTick() {
    if (!metro || !metro.running) return;
    const now = Date.now();
    if (metro.countdown > 0) {
      const left = Math.ceil((metro.phaseEnd - now) / 1000);
      if (now >= metro.phaseEnd) { metro.countdown = 0; metroEnterPhase(0); }
      else { $('#mCount') && ($('#mCount').textContent = left); }
    } else if (now >= metro.phaseEnd) {
      let next = metro.idx + 1;
      if (next >= metro.phases.length) { next = 0; metro.rep++; }
      metroEnterPhase(next);
    } else {
      const c = $('#mCount'); if (c) c.textContent = Math.ceil((metro.phaseEnd - now) / 1000);
    }
    metro.raf = setTimeout(metroTick, 100);
  }
  function metroEnterPhase(i) {
    metro.idx = i;
    const p = metro.phases[i];
    metro.phaseEnd = Date.now() + p.sec * 1000;
    if (S.settings.vibrate && navigator.vibrate) navigator.vibrate(i === 0 ? [120] : [60]);
    if (S.settings.sound) beep([i === 0 ? 1046 : 660], 0.07);
    const ph = $('#mPhase'), r = $('#mReps');
    if (ph) ph.textContent = p.label;
    if (r) r.textContent = 'Ripetizione ' + (metro.rep + 1);
  }

  // ======================================================================
  // SCHEDA
  // ======================================================================
  function viewScheda() {
    const p = program();
    if (!p) return '<button class="btn primary block" data-act="newProgram">Crea una scheda</button>';
    const wk = ui.schedaWeek || S.block.currentWeek || 1;
    const progOpts = S.programs.map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
    const weekChips = Array.from({ length: p.weeks }, (_, i) => `<span class="chip ${wk === i + 1 ? 'on' : ''}" data-act="schedaWeek" data-w="${i + 1}">S${i + 1}${p.deloadWeek === i + 1 ? '·sc' : ''}</span>`).join('');
    const days = p.days.map((d, di) => {
      const items = d.items.map((it, ii) => {
        const ex = S.exercises[it.exId] || { name: it.exId, loadType: 'load' };
        const t = it.weeks[wk - 1] || it.weeks[it.weeks.length - 1];
        return `<div class="list-item" ${ui.schedaEdit ? `data-act="editItem" data-d="${di}" data-i="${ii}" style="cursor:pointer"` : ''}>
          <div class="grow"><b>${esc(ex.name)}</b><br><small>${t ? t.sets + '×' + (t.reps || '?') + (t.load != null ? ' @ ' + loadLabel(ex, t.load) : '') : ''}${it.rpe ? ' · RPE ' + esc(it.rpe) : ''}${t && t.note ? ' · ' + esc(t.note) : ''}${it.note ? ' · ' + esc(it.note) : ''}</small></div>
          ${ui.schedaEdit ? `<button class="btn icon small" data-act="moveItem" data-d="${di}" data-i="${ii}" data-dir="-1">↑</button><span class="muted">›</span>` : ''}
        </div>`;
      }).join('');
      return `<div class="card">
        <div class="row between"><div><h3>${esc(d.name)}</h3><small>${esc(d.kind || '')}</small></div>
        ${ui.schedaEdit ? `<button class="btn small" data-act="editDay" data-d="${di}">Modifica</button>` : ''}</div>
        ${items || '<div class="empty">Nessun esercizio</div>'}
        ${ui.schedaEdit ? `<button class="btn small block" data-act="addItem" data-d="${di}" style="margin-top:8px">+ Esercizio</button>` : ''}
      </div>`;
    }).join('');
    return `
      <div class="row between"><h1>Scheda</h1>
        <button class="btn small ${ui.schedaEdit ? 'primary' : ''}" data-act="toggleSchedaEdit">${ui.schedaEdit ? 'Fatto' : 'Modifica'}</button></div>
      ${S.programs.length > 1 ? `<select data-act="pickProgram" style="margin-bottom:10px">${progOpts}</select>` : ''}
      <div class="card tight"><div class="row between"><b>${esc(p.name)}</b>${ui.schedaEdit ? '<button class="btn small" data-act="editProgram">Impostazioni</button>' : ''}</div>
        <small>${p.weeks} settimane${p.deloadWeek ? ' · scarico in S' + p.deloadWeek : ''}${S.block.startDate ? ' · iniziata il ' + dateIT(S.block.startDate) : ''}</small></div>
      <div class="chips" style="margin:10px 0">${weekChips}</div>
      ${days}
      ${ui.schedaEdit ? `<button class="btn block" data-act="addDay">+ Giorno</button>` : ''}
      <h2>Esercizi</h2>
      <div class="grid2"><button class="btn" data-act="library">Libreria esercizi</button><button class="btn" data-act="newExercise">Nuovo esercizio</button></div>
      <h2>Altre schede</h2>
      <div class="grid2"><button class="btn" data-act="newProgram">Nuova scheda</button><button class="btn" data-act="exportProgram">Esporta scheda</button></div>
      <button class="btn ghost block" data-act="importProgram" style="margin-top:8px">Importa scheda da file</button>`;
  }

  function editItemModal(di, ii) {
    const p = program(); const d = p.days[di]; const it = d.items[ii];
    const ex = S.exercises[it.exId];
    const weeks = Array.from({ length: p.weeks }, (_, w) => it.weeks[w] || { sets: 3, reps: 10, load: null, note: '' });
    openModal(`<div class="sheet-head"><h2>${esc(ex ? ex.name : 'Esercizio')}</h2><button class="btn icon small" data-act="closeModal">✕</button></div>
      <label class="f">Esercizio</label><select id="itEx">${exOptions(it.exId)}</select>
      <div class="grid2"><div><label class="f">RPE obiettivo</label><input type="text" id="itRpe" value="${esc(it.rpe || '')}" placeholder="es. 7-9"></div>
      <div><label class="f">Nota fissa</label><input type="text" id="itNote" value="${esc(it.note || '')}"></div></div>
      <label class="f">Settimane (serie · ripetizioni · carico · nota)</label>
      <div class="scroll-x"><table class="t"><tr><th class="l">Sett.</th><th>Serie</th><th>Rip</th><th>Carico</th><th>Nota</th></tr>
      ${weeks.map((w, k) => `<tr><td class="l">S${k + 1}</td>
        <td><input type="text" inputmode="numeric" id="w${k}s" value="${w.sets ?? ''}" style="min-width:44px"></td>
        <td><input type="text" inputmode="numeric" id="w${k}r" value="${w.reps ?? ''}" style="min-width:44px"></td>
        <td><input type="text" inputmode="decimal" id="w${k}l" value="${w.load == null ? '' : fmt(w.load, 2)}" style="min-width:60px"></td>
        <td><input type="text" id="w${k}n" value="${esc(w.note || '')}" style="min-width:110px"></td></tr>`).join('')}
      </table></div>
      <button class="btn small ghost" data-act="copyWeek1" data-n="${p.weeks}" style="margin-top:6px">Copia S1 su tutte</button>
      <div class="grid2" style="margin-top:14px">
        <button class="btn danger" data-act="deleteItem" data-d="${di}" data-i="${ii}">Togli dal giorno</button>
        <button class="btn primary" data-act="saveItem" data-d="${di}" data-i="${ii}">Salva</button></div>`);
  }

  function editDayModal(di) {
    const d = program().days[di];
    openModal(`<div class="sheet-head"><h2>Giorno</h2><button class="btn icon small" data-act="closeModal">✕</button></div>
      <label class="f">Nome</label><input type="text" id="dayName" value="${esc(d.name)}">
      <label class="f">Tipo (es. Forza, Volume)</label><input type="text" id="dayKind" value="${esc(d.kind || '')}">
      <div class="grid3" style="margin-top:14px">
        <button class="btn" data-act="moveDay" data-d="${di}" data-dir="-1">↑ Su</button>
        <button class="btn danger" data-act="deleteDay" data-d="${di}">Elimina</button>
        <button class="btn primary" data-act="saveDay" data-d="${di}">Salva</button></div>`);
  }

  function editProgramModal() {
    const p = program();
    openModal(`<div class="sheet-head"><h2>Impostazioni scheda</h2><button class="btn icon small" data-act="closeModal">✕</button></div>
      <label class="f">Nome</label><input type="text" id="pName" value="${esc(p.name)}">
      <div class="grid2"><div><label class="f">Settimane</label><input type="text" inputmode="numeric" id="pWeeks" value="${p.weeks}"></div>
      <div><label class="f">Settimana di scarico (vuoto = nessuna)</label><input type="text" inputmode="numeric" id="pDeload" value="${p.deloadWeek || ''}"></div></div>
      <label class="f">Data di inizio del blocco</label><input type="date" id="pStart" value="${S.block.startDate || ''}">
      <div class="grid2" style="margin-top:14px">
        <button class="btn danger" data-act="deleteProgram" ${S.programs.length < 2 ? 'disabled' : ''}>Elimina scheda</button>
        <button class="btn primary" data-act="saveProgram">Salva</button></div>`);
  }

  function exerciseModal(id) {
    const isNew = !id;
    const ex = isNew ? { id: '', name: '', aliases: [], primary: [], secondary: [], type: 'iso', equip: 'manubri', unit: 'kg', bw: false, loadType: 'load', step: 2.5, bar: null, tempo: null, rest: null, validFrom: null, mediaUrl: '', notes: '' } : S.exercises[id];
    const chips = (field) => D.MUSCLES.map(m => `<span class="chip ${ex[field].includes(m) ? 'on' : ''}" data-act="toggleChip" data-group="${field}" data-v="${esc(m)}">${esc(m)}</span>`).join('');
    const sel = (idv, opts, v) => `<select id="${idv}">${opts.map(([k, l]) => `<option value="${k}" ${String(v) === String(k) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    openModal(`<div class="sheet-head"><h2>${isNew ? 'Nuovo esercizio' : 'Esercizio'}</h2><button class="btn icon small" data-act="closeModal">✕</button></div>
      <label class="f">Nome</label><input type="text" id="exName" value="${esc(ex.name)}">
      <label class="f">Altri nomi (separati da virgola, servono per l'import da WhatsApp)</label><input type="text" id="exAliases" value="${esc((ex.aliases || []).join(', '))}">
      <label class="f">Muscoli principali</label><div class="chips" id="chips-primary">${chips('primary')}</div>
      <label class="f">Muscoli secondari (contano mezza serie)</label><div class="chips" id="chips-secondary">${chips('secondary')}</div>
      <div class="grid2">
        <div><label class="f">Tipo</label>${sel('exType', [['fond', 'Fondamentale'], ['multi', 'Multiarticolare'], ['iso', 'Isolamento']], ex.type)}</div>
        <div><label class="f">Attrezzo</label>${sel('exEquip', [['bilanciere', 'Bilanciere'], ['multipower', 'Multipower'], ['manubri', 'Manubri'], ['cavo', 'Cavo'], ['macchina', 'Macchina'], ['corpo', 'Corpo libero']], ex.equip)}</div>
        <div><label class="f">Si registra</label>${sel('exLoadType', [['load', 'Carico e ripetizioni'], ['reps', 'Solo ripetizioni']], ex.loadType)}</div>
        <div><label class="f">Unità</label>${sel('exUnit', [['kg', 'kg'], ['lbs', 'lbs']], ex.unit)}</div>
        <div><label class="f">Incremento</label><input type="text" inputmode="decimal" id="exStep" value="${fmt(ex.step, 2)}"></div>
        <div><label class="f">Recupero (s, vuoto = da tipo)</label><input type="text" inputmode="numeric" id="exRest" value="${ex.rest || ''}"></div>
        <div><label class="f">Peso fisso per dischi</label>${sel('exBar', [['', 'Nessuno'], ['20', 'Bilanciere 20'], ['15', 'Bilanciere 15'], ['10', 'Bilanciere 10'], ['0', 'Solo dischi']], ex.bar == null ? '' : ex.bar)}</div>
        <div><label class="f">Tempo (s, es. 3-1-1)</label><input type="text" id="exTempo" value="${ex.tempo ? ex.tempo.map(p => p.sec).join('-') : ''}"></div>
      </div>
      <label class="switch"><span>Zavorra sul peso corporeo (trazioni, dip)</span><input type="checkbox" id="exBw" ${ex.bw ? 'checked' : ''}></label>
      <label class="f">Dati validi dal (es. cambio palestra; vuoto = sempre)</label><input type="date" id="exValid" value="${ex.validFrom || ''}">
      <label class="f">Link a un video (facoltativo)</label><input type="text" id="exUrl" value="${esc(ex.mediaUrl || '')}" placeholder="https://...">
      <label class="f">Note</label><input type="text" id="exNotes" value="${esc(ex.notes || '')}">
      <div class="grid2" style="margin-top:14px">
        ${isNew ? '<div></div>' : `<button class="btn danger" data-act="deleteExercise" data-id="${id}">Elimina</button>`}
        <button class="btn primary" data-act="saveExercise" data-id="${id || ''}">Salva</button></div>`);
  }

  // ======================================================================
  // PROGRESSI
  // ======================================================================
  const METRICS = [
    ['e1rm', '1RM stimato'], ['topLoad', 'Carico max'], ['repsAtTop', 'Rip. al carico max'], ['totalReps', 'Rip. totali'], ['volume', 'Volume']
  ];
  function viewProg() {
    const withData = exList().filter(e => L.exerciseHistory(S, e.id).length);
    if (!ui.progEx || !S.exercises[ui.progEx]) ui.progEx = (withData.find(e => e.id === 'panca') || withData[0] || {}).id || null;
    const ex = S.exercises[ui.progEx];
    let block = '';
    if (ex) {
      let hist = L.exerciseHistory(S, ex.id);
      if (!ui.progImported) hist = hist.filter(h => !h.imported);
      const pr = L.personalRecords(hist);
      const stall = L.stallInfo(hist.filter(h => !h.imported), S.settings.stallThreshold);
      const isReps = ex.loadType === 'reps';
      const metrics = METRICS.filter(([k]) => !isReps || ['totalReps', 'repsAtTop'].includes(k) || (k === 'e1rm' && false));
      if (!metrics.find(m => m[0] === ui.progMetric)) ui.progMetric = metrics[0][0];
      block = `
        <div class="chips" style="margin:10px 0">${metrics.map(([k, l]) => `<span class="chip ${ui.progMetric === k ? 'on' : ''}" data-act="progMetric" data-m="${k}">${l}</span>`).join('')}</div>
        <div class="card"><div class="chart-box"><canvas id="progChart"></canvas></div>
          <label class="switch" style="padding-bottom:0"><span><small>Includi le tappe storiche importate</small></span><input type="checkbox" data-act="progImported" ${ui.progImported ? 'checked' : ''}></label>
          ${ex.bw && !bw() ? '<div class="hint warn">Imposta il peso corporeo (Altro → Profilo): senza, l\'1RM delle trazioni usa solo la zavorra.</div>' : ''}
          ${ex.validFrom ? `<small>Dati dal ${dateIT(ex.validFrom)} (prima non confrontabili)</small>` : ''}
        </div>
        ${hist.length ? `<div class="stats">
          ${!isReps ? `<div class="stat"><div class="v">${fmt(pr.e1rm.value)}</div><div class="k">1RM stimato · ${dateIT(pr.e1rm.date)}</div></div>
          <div class="stat"><div class="v">${loadLabel(ex, pr.topLoad.value)} × ${pr.topLoad.reps}</div><div class="k">Carico max · ${dateIT(pr.topLoad.date)}</div></div>` : ''}
          <div class="stat"><div class="v">${pr.maxReps.value}</div><div class="k">Rip. max in una serie</div></div>
          <div class="stat"><div class="v">${hist.length}</div><div class="k">Sedute registrate</div></div>
        </div>` : ''}
        ${stall.stalled ? `<div class="hint warn" style="margin-top:8px">Nessun miglioramento da ${stall.since} sedute.</div>` : ''}
        <h2>Ultime sedute</h2>
        <div class="card tight">${hist.slice(-10).reverse().map(h => `<div class="list-item"><div class="grow">${esc(setsString(ex, h.sets))}<br><small>${dateIT(h.date)}${h.imported ? ' · storico' : ''}</small></div>
          ${!isReps ? `<span class="badge">${fmt(h.metrics.e1rm)}</span>` : ''}</div>`).join('') || '<div class="empty">Nessun dato</div>'}</div>`;
    }

    // serie per muscolo
    const ws = L.addDays(L.weekStart(L.todayISO()), ui.muscleOffset * 7);
    const we = L.addDays(ws, 6);
    const spm = L.setsPerMuscle(S, ws, we);
    const [lo, hi] = S.settings.setsRange || [10, 20];
    const maxV = Math.max(hi * 1.25, ...Object.values(spm), 1);
    const muscles = D.MUSCLES.filter(m => spm[m] || Object.values(S.exercises).some(e => (e.primary || []).includes(m) && usedInProgram(e.id)));
    const mbars = muscles.map(m => {
      const v = spm[m] || 0;
      const color = v < lo ? 'var(--warn)' : v > hi ? 'var(--blue)' : 'var(--ok)';
      return `<div class="mbar"><span>${esc(m)}</span><div class="track"><div class="band" style="left:${lo / maxV * 100}%;width:${(hi - lo) / maxV * 100}%"></div>
        <div class="fill" style="width:${v / maxV * 100}%;background:${color}"></div></div><span class="num">${fmt(v)}</span></div>`;
    }).join('');

    return `
      <h1>Progressi</h1>
      <select data-act="pickProgEx">${exList().map(e => `<option value="${e.id}" ${e.id === ui.progEx ? 'selected' : ''}>${esc(e.name)}${withData.includes(e) ? '' : ' (nessun dato)'}</option>`).join('')}</select>
      ${block}
      <h2>Serie per muscolo</h2>
      <div class="card">
        <div class="row between"><button class="btn icon small" data-act="muscleWeek" data-d="-1">‹</button>
          <small>${dateIT(ws)} – ${dateIT(we)}</small>
          <button class="btn icon small" data-act="muscleWeek" data-d="1" ${ui.muscleOffset >= 0 ? 'disabled' : ''}>›</button></div>
        ${mbars || '<div class="empty">Nessuna seduta in questa settimana</div>'}
        <small>Fascia verde: ${lo}-${hi} serie dure a settimana (indicativa per l'ipertrofia). I muscoli secondari contano mezza serie.</small>
      </div>
      <h2>Calendario</h2>
      <div class="card">${calendarHTML()}</div>
      <h2>Peso corporeo</h2>
      <div class="card">
        <div class="grid3"><input type="text" inputmode="decimal" id="bwInput" placeholder="kg"><input type="date" id="bwDate" value="${L.todayISO()}"><button class="btn primary" data-act="addBw">Aggiungi</button></div>
        ${S.bodyweight.length ? '<div class="chart-box small" style="margin-top:10px"><canvas id="bwChart"></canvas></div>' : '<div class="empty">Nessuna misura</div>'}
        ${S.bodyweight.length ? `<div class="sep"></div>${S.bodyweight.slice(-5).reverse().map(b => `<div class="row between"><span>${dateIT(b.date)}</span><span>${fmt(b.kg)} kg <button class="btn small ghost" data-act="delBw" data-date="${b.date}">✕</button></span></div>`).join('')}` : ''}
      </div>
      <h2>Riepilogo del blocco</h2>
      <div class="card">${blockSummaryHTML()}</div>`;
  }

  function usedInProgram(exId) { const p = program(); return p && p.days.some(d => d.items.some(i => i.exId === exId)); }

  function calendarHTML() {
    const weeks = 18;
    const today = L.todayISO();
    const start = L.addDays(L.weekStart(today), -7 * (weeks - 1));
    const dates = new Set(S.sessions.filter(s => !s.imported).map(s => s.date));
    let cells = '', count = 0;
    for (let i = 0; i < weeks * 7; i++) {
      const d = L.addDays(start, i);
      const on = dates.has(d);
      if (on) count++;
      cells += `<i class="${on ? 'on' : ''} ${d === today ? 'today' : ''} ${d > today ? 'future' : ''}" title="${d}"></i>`;
    }
    const last4 = S.sessions.filter(s => !s.imported && s.date >= L.addDays(today, -27)).length;
    return `<div class="cal">${cells}</div><div class="row between" style="margin-top:8px"><small>Ultime ${weeks} settimane: ${count} sedute</small><small>Media 4 sett.: ${fmt(last4 / 4)} a sett.</small></div>`;
  }

  function blockSummaryHTML() {
    const p = program();
    if (!p || !S.block.startDate) return '<div class="empty">Imposta la data di inizio del blocco nella Scheda</div>';
    const ids = [...new Set(p.days.flatMap(d => d.items.map(i => i.exId)))];
    const rows = ids.map(id => {
      const ex = S.exercises[id];
      const h = L.exerciseHistory(S, id).filter(x => x.date >= S.block.startDate && !x.imported);
      if (h.length < 1) return null;
      const isReps = ex.loadType === 'reps';
      const v = x => isReps ? x.metrics.totalReps : x.metrics.e1rm;
      const a = v(h[0]), b = v(h[h.length - 1]);
      const d = a ? (b - a) / a * 100 : 0;
      return `<tr><td class="l">${esc(ex.name)}</td><td>${fmt(a)}</td><td>${fmt(b)}</td><td style="color:${d > 0.5 ? 'var(--ok)' : d < -0.5 ? 'var(--bad)' : 'var(--muted)'}">${d > 0 ? '+' : ''}${fmt(d)}%</td></tr>`;
    }).filter(Boolean);
    if (!rows.length) return '<div class="empty">Ancora nessuna seduta nel blocco</div>';
    return `<div class="scroll-x"><table class="t"><tr><th class="l">Esercizio</th><th>Inizio</th><th>Ultima</th><th>Δ</th></tr>${rows.join('')}</table></div>
      <small>1RM stimato (ripetizioni totali per gli esercizi a corpo libero), dalla prima all'ultima seduta del blocco.</small>`;
  }

  function mountProgCharts() {
    if (!window.Chart) return;
    Chart.defaults.color = '#8b93a3';
    Chart.defaults.borderColor = '#2a2f3a';
    Chart.defaults.font.family = 'system-ui, sans-serif';
    const c = $('#progChart');
    const ex = S.exercises[ui.progEx];
    if (c && ex) {
      let hist = L.exerciseHistory(S, ex.id);
      if (!ui.progImported) hist = hist.filter(h => !h.imported);
      const key = ui.progMetric;
      const vals = hist.map(h => h.metrics[key]);
      let best = -Infinity;
      const isPr = vals.map(v => { if (v > best) { best = v; return true; } return false; });
      const labelMap = Object.fromEntries(METRICS);
      charts.push(new Chart(c, {
        type: 'line',
        data: {
          labels: hist.map(h => dateIT(h.date)),
          datasets: [{
            label: labelMap[key], data: vals, borderColor: '#ff7a1a', backgroundColor: 'rgba(255,122,26,.12)', fill: true, cubicInterpolationMode: 'monotone',
            pointRadius: hist.map((h, i) => isPr[i] ? 5 : 3),
            pointBackgroundColor: hist.map((h, i) => isPr[i] ? '#fbbf24' : h.imported ? '#8b93a3' : '#ff7a1a'),
            pointBorderWidth: 0
          }]
        },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: {
            afterLabel: (ctx) => { const h = hist[ctx.dataIndex]; return setsString(ex, h.sets) + (h.imported ? ' (storico)' : ''); } } } },
          scales: { x: { ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 6 } }, y: { beginAtZero: false } }
        }
      }));
    }
    const b = $('#bwChart');
    if (b && S.bodyweight.length) {
      const list = S.bodyweight.slice().sort((x, y) => x.date < y.date ? -1 : 1);
      charts.push(new Chart(b, {
        type: 'line',
        data: { labels: list.map(x => dateIT(x.date)), datasets: [{ data: list.map(x => x.kg), borderColor: '#60a5fa', tension: .25, pointRadius: 3 }] },
        options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { maxTicksLimit: 6, maxRotation: 0 } } } }
      }));
    }
  }

  // ======================================================================
  // STRUMENTI
  // ======================================================================
  function viewTools() {
    const c = ui.calc;
    const ex = c.exId ? S.exercises[c.exId] : null;
    const load = num(c.load), reps = num(c.reps), rpe = num(c.rpe) || 10;
    let calcOut = '';
    if (load > 0 && reps > 0) {
      const body = ex && ex.bw ? bw() : 0;
      const total = load + body;
      const one = L.e1rm(total, reps, rpe);
      const rpes = c.half ? [10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6] : [10, 9, 8, 7, 6];
      const grid = L.rpeGrid(one, { step: num(c.step) || 2.5, rpes, offset: body });
      const reliable = L.isReliable(reps, rpe);
      calcOut = `
        <div class="sep"></div>
        <div class="row between"><div><small>1RM stimato${body ? ' (corpo + zavorra)' : ''}</small><div class="big-num">${fmt(one)} kg</div></div>
        <div style="text-align:right"><small>Epley ${fmt(L.epley(total, reps + (10 - rpe)))}<br>Brzycki ${fmt(L.brzycki(total, reps + (10 - rpe)))}</small></div></div>
        ${!reliable ? '<div class="hint warn">Oltre 12 ripetizioni a cedimento la stima diventa poco affidabile.</div>' : ''}
        ${body ? `<small>Peso corporeo ${fmt(body)} kg: nella griglia c'è già la zavorra da aggiungere.</small>` : ''}
        <div class="scroll-x" style="margin-top:8px"><table class="t">
          <tr><th class="l">Rip</th>${grid.rpes.map(r => `<th>@${fmt(r)}</th>`).join('')}</tr>
          ${grid.rows.map(row => `<tr><td class="l"><b>${row.reps}</b></td>${row.cells.map(cell => {
            const sel = c.sel && c.sel[0] === row.reps && c.sel[1] === cell.rpe;
            return `<td class="${!cell.reliable ? 'weak' : ''} ${sel ? 'hl' : ''}" data-act="calcSel" data-r="${row.reps}" data-p="${cell.rpe}">${body ? (cell.load >= 0 ? '+' : '') : ''}${fmt(cell.load)}</td>`;
          }).join('')}</tr>`).join('')}
        </table></div>
        <small>Tocca una casella per evidenziarla. In corsivo le stime meno affidabili (oltre 12 ripetizioni equivalenti a cedimento). Le tabelle RPE sono medie: confrontale con quello che fai davvero.</small>`;
    }
    const steps = [1, 2, 2.5, 5].map(s => `<option value="${s}" ${Number(c.step) === s ? 'selected' : ''}>${fmt(s)} kg</option>`).join('');
    const rpeSel = [10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6].map(r => `<option value="${r}" ${Number(c.rpe) === r ? 'selected' : ''}>${fmt(r)}</option>`).join('');

    // tabella %1RM
    const one = num(ui.pct1rm);
    const pctRows = Array.from({ length: 12 }, (_, i) => i + 1).map(r => {
      const p = L.pct1RM(r, 10);
      return `<tr><td class="l">${r}</td><td>${fmt(p * 100)}%</td><td>${fmt(1 / (1 + r / 30) * 100)}%</td>${one ? `<td><b>${fmt(L.roundTo(one * p, 2.5))}</b></td>` : ''}</tr>`;
    }).join('');

    // dischi
    const pl = ui.plate;
    const plLoad = num(pl.load);
    let plOut = '';
    if (plLoad > 0) {
      const res = L.plates(plLoad, num(pl.bar) || 0, S.settings.plates);
      plOut = `<div class="sep"></div>
        <div class="row wrap-row">${res.perSide.map(p => `<span class="badge accent" style="font-size:15px;padding:6px 10px">${fmt(p)}</span>`).join('') || '<span class="muted">Nessun disco</span>'}</div>
        <small>Per lato. Totale caricato: ${fmt(res.loaded)} kg${res.rest ? ' · mancano ' + fmt(res.rest) + ' kg (non caricabili con i dischi impostati)' : ''}</small>`;
    }
    const barOpts = [[20, 'Bilanciere 20'], [15, 'Bilanciere 15'], [10, 'Bilanciere 10'], [0, 'Solo dischi (multipower)']].map(([v, l]) => `<option value="${v}" ${Number(pl.bar) === v ? 'selected' : ''}>${l}</option>`).join('');

    // riscaldamento
    const w = ui.warm;
    const wl = num(w.load);
    let wOut = '';
    if (wl > 0) {
      const list = L.warmup(wl, { bar: num(w.bar) || 0, step: num(w.step) || 2.5, workReps: num(w.reps) || 5 });
      wOut = `<div class="sep"></div>${list.map(x => {
        const pp = L.plates(x.load, num(w.bar) || 0, S.settings.plates);
        return `<div class="row between" style="padding:6px 0;border-bottom:1px dashed var(--line)"><span>${fmt(x.load)} × ${x.reps}</span><small>${pp.perSide.length ? pp.perSide.map(v => fmt(v)).join(' + ') + ' per lato' : 'bilanciere'}</small></div>`;
      }).join('')}<div class="row between" style="padding:6px 0"><b>${fmt(wl)} × ${w.reps}</b><small>lavoro</small></div>`;
    }
    const wBarOpts = [[20, '20'], [15, '15'], [10, '10'], [0, '0 (solo dischi)']].map(([v, l]) => `<option value="${v}" ${Number(w.bar) === v ? 'selected' : ''}>${l}</option>`).join('');

    return `
      <h1>Strumenti</h1>
      <div class="card">
        <h3>Calcolatore RPE</h3>
        <small>Inserisci una serie fatta: carico, ripetizioni ed RPE (10 = a cedimento). Ottieni l'1RM stimato e il carico per ogni combinazione di ripetizioni e RPE.</small>
        <label class="f">Esercizio (facoltativo: serve per le trazioni con zavorra)</label>
        <select data-calc="exId">${exOptions(c.exId, true)}</select>
        <div class="grid3">
          <div><label class="f">${ex && ex.bw ? 'Zavorra' : 'Carico'}</label><input type="text" inputmode="decimal" data-calc="load" value="${esc(c.load)}"></div>
          <div><label class="f">Ripetizioni</label><input type="text" inputmode="numeric" data-calc="reps" value="${esc(c.reps)}"></div>
          <div><label class="f">RPE</label><select data-calc="rpe">${rpeSel}</select></div>
        </div>
        <div class="row" style="margin-top:8px"><div style="width:130px"><label class="f" style="margin-top:0">Arrotonda a</label><select data-calc="step">${steps}</select></div>
          <label class="switch grow" style="padding:18px 0 0 10px"><span><small>Mezzi punti di RPE</small></span><input type="checkbox" data-calc="half" ${c.half ? 'checked' : ''}></label></div>
        ${calcOut}
      </div>

      <div class="card">
        <h3>Tabella %1RM ↔ ripetizioni</h3>
        <small>Ripetizioni massime (RPE 10) con una certa % dell'1RM. Colonna RTS (usata dall'app) e confronto con Epley.</small>
        <div class="row" style="margin-top:8px"><label class="f grow" style="margin:0">Il tuo 1RM (facoltativo)</label><input type="text" inputmode="decimal" data-pct="1" value="${esc(ui.pct1rm)}" style="width:110px"></div>
        <table class="t" style="margin-top:8px"><tr><th class="l">Rip</th><th>RTS</th><th>Epley</th>${one ? '<th>Carico</th>' : ''}</tr>${pctRows}</table>
      </div>

      <div class="card">
        <h3>Calcolatore dischi</h3>
        <div class="grid2"><div><label class="f">Carico totale</label><input type="text" inputmode="decimal" data-plate="load" value="${esc(pl.load)}"></div>
        <div><label class="f">Bilanciere</label><select data-plate="bar">${barOpts}</select></div></div>
        ${plOut}
      </div>

      <div class="card">
        <h3>Riscaldamento</h3>
        <small>Serie di avvicinamento al carico di lavoro (circa 40-60-80-90%).</small>
        <div class="grid3"><div><label class="f">Carico di lavoro</label><input type="text" inputmode="decimal" data-warm="load" value="${esc(w.load)}"></div>
        <div><label class="f">Rip di lavoro</label><input type="text" inputmode="numeric" data-warm="reps" value="${esc(w.reps)}"></div>
        <div><label class="f">Bilanciere</label><select data-warm="bar">${wBarOpts}</select></div></div>
        ${wOut}
      </div>`;
  }

  // ======================================================================
  // ALTRO: impostazioni, import, backup
  // ======================================================================
  function viewMore() {
    const st = S.settings;
    const tgl = (key, label, sub) => `<label class="switch"><span>${label}${sub ? '<br><small>' + sub + '</small>' : ''}</span><input type="checkbox" data-setting="${key}" ${st[key] ? 'checked' : ''}></label>`;
    return `
      <h1>Altro</h1>
      <h2>Profilo</h2>
      <div class="card">
        <label class="f">Nome</label><input type="text" data-setting="name" value="${esc(st.name || '')}">
        <label class="f">Peso corporeo (kg)</label>
        <div class="row"><input type="text" inputmode="decimal" id="bwSetting" value="${st.bodyweight ? fmt(st.bodyweight, 2) : ''}"><button class="btn" data-act="saveBwSetting">Salva</button></div>
        <small>Serve per l'1RM di trazioni e dip. Salvandolo, la misura entra anche nel grafico del peso.</small>
      </div>

      <h2>Durante la seduta</h2>
      <div class="card">
        ${tgl('vibrate', 'Vibrazione a fine recupero', 'Funziona con lo schermo acceso')}
        ${tgl('wakeLock', 'Schermo sempre acceso durante la seduta', 'Consuma un po\' più batteria')}
        ${tgl('sound', 'Suono a fine recupero')}
        ${tgl('notify', 'Notifica se l\'app è in secondo piano', 'Non garantita: Android può sospendere la pagina')}
        <div class="grid2" style="margin-top:6px"><button class="btn small" data-act="testVibrate">Prova vibrazione</button><button class="btn small" data-act="testRest">Prova recupero 5 s</button></div>
      </div>

      <h2>Allenamento</h2>
      <div class="card">
        <label class="f">Recuperi predefiniti (secondi)</label>
        <div class="grid3">
          <div><small>Fondamentali</small><input type="text" inputmode="numeric" data-rest="fond" value="${st.rest.fond}"></div>
          <div><small>Multiarticolari</small><input type="text" inputmode="numeric" data-rest="multi" value="${st.rest.multi}"></div>
          <div><small>Isolamento</small><input type="text" inputmode="numeric" data-rest="iso" value="${st.rest.iso}"></div>
        </div>
        <label class="f">Dischi disponibili (kg, separati da virgola)</label>
        <input type="text" data-setting-list="plates" value="${st.plates.map(x => fmt(x, 2)).join(', ')}">
        <div class="grid2">
          <div><label class="f">Stallo dopo (sedute)</label><input type="text" inputmode="numeric" data-setting-num="stallThreshold" value="${st.stallThreshold}"></div>
          <div><label class="f">Serie/settimana per muscolo</label><input type="text" data-setting-range="setsRange" value="${st.setsRange.join('-')}"></div>
        </div>
      </div>

      <h2>Dati</h2>
      <div class="card stack">
        <button class="btn block" data-act="openWhatsApp">Importa sedute da WhatsApp</button>
        <button class="btn block" data-act="exportBackup">Esporta backup (JSON)</button>
        <button class="btn block" data-act="importBackup">Ripristina backup</button>
        <button class="btn block" data-act="exportCSV">Esporta per Excel (CSV)</button>
        <small>I dati stanno solo su questo telefono. Fai un backup ogni tanto: se cancelli i dati del browser o cambi telefono, è l'unico modo per recuperarli. Le GIF non sono incluse nel backup.</small>
      </div>

      <h2>Ricomincia</h2>
      <div class="card stack">
        <button class="btn danger block" data-act="resetEmpty">Cancella tutto e parti da zero</button>
      </div>
      <p class="muted" style="text-align:center;font-size:12px">Palestra ${VERSION} · ${DB.fallback ? 'archivio semplice' : 'archivio IndexedDB'}</p>`;
  }

  // ---------- WhatsApp ----------
  function whatsAppModal() {
    const p = program();
    openModal(`<div class="sheet-head"><h2>Importa da WhatsApp</h2><button class="btn icon small" data-act="closeModal">✕</button></div>
      <p class="muted">Incolla il messaggio della seduta, una riga per esercizio: <b>Esercizio carico: rip-rip-rip</b>, con eventuali serie a carico diverso dopo un <b>+</b>. Esempio: <i>Squat 120: 4-4 + 130: 1</i></p>
      <textarea id="waText" placeholder="Panca 90: 4-4-4&#10;Trazioni neutre +20: 5-5-5"></textarea>
      <div class="grid2"><div><label class="f">Data</label><input type="date" id="waDate" value="${L.todayISO()}"></div>
      <div><label class="f">Giorno della scheda</label><select id="waDay"><option value="">Seduta libera</option>${p ? p.days.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('') : ''}</select></div></div>
      <button class="btn primary block" data-act="waParse" style="margin-top:12px">Leggi</button>
      <div id="waPreview"></div>`);
  }
  let waParsed = null;
  function waPreview() {
    const txt = $('#waText').value;
    waParsed = L.parseWhatsApp(txt, S.exercises);
    if (waParsed.date) $('#waDate').value = waParsed.date;
    const out = waParsed.items.map((it, k) => `<div class="card tight">
      <small>${esc(it.raw)}</small>
      <select data-wa="${k}">${'<option value="">— Salta —</option>' + exOptions(it.match ? it.match.id : '', false)}</select>
      <div style="margin-top:4px">${esc(setsString(it.match ? S.exercises[it.match.id] : null, it.sets))}${it.match ? '' : ' <span class="badge warn">da abbinare</span>'}</div></div>`).join('');
    $('#waPreview').innerHTML = waParsed.items.length ? `<h2>Anteprima (${waParsed.items.length})</h2>${out}<button class="btn ok block" data-act="waSave">Salva seduta</button>`
      : '<div class="hint warn" style="margin-top:10px">Non ho riconosciuto nessuna riga. Controlla il formato.</div>';
    waParsed.items.forEach((it, k) => { const s = $(`[data-wa="${k}"]`); if (s) s.value = it.match ? it.match.id : ''; });
  }
  function waSave() {
    const entries = [];
    waParsed.items.forEach((it, k) => {
      const id = $(`[data-wa="${k}"]`).value;
      if (!id) return;
      entries.push({ exId: id, sets: it.sets.map(s => ({ load: s.load, reps: s.reps, rpe: null })), note: '' });
    });
    if (!entries.length) return toast('Nessun esercizio abbinato');
    const dayId = $('#waDay').value || null;
    const date = $('#waDate').value || L.todayISO();
    S.sessions.push({ id: D.uid(), date, dayId, week: dayId ? S.block.currentWeek : null, imported: false, entries, notes: 'Importata da WhatsApp' });
    S.sessions.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    save(); closeModal(); render(); toast('Seduta importata');
  }

  // ---------- Modifica sedute passate ----------
  function sessionsListModal() {
    const list = S.sessions.slice().reverse();
    openModal(`<div class="sheet-head"><h2>Tutte le sedute</h2><button class="btn icon small" data-act="closeModal">✕</button></div>
      ${list.map(sessionRow).join('') || '<div class="empty">Nessuna seduta</div>'}`);
  }
  function editSessionModal(id) {
    const s = S.sessions.find(x => x.id === id); if (!s) return;
    const p = program();
    const setsTxt = e => {
      const ex = S.exercises[e.exId];
      return e.sets.map(x => ex && ex.loadType === 'reps' && !x.load ? String(x.reps) : fmt(x.load, 2) + 'x' + x.reps + (x.rpe ? '@' + fmt(x.rpe) : '')).join(', ');
    };
    openModal(`<div class="sheet-head"><h2>${esc(sessionTitle(s))}</h2><button class="btn icon small" data-act="closeModal">✕</button></div>
      <div class="grid2"><div><label class="f">Data</label><input type="date" id="esDate" value="${s.date}"></div>
      <div><label class="f">Giorno</label><select id="esDay"><option value="">${s.imported ? 'Storico' : 'Seduta libera'}</option>${p ? p.days.map(d => `<option value="${d.id}" ${d.id === s.dayId ? 'selected' : ''}>${esc(d.name)}</option>`).join('') : ''}</select></div></div>
      <label class="f">Serie: carico x rip @RPE, separate da virgole (es. 85x5, 85x5@8)</label>
      ${s.entries.map((e, k) => `<div class="card tight"><b>${esc(exName(e.exId))}</b>
        <input type="text" id="es${k}" value="${esc(setsTxt(e))}" style="margin-top:6px"></div>`).join('')}
      ${s.notes ? `<small>${esc(s.notes)}</small>` : ''}
      <div class="grid2" style="margin-top:14px"><button class="btn danger" data-act="deleteSession" data-id="${s.id}">Elimina seduta</button>
      <button class="btn primary" data-act="saveSession" data-id="${s.id}">Salva</button></div>`);
  }
  function parseSetsText(txt) {
    return String(txt).split(',').map(t => t.trim()).filter(Boolean).map(t => {
      const m = t.match(/^(\+?[\d.,]+)\s*[x×]\s*(\d+)(?:\s*@\s*([\d.,]+))?$/i);
      if (m) return { load: num(m[1].replace('+', '')), reps: Number(m[2]), rpe: m[3] ? num(m[3]) : null };
      const r = t.match(/^(\d+)(?:\s*@\s*([\d.,]+))?$/);
      if (r) return { load: 0, reps: Number(r[1]), rpe: r[2] ? num(r[2]) : null };
      return null;
    }).filter(Boolean);
  }

  // ---------- Backup ----------
  function download(name, text, type) {
    const blob = new Blob([text], { type: type || 'application/json' });
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
      navigator.share({ files: [file], title: name }).catch(() => fallback());
    } else fallback();
    function fallback() {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
  }
  function exportBackup() {
    const data = Object.assign({}, S, { exportedAt: new Date().toISOString(), app: 'palestra', version: VERSION });
    download('palestra-backup-' + L.todayISO() + '.json', JSON.stringify(data, null, 1));
  }
  function exportCSV() {
    const rows = [['data', 'giorno', 'settimana', 'esercizio', 'serie', 'carico', 'unita', 'ripetizioni', 'rpe', 'storico']];
    for (const s of S.sessions) {
      for (const e of s.entries) {
        const ex = S.exercises[e.exId];
        e.sets.forEach((x, k) => rows.push([s.date, sessionTitle(s), s.week || '', exName(e.exId), k + 1, String(x.load).replace('.', ','), unitOf(ex), x.reps, x.rpe == null ? '' : String(x.rpe).replace('.', ','), s.imported ? 'si' : '']));
      }
    }
    const csv = rows.map(r => r.map(v => /[;"\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(';')).join('\n');
    download('palestra-' + L.todayISO() + '.csv', '﻿' + csv, 'text/csv');
  }
  function pickFile(accept) {
    return new Promise(res => {
      const inp = $('#fileInput');
      inp.value = ''; inp.accept = accept || '';
      inp.onchange = () => res(inp.files[0] || null);
      inp.click();
    });
  }
  async function importBackup() {
    const f = await pickFile('application/json,.json');
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data.exercises || !data.sessions || !data.programs) throw new Error('file non valido');
      delete data.exportedAt; delete data.app; delete data.version;
      if (S && !(await confirmBox('Il backup sostituisce tutti i dati attuali. Continuare?', 'Ripristina'))) return;
      startApp(data);
      toast('Backup ripristinato');
    } catch (e) { toast('Impossibile leggere il file: ' + e.message, 3500); }
  }

  // ---------- GIF / video ----------
  async function mediaUrlFor(exId) {
    if (mediaUrls[exId]) return mediaUrls[exId];
    try {
      const m = await DB.get('media', exId);
      if (m && m.blob) { mediaUrls[exId] = { url: URL.createObjectURL(m.blob), type: m.type }; return mediaUrls[exId]; }
    } catch (e) {}
    return null;
  }
  async function showMedia(exId) {
    const ex = S.exercises[exId];
    const m = await mediaUrlFor(exId);
    let body = '';
    if (m) body = m.type && m.type.startsWith('video') ? `<video class="media" src="${m.url}" autoplay loop muted playsinline></video>` : `<img class="media" src="${m.url}" alt="">`;
    else body = `<div class="empty">Nessuna GIF per questo esercizio.<br>Caricane una dalla galleria: resta solo su questo telefono.</div>`;
    openModal(`<div class="sheet-head"><h2>${esc(ex.name)}</h2><button class="btn icon small" data-act="closeModal">✕</button></div>
      ${body}
      ${ex.mediaUrl ? `<a class="btn block" href="${esc(ex.mediaUrl)}" target="_blank" rel="noopener" style="margin-top:10px;text-decoration:none">Apri il video collegato</a>` : ''}
      <div class="grid2" style="margin-top:10px">
        <button class="btn primary" data-act="uploadMedia" data-ex="${exId}">${m ? 'Cambia' : 'Carica'} GIF o video</button>
        ${m ? `<button class="btn danger" data-act="deleteMedia" data-ex="${exId}">Rimuovi</button>` : `<button class="btn" data-act="editExercise" data-id="${exId}">Modifica esercizio</button>`}
      </div>`);
  }
  async function uploadMedia(exId) {
    const f = await pickFile('image/*,video/*');
    if (!f) return;
    if (f.size > 25 * 1024 * 1024) return toast('File troppo grande (massimo 25 MB)');
    await DB.put('media', exId, { blob: f, type: f.type, name: f.name });
    if (mediaUrls[exId]) { URL.revokeObjectURL(mediaUrls[exId].url); delete mediaUrls[exId]; }
    showMedia(exId);
    toast('Salvata');
  }

  // ======================================================================
  // Modali
  // ======================================================================
  function openModal(html, full) {
    $('#modalInner').innerHTML = html;
    $('#modal .sheet').classList.toggle('full', !!full);
    $('#modal').classList.add('show');
    $('#modal .sheet').scrollTop = 0;
  }
  function closeModal() {
    $('#modal').classList.remove('show');
    $('#modalInner').innerHTML = '';
    if (metro) { clearTimeout(metro.raf); metro = null; }
  }
  let confirmResolve = null;
  function confirmBox(text, okLabel) {
    return new Promise(res => {
      confirmResolve = res;
      openModal(`<p style="font-size:16px">${esc(text)}</p>
        <div class="grid2"><button class="btn" data-act="confirmNo">Annulla</button><button class="btn primary" data-act="confirmYes">${esc(okLabel || 'OK')}</button></div>`);
    });
  }
  function pickExerciseModal(title, onPick) {
    pickExerciseModal.cb = onPick;
    openModal(`<div class="sheet-head"><h2>${esc(title)}</h2><button class="btn icon small" data-act="closeModal">✕</button></div>
      <input type="text" id="exSearch" placeholder="Cerca..." autocomplete="off">
      <div id="exPickList">${exPickList('')}</div>
      <button class="btn block" data-act="newExercise" style="margin-top:10px">+ Nuovo esercizio</button>`);
  }
  function exPickList(q) {
    const n = L.normalize(q);
    return exList().filter(e => !n || L.normalize(e.name + ' ' + (e.aliases || []).join(' ')).includes(n))
      .map(e => `<div class="list-item" data-act="pickEx" data-id="${e.id}" style="cursor:pointer"><div class="grow">${esc(e.name)}<br><small>${esc((e.primary || []).join(', '))}</small></div></div>`).join('');
  }

  // ======================================================================
  // Azioni (click)
  // ======================================================================
  const A = {
    tab(el) { ui.tab = el.dataset.tab; ui.sessionMenu = null; renderNav(); render(); window.scrollTo(0, 0); },
    closeModal() { closeModal(); },
    confirmYes() { const r = confirmResolve; confirmResolve = null; closeModal(); r && r(true); },
    confirmNo() { const r = confirmResolve; confirmResolve = null; closeModal(); r && r(false); },

    welcomeEmpty() {
      openModal(`<div class="sheet-head"><h2>Benvenuto/a</h2></div>
        <label class="f">Nome</label><input type="text" id="wName">
        <label class="f">Peso corporeo (kg, facoltativo)</label><input type="text" inputmode="decimal" id="wBw">
        <p class="muted">Partirai con la libreria degli esercizi e una scheda vuota da riempire nella sezione Scheda.</p>
        <button class="btn primary block" data-act="welcomeEmptyGo">Inizia</button>`);
    },
    welcomeEmptyGo() {
      const st = D.emptyState($('#wName').value.trim());
      const b = num($('#wBw').value);
      if (b) { st.settings.bodyweight = b; st.bodyweight.push({ date: L.todayISO(), kg: b }); }
      closeModal(); startApp(st); ui.tab = 'scheda'; ui.schedaEdit = true; renderNav(); render();
    },

    // allenamento
    async startDay(el) {
      const id = el.dataset.day;
      if (id && dayDone(id, S.block.currentWeek) && !(await confirmBox('Questo giorno risulta già fatto in questa settimana. Iniziarlo di nuovo?', 'Inizia'))) return;
      startSession(id);
    },
    toggleSet(el) { toggleSet(+el.dataset.e, +el.dataset.s); },
    stepSet(el) {
      const e = S.active.entries[+el.dataset.e]; const s = e.sets[+el.dataset.s];
      const ex = S.exercises[e.exId]; const f = el.dataset.f; const d = +el.dataset.d;
      if (f === 'reps') s.reps = Math.max(0, (num(s.reps) || 0) + d);
      else s.load = Math.max(0, L.roundTo((num(s.load) || 0) + d * (ex.step || 2.5), 0.01));
      save(); renderKeepScroll();
    },
    addSet(el) {
      const e = S.active.entries[+el.dataset.e];
      const last = e.sets[e.sets.length - 1] || { load: '', reps: '' };
      e.sets.push({ load: last.load, reps: last.reps, rpe: '', done: false });
      save(); renderKeepScroll();
    },
    delSet(el) { const e = S.active.entries[+el.dataset.e]; e.sets.pop(); save(); renderKeepScroll(); },
    sessionMenu(el) { const i = +el.dataset.e; ui.sessionMenu = ui.sessionMenu === i ? null : i; renderKeepScroll(); },
    toggleWarm(el) { const i = +el.dataset.e; ui.warmOpen[i] = !ui.warmOpen[i]; renderKeepScroll(); },
    moveEx(el) {
      const i = +el.dataset.e, d = +el.dataset.d, arr = S.active.entries, j = i + d;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]]; ui.sessionMenu = j; ui.warmOpen = {}; save(); renderKeepScroll();
    },
    async removeEx(el) {
      if (!(await confirmBox('Togliere questo esercizio dalla seduta di oggi?', 'Togli'))) return;
      S.active.entries.splice(+el.dataset.e, 1); ui.sessionMenu = null; ui.warmOpen = {}; save(); renderKeepScroll();
    },
    replaceEx(el) {
      const i = +el.dataset.e;
      pickExerciseModal('Sostituisci con', id => {
        const e = S.active.entries[i]; e.exId = id; e.target = e.target ? Object.assign({}, e.target, { load: null }) : null;
        closeModal(); ui.sessionMenu = null; save(); renderKeepScroll();
      });
    },
    addExToSession() {
      pickExerciseModal('Aggiungi esercizio', id => {
        S.active.entries.push(makeEntry(id, null, null)); closeModal(); save(); render();
        setTimeout(() => { const c = $('#ex-' + (S.active.entries.length - 1)); c && c.scrollIntoView({ behavior: 'smooth' }); }, 50);
      });
    },
    pickEx(el) { const cb = pickExerciseModal.cb; pickExerciseModal.cb = null; cb && cb(el.dataset.id); },
    sessionDate() {
      openModal(`<div class="sheet-head"><h2>Data della seduta</h2><button class="btn icon small" data-act="closeModal">✕</button></div>
        <input type="date" id="sdDate" value="${S.active.date}"><button class="btn primary block" data-act="sessionDateSave" style="margin-top:10px">Salva</button>`);
    },
    sessionDateSave() { S.active.date = $('#sdDate').value || S.active.date; save(); closeModal(); render(); },
    finishSession() { finishSession(); },
    async discardSession() { if (await confirmBox('Annullare la seduta? Le serie segnate non verranno salvate.', 'Annulla seduta')) discardSession(); },
    startRestManual(el) { const e = S.active.entries[+el.dataset.e]; const ex = S.exercises[e.exId]; unlockAudio(); startRest(restFor(ex), ex.name); },
    restAdd(el) { if (!rest) return; if (rest.fired) { rest = null; updateTimerBar(); return; } rest.end += (+el.dataset.d) * 1000; rest.total = Math.max(1, rest.total + (+el.dataset.d)); updateTimerBar(); },
    restStop() { rest = null; updateTimerBar(); },
    nextWeek() { const p = program(); S.block.currentWeek = Math.min(p.weeks, S.block.currentWeek + 1); save(); closeModal(); render(); toast('Ora sei in ' + weekLabel(p, S.block.currentWeek)); },
    allSessions() { sessionsListModal(); },
    editSession(el) { editSessionModal(el.dataset.id); },
    saveSession(el) {
      const s = S.sessions.find(x => x.id === el.dataset.id);
      s.date = $('#esDate').value || s.date;
      const day = $('#esDay').value; s.dayId = day || null;
      if (day && !s.week) s.week = S.block.currentWeek;
      s.entries.forEach((e, k) => { e.sets = parseSetsText($('#es' + k).value); });
      s.entries = s.entries.filter(e => e.sets.length);
      S.sessions.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
      save(); closeModal(); render(); toast('Seduta aggiornata');
    },
    async deleteSession(el) {
      if (!(await confirmBox('Eliminare definitivamente questa seduta?', 'Elimina'))) return;
      S.sessions = S.sessions.filter(x => x.id !== el.dataset.id); save(); render(); toast('Seduta eliminata');
    },

    // metronomo
    openMetro(el) { openMetro(el.dataset.ex, !!el.dataset.custom); },
    metroCustomGo(el) {
      const ex = S.exercises[el.dataset.ex];
      const phases = tempoFromString($('#metroTempo').value);
      if (!phases.length) return toast('Tempo non valido');
      if ($('#metroSave').checked) { ex.tempo = phases; save(); }
      startMetro(ex, phases);
    },
    metroToggle() {
      if (!metro) return;
      if (metro.running) { metro.running = false; clearTimeout(metro.raf); $('#mBtn').textContent = 'Riprendi'; return; }
      metro.running = true; $('#mBtn').textContent = 'Pausa';
      if (metro.countdown > 0) metro.phaseEnd = Date.now() + 3000; else metro.phaseEnd = Date.now() + metro.phases[metro.idx].sec * 1000;
      metroTick();
    },
    metroStop() { closeModal(); },

    // media
    showMedia(el) { showMedia(el.dataset.ex); },
    uploadMedia(el) { uploadMedia(el.dataset.ex); },
    async deleteMedia(el) {
      const id = el.dataset.ex;
      await DB.del('media', id);
      if (mediaUrls[id]) { URL.revokeObjectURL(mediaUrls[id].url); delete mediaUrls[id]; }
      showMedia(id);
    },

    // scheda
    setWeek(el) { S.block.currentWeek = +el.value; save(); render(); },
    schedaWeek(el) { ui.schedaWeek = +el.dataset.w; render(); },
    toggleSchedaEdit() { ui.schedaEdit = !ui.schedaEdit; render(); },
    pickProgram(el) { S.block.programId = el.value; S.block.currentWeek = 1; save(); render(); },
    editItem(el) { editItemModal(+el.dataset.d, +el.dataset.i); },
    moveItem(el) {
      const d = program().days[+el.dataset.d]; const i = +el.dataset.i; const j = i + (+el.dataset.dir);
      if (j < 0 || j >= d.items.length) return;
      [d.items[i], d.items[j]] = [d.items[j], d.items[i]]; save(); render();
    },
    copyWeek1(el) {
      const n = +el.dataset.n;
      for (let k = 1; k < n; k++) { ['s', 'r', 'l', 'n'].forEach(f => { $('#w' + k + f).value = $('#w0' + f).value; }); }
    },
    saveItem(el) {
      const p = program(); const d = p.days[+el.dataset.d]; const it = d.items[+el.dataset.i];
      it.exId = $('#itEx').value; it.rpe = $('#itRpe').value.trim(); it.note = $('#itNote').value.trim();
      it.weeks = Array.from({ length: p.weeks }, (_, k) => ({
        sets: num($('#w' + k + 's').value) || 1, reps: num($('#w' + k + 'r').value), load: num($('#w' + k + 'l').value), note: $('#w' + k + 'n').value.trim()
      }));
      save(); closeModal(); render();
    },
    async deleteItem(el) {
      if (!(await confirmBox('Togliere l\'esercizio da questo giorno?', 'Togli'))) return;
      program().days[+el.dataset.d].items.splice(+el.dataset.i, 1); save(); render();
    },
    addItem(el) {
      const di = +el.dataset.d;
      pickExerciseModal('Aggiungi al giorno', id => {
        const p = program();
        const ex = S.exercises[id];
        const reps = ex.type === 'fond' ? 5 : ex.type === 'multi' ? 8 : 12;
        p.days[di].items.push({ exId: id, rpe: ex.type === 'fond' ? '6-8' : ex.type === 'multi' ? '7-9' : '9-10', note: '',
          weeks: Array.from({ length: p.weeks }, () => ({ sets: 3, reps, load: null, note: '' })) });
        save(); closeModal(); render();
        editItemModal(di, p.days[di].items.length - 1);
      });
    },
    editDay(el) { editDayModal(+el.dataset.d); },
    saveDay(el) { const d = program().days[+el.dataset.d]; d.name = $('#dayName').value.trim() || d.name; d.kind = $('#dayKind').value.trim(); save(); closeModal(); render(); },
    moveDay(el) {
      const days = program().days; const i = +el.dataset.d; const j = i + (+el.dataset.dir);
      if (j < 0) return; [days[i], days[j]] = [days[j], days[i]]; save(); closeModal(); render();
    },
    async deleteDay(el) {
      if (!(await confirmBox('Eliminare questo giorno dalla scheda? Le sedute già fatte restano nello storico.', 'Elimina'))) return;
      program().days.splice(+el.dataset.d, 1); save(); render();
    },
    addDay() { const p = program(); p.days.push({ id: D.uid(), name: 'Giorno ' + String.fromCharCode(65 + p.days.length), kind: '', items: [] }); save(); render(); editDayModal(p.days.length - 1); },
    editProgram() { editProgramModal(); },
    saveProgram() {
      const p = program();
      p.name = $('#pName').value.trim() || p.name;
      const w = Math.max(1, Math.min(16, num($('#pWeeks').value) || p.weeks));
      if (w !== p.weeks) {
        p.days.forEach(d => d.items.forEach(it => {
          while (it.weeks.length < w) it.weeks.push(Object.assign({}, it.weeks[it.weeks.length - 1] || { sets: 3, reps: 10, load: null, note: '' }));
          it.weeks.length = w;
        }));
        p.weeks = w;
      }
      p.deloadWeek = num($('#pDeload').value) || null;
      S.block.startDate = $('#pStart').value || null;
      if (S.block.currentWeek > p.weeks) S.block.currentWeek = p.weeks;
      save(); closeModal(); render();
    },
    async deleteProgram() {
      if (!(await confirmBox('Eliminare questa scheda? Le sedute restano nello storico.', 'Elimina'))) return;
      const p = program(); S.programs = S.programs.filter(x => x !== p); S.block.programId = S.programs[0].id; S.block.currentWeek = 1; save(); render();
    },
    newProgram() {
      const p = { id: D.uid(), name: 'Nuova scheda', weeks: 4, deloadWeek: null, days: [{ id: D.uid(), name: 'Giorno A', kind: '', items: [] }] };
      S.programs.push(p); S.block = { programId: p.id, startDate: L.todayISO(), currentWeek: 1 };
      ui.schedaEdit = true; save(); render(); editProgramModal();
    },
    exportProgram() {
      const p = program();
      const ids = new Set(p.days.flatMap(d => d.items.map(i => i.exId)));
      const exercises = {}; ids.forEach(id => { if (S.exercises[id]) exercises[id] = S.exercises[id]; });
      download('scheda-' + L.normalize(p.name).replace(/ /g, '-') + '.json', JSON.stringify({ app: 'palestra-scheda', program: p, exercises }, null, 1));
    },
    async importProgram() {
      const f = await pickFile('application/json,.json'); if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!data.program || !data.program.days) throw new Error('non è una scheda');
        Object.entries(data.exercises || {}).forEach(([id, ex]) => { if (!S.exercises[id]) S.exercises[id] = ex; });
        const p = data.program; p.id = D.uid();
        S.programs.push(p); S.block = { programId: p.id, startDate: L.todayISO(), currentWeek: 1 };
        save(); render(); toast('Scheda importata');
      } catch (e) { toast('File non valido: ' + e.message, 3500); }
    },
    library() {
      openModal(`<div class="sheet-head"><h2>Libreria esercizi</h2><button class="btn icon small" data-act="closeModal">✕</button></div>
        ${exList().map(e => `<div class="list-item" data-act="editExercise" data-id="${e.id}" style="cursor:pointer"><div class="grow">${esc(e.name)}<br>
        <small>${esc((e.primary || []).join(', '))} · ${{ fond: 'fondamentale', multi: 'multiarticolare', iso: 'isolamento' }[e.type]}</small></div><span class="muted">›</span></div>`).join('')}`);
    },
    newExercise() { exerciseModal(null); },
    editExercise(el) { exerciseModal(el.dataset.id); },
    toggleChip(el) { el.classList.toggle('on'); },
    saveExercise(el) {
      const id = el.dataset.id;
      const name = $('#exName').value.trim();
      if (!name) return toast('Serve un nome');
      const newId = id || (L.normalize(name).replace(/ /g, '_').slice(0, 24) + '_' + D.uid().slice(0, 4));
      const prev = S.exercises[newId] || {};
      const bar = $('#exBar').value;
      S.exercises[newId] = Object.assign(prev, {
        id: newId, name,
        aliases: $('#exAliases').value.split(',').map(x => x.trim()).filter(Boolean),
        primary: $$('#chips-primary .chip.on').map(c => c.dataset.v),
        secondary: $$('#chips-secondary .chip.on').map(c => c.dataset.v),
        type: $('#exType').value, equip: $('#exEquip').value, loadType: $('#exLoadType').value, unit: $('#exUnit').value,
        step: num($('#exStep').value) || 2.5, rest: num($('#exRest').value) || null,
        bar: bar === '' ? null : Number(bar),
        tempo: $('#exTempo').value.trim() ? tempoFromString($('#exTempo').value) : null,
        bw: $('#exBw').checked, validFrom: $('#exValid').value || null,
        mediaUrl: $('#exUrl').value.trim(), notes: $('#exNotes').value.trim()
      });
      save(); closeModal(); render(); toast('Esercizio salvato');
    },
    async deleteExercise(el) {
      const id = el.dataset.id;
      const used = S.sessions.some(s => s.entries.some(e => e.exId === id)) || S.programs.some(p => p.days.some(d => d.items.some(i => i.exId === id)));
      if (used) return toast('È usato in una scheda o nello storico: non si può eliminare', 3000);
      if (!(await confirmBox('Eliminare l\'esercizio?', 'Elimina'))) return;
      delete S.exercises[id]; save(); render();
    },

    // progressi
    pickProgEx(el) { ui.progEx = el.value; render(); },
    progMetric(el) { ui.progMetric = el.dataset.m; render(); },
    progImported(el) { ui.progImported = el.checked; render(); },
    muscleWeek(el) { ui.muscleOffset = Math.min(0, ui.muscleOffset + (+el.dataset.d)); render(); },
    addBw() {
      const kg = num($('#bwInput').value); const date = $('#bwDate').value || L.todayISO();
      if (!kg) return toast('Inserisci il peso');
      S.bodyweight = S.bodyweight.filter(b => b.date !== date); S.bodyweight.push({ date, kg });
      S.bodyweight.sort((a, b) => a.date < b.date ? -1 : 1);
      if (date >= L.todayISO()) S.settings.bodyweight = kg;
      save(); render();
    },
    delBw(el) { S.bodyweight = S.bodyweight.filter(b => b.date !== el.dataset.date); save(); render(); },

    // strumenti
    calcSel(el) { const r = +el.dataset.r, p = +el.dataset.p; ui.calc.sel = ui.calc.sel && ui.calc.sel[0] === r && ui.calc.sel[1] === p ? null : [r, p]; renderKeepScroll(); },

    // altro
    saveBwSetting() {
      const kg = num($('#bwSetting').value);
      S.settings.bodyweight = kg;
      if (kg) { const d = L.todayISO(); S.bodyweight = S.bodyweight.filter(b => b.date !== d); S.bodyweight.push({ date: d, kg }); }
      save(); toast('Peso salvato');
    },
    testVibrate() { if (navigator.vibrate) { navigator.vibrate([350, 150, 350, 150, 700]); toast('Vibrazione inviata'); } else toast('Questo browser non supporta la vibrazione'); },
    testRest() { unlockAudio(); if (!S.active) toast('Il timer si vede durante una seduta: senti solo vibrazione e suono'); startRest(5, 'Prova'); },
    openWhatsApp() { whatsAppModal(); },
    waParse() { waPreview(); },
    waSave() { waSave(); },
    exportBackup() { exportBackup(); },
    importBackup() { importBackup(); },
    exportCSV() { exportCSV(); },
    async resetEmpty() {
      if (!(await confirmBox('Cancellare scheda, storico e impostazioni? Fai prima un backup se ti servono.', 'Cancella tutto'))) return;
      const st = D.emptyState(''); startApp(st); ui.tab = 'more'; renderNav(); render();
    }
  };

  document.addEventListener('click', ev => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    const fn = A[el.dataset.act];
    if (!fn) return;
    if (el.tagName === 'SELECT' || (el.tagName === 'INPUT' && el.type === 'checkbox')) return; // gestiti su change
    ev.preventDefault();
    fn(el, ev);
  });

  document.addEventListener('change', ev => {
    const el = ev.target;
    if (el.dataset.act && A[el.dataset.act] && (el.tagName === 'SELECT' || el.type === 'checkbox')) return A[el.dataset.act](el, ev);
    if (el.dataset.set) return onSetInput(el, true);
    if (el.dataset.setting) {
      const k = el.dataset.setting;
      S.settings[k] = el.type === 'checkbox' ? el.checked : el.value;
      if (k === 'notify' && el.checked && 'Notification' in window && Notification.permission !== 'granted') {
        Notification.requestPermission().then(p => { if (p !== 'granted') { S.settings.notify = false; el.checked = false; toast('Permesso notifiche negato'); save(); } });
      }
      if (k === 'wakeLock') { if (el.checked) acquireWakeLock(); else releaseWakeLock(); }
      return save();
    }
    if (el.dataset.settingNum) { S.settings[el.dataset.settingNum] = num(el.value) || S.settings[el.dataset.settingNum]; return save(); }
    if (el.dataset.settingList) {
      const list = el.value.split(/[,;\s]+/).map(num).filter(x => x > 0);
      if (list.length) S.settings[el.dataset.settingList] = list.sort((a, b) => b - a);
      return save();
    }
    if (el.dataset.settingRange) {
      const m = el.value.match(/(\d+)\D+(\d+)/);
      if (m) S.settings[el.dataset.settingRange] = [Number(m[1]), Number(m[2])];
      return save();
    }
    if (el.dataset.rest) { S.settings.rest[el.dataset.rest] = num(el.value) || S.settings.rest[el.dataset.rest]; return save(); }
    if (el.dataset.calc) {
      const k = el.dataset.calc;
      ui.calc[k] = el.type === 'checkbox' ? el.checked : el.value;
      ui.calc.sel = null;
      if (k === 'exId') { const ex = S.exercises[el.value]; if (ex) ui.calc.step = ex.step >= 5 ? 5 : 2.5; }
      return renderKeepScroll();
    }
    if (el.dataset.plate) { ui.plate[el.dataset.plate] = el.value; return renderKeepScroll(); }
    if (el.dataset.warm) { ui.warm[el.dataset.warm] = el.value; return renderKeepScroll(); }
    if (el.dataset.pct) { ui.pct1rm = el.value; return renderKeepScroll(); }
    if (el.dataset.bindActive) { S.active[el.dataset.bindActive] = el.value; return save(); }
  });

  document.addEventListener('input', ev => {
    const el = ev.target;
    if (el.dataset.set) onSetInput(el, false);
    if (el.dataset.bindActive && S.active) { S.active[el.dataset.bindActive] = el.value; save(); }
    if (el.id === 'exSearch') $('#exPickList').innerHTML = exPickList(el.value);
  });

  function onSetInput(el, commit) {
    if (!S.active) return;
    const [i, j, f] = el.dataset.set.split(':');
    const s = S.active.entries[+i] && S.active.entries[+i].sets[+j];
    if (!s) return;
    const v = el.value.trim();
    s[f] = f === 'rpe' ? v : (v === '' ? '' : (num(v) == null ? s[f] : num(v)));
    save();
    if (commit && f === 'rpe') renderKeepScroll();
  }

  init();
})();
