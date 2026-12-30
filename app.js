/*
 * app.js — interfaccia della web app Palestra.
 * I calcoli stanno in logic.js, i dati iniziali in data.js.
 */
(function () {
  'use strict';
  const L = window.Logic, D = window.Data;
  const VERSION = '1.12.0';
  const NAT = window.Native && window.Native.isNative ? window.Native : null;
  let dlBusy = false, dlPct = -1, waitInstallPerm = false;
  const fmt = L.fmt;

  let S = null;                 // stato dell'app (salvato in IndexedDB)
  const ui = {
    tab: 'train',
    progEx: null, progMetric: 'e1rm', progImported: true, muscleOffset: 0,
    schedaWeek: null, schedaEdit: false,
    calc: { load: '', reps: '', rpe: 10, step: 2.5, exId: '', half: false, sel: null },
    pct1rm: '', plate: { load: '', bar: 20 }, warm: { load: '', reps: 5, bar: 20, step: 5 },
    sessionMenu: null, sessOpen: null, warmOpen: {}, noteOpen: {}, preview: null, previewOpen: null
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
  /** "23×5 + 17×8×2" per le serie con carichi diversi */
  function planText(ex, plan) {
    const g = [];
    for (const p of plan) { const l = g[g.length - 1]; if (l && l.load === p.load && l.reps === p.reps) l.n++; else g.push({ load: p.load, reps: p.reps, n: 1 }); }
    return g.map(x => (x.n > 1 ? x.n + '×' : '') + (x.reps || '?') + ' @ ' + loadLabel(ex, x.load)).join(' + ');
  }
  function targetString(ex, t, it) {
    if (!t) return '';
    let s;
    if (t.plan && t.plan.length) s = '<b>' + esc(planText(ex, t.plan)) + '</b>';
    else {
      s = '<b>' + t.sets + '×' + (t.reps || '?') + '</b>';
      if (ex.loadType !== 'reps' || t.load) s += t.load != null ? ' @ <b>' + loadLabel(ex, t.load) + '</b>' : '';
    }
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
  /** Esercizi previsti in quella settimana: una settimana con skip: true non li propone (es. esercizi che entrano più avanti). */
  function weekItems(d, wk) { return d.items.filter(it => { const t = it.weeks[wk - 1] || it.weeks[it.weeks.length - 1]; return !(t && t.skip); }); }
  function dayDone(dayId, week) { return S.sessions.some(s => !s.imported && s.dayId === dayId && s.week === week); }
  function nextDayId() {
    const p = program(); if (!p) return null;
    const d = p.days.find(d => !dayDone(d.id, S.block.currentWeek));
    return d ? d.id : null;
  }
  function weekLabel(p, w) { return 'Settimana ' + w + (p.deloadWeek === w ? ' (scarico)' : ''); }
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
  function animBox(exId, small) {
    const ex = S.exercises[exId];
    if (!window.Anim || !Anim.has(exId, ex && ex.anim)) return '';
    return `<div class="anim-box ${small === 'mini' ? 'mini' : small ? 'small' : ''}" data-anim="${esc(exId)}"></div>${small === 'mini' ? '' : viewChips()}`;
  }
  /** Vista delle animazioni: in prospettiva (predefinita) o di lato. La scelta vale per tutti gli esercizi. */
  const animView = () => S && S.settings && S.settings.animView === 'side' ? 'side' : 'persp';
  function viewChips() { return `<div class="chips anim-view">${[['persp', 'Prospettiva'], ['side', 'Disegno piano']].map(([v, l]) => `<button class="chip ${animView() === v ? 'on' : ''}" data-act="animView" data-v="${v}">${l}</button>`).join('')}</div>`; }
  function mountAnims(root) {
    if (!window.Anim) return;
    Anim.view = animView();
    $$('[data-anim]', root).forEach(el => { if (el.dataset.mounted) return; el.dataset.mounted = '1'; const ex = S.exercises[el.dataset.anim]; Anim.mount(el, el.dataset.anim, { key: ex && ex.anim }); });
  }
  function destroyCharts() { charts.forEach(c => { try { c.destroy(); } catch (e) {} }); charts = []; }

  // ---------- Icone, logo, tema ----------
  const ICON = {
    check: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square"><path d="M4 12.5l5 5L20 6.5"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M7 4l13 8-13 8z"/></svg>',
    timer: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M4 12h15M13 6l6 6-6 6"/></svg>'
  };
  const C = { navy: '#0B1F4B', red: '#E4002B', orange: '#FF6A00', yellow: '#FFC20E', pink: '#FF2E7E', white: '#FFFFFF' };

  /** Logo "Slancio": bilanciere in diagonale con scie, costruttivismo + futurismo. */
  function logoSVG(poster) {
    return `<svg viewBox="0 0 220 220" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <rect width="220" height="220" fill="${C.navy}"/>
      <polygon points="0,220 0,150 220,40 220,110" fill="${C.orange}"/>
      <circle cx="168" cy="58" r="30" fill="${C.yellow}"/>
      ${poster ? `<polygon points="18,30 70,18 40,62" fill="${C.pink}"/>
      <g stroke="${C.white}" stroke-width="1.2" opacity=".55"><line x1="0" y1="196" x2="220" y2="86"/><line x1="0" y1="208" x2="220" y2="98"/><line x1="96" y1="0" x2="220" y2="62"/></g>
      <rect x="150" y="170" width="44" height="8" fill="${C.red}" transform="rotate(-27 172 174)"/>` : ''}
      <g transform="rotate(-27 110 110)">
        <rect x="-24" y="84" width="38" height="4.5" fill="${C.pink}"/><rect x="-30" y="100" width="46" height="4.5" fill="${C.pink}"/>
        <rect x="-18" y="116" width="32" height="4.5" fill="${C.pink}"/><rect x="-26" y="132" width="42" height="4.5" fill="${C.pink}"/>
        <rect x="30" y="106" width="160" height="6" fill="${C.white}"/>
        <circle cx="170" cy="109" r="24" fill="${C.red}"/><circle cx="170" cy="109" r="9" fill="${C.navy}"/>
        <circle cx="50" cy="109" r="24" fill="${C.red}"/><circle cx="50" cy="109" r="9" fill="${C.navy}"/>
      </g></svg>`;
  }
  function applyTheme() {
    const t = S && S.settings && S.settings.theme;
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
    else delete document.documentElement.dataset.theme;
    const dark = t === 'dark' || (t !== 'light' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = dark ? '#071430' : '#FFFFFF';
  }
  function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  function vib(pattern) {
    if (NAT) return NAT.vibrate(pattern);
    if (navigator.vibrate) navigator.vibrate(pattern);
  }
  function haptic() { if (!S || !S.settings.vibrate) return; if (NAT) NAT.tap(); else if (navigator.vibrate) navigator.vibrate(12); }
  function header() {
    return `<div class="topbar"><div class="mark">${logoSVG()}</div><span class="wordmark">Palestra</span><span style="width:40px"></span></div>`;
  }
  function dayKind(d) { return d && /forza/i.test(d.kind || '') ? 'forza' : 'volume'; }
  function shapeSVG(kind) {
    if (kind === 'forza') return `<svg class="shape" viewBox="0 0 16 16"><rect width="16" height="16" fill="${C.red}"/></svg>`;
    if (kind === 'volume') return `<svg class="shape" viewBox="0 0 16 16"><circle cx="8" cy="8" r="8" fill="${C.orange}"/></svg>`;
    return `<svg class="shape" viewBox="0 0 16 16"><polygon points="0,16 8,0 16,16" fill="${C.yellow}"/></svg>`;
  }
  function heroDeco(kind) {
    const extra = kind === 'forza' ? `<rect x="20" y="96" width="70" height="12" fill="${C.navy}" transform="rotate(-27 55 102)"/>`
      : kind === 'volume' ? `<polygon points="10,120 60,80 50,130" fill="${C.pink}"/>` : `<polygon points="10,120 60,80 50,130" fill="${C.red}"/>`;
    return `<svg class="deco" viewBox="0 0 150 150" aria-hidden="true"><circle cx="92" cy="58" r="50" fill="${C.yellow}"/>${extra}
      <g stroke="#fff" stroke-width="2" opacity=".5"><line x1="0" y1="150" x2="150" y2="70"/><line x1="20" y1="150" x2="150" y2="84"/></g></svg>`;
  }
  function estMinutes(day, wk) {
    let sec = 0;
    for (const it of weekItems(day, wk)) {
      const ex = S.exercises[it.exId]; const t = it.weeks[wk - 1] || it.weeks[0] || { sets: 3 };
      sec += (t.sets || 3) * (restFor(ex) + 40);
    }
    return Math.max(10, Math.round(sec / 60 / 5) * 5);
  }
  function sparkSVG(vals) {
    vals = vals.filter(v => v > 0);
    if (vals.length < 2) return '<svg width="86" height="28"></svg>';
    const mn = Math.min(...vals), mx = Math.max(...vals), w = 86, h = 28, p = 3;
    const pts = vals.map((v, i) => [p + i * (w - 2 * p) / (vals.length - 1), h - p - (mx === mn ? .5 : (v - mn) / (mx - mn)) * (h - 2 * p)]);
    const last = pts[pts.length - 1];
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${pts.map(q => q.map(x => x.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${C.orange}" stroke-width="2"/><circle cx="${last[0]}" cy="${last[1]}" r="3" fill="${C.orange}"/></svg>`;
  }
  function deltaHTML(d) {
    const cls = d > 0.5 ? 'up' : d < -0.5 ? 'down' : 'flat';
    return `<span class="${cls}">${d > 0 ? '+' : ''}${fmt(d)}%</span>`;
  }

  // ---------- Fondamentali ----------
  function mainLifts() {
    const p = program(); if (!p) return [];
    const ids = [...new Set(p.days.flatMap(d => d.items.map(i => i.exId)))]
      .filter(id => { const e = S.exercises[id]; return e && e.type === 'fond' && !e.bw && e.loadType !== 'reps'; });
    return ids.slice(0, 3);
  }
  /** Andamento di un esercizio nel blocco: primo valore, migliore, variazione %. */
  function trend(id) {
    const ex = S.exercises[id];
    const all = L.exerciseHistory(S, id);
    let h = all.filter(x => !x.imported);
    if (!h.length) h = all;
    if (!h.length) return null;
    const isReps = ex && ex.loadType === 'reps';
    const val = x => isReps ? x.metrics.totalReps : x.metrics.e1rm;
    const inBlock = S.block && S.block.startDate ? h.filter(x => x.date >= S.block.startDate) : [];
    const base = inBlock.length ? inBlock : h.slice(-8);
    const first = val(base[0]);
    const cur = Math.max(...base.map(val));
    return { first, cur, delta: first ? (cur - first) / first * 100 : 0, series: h.slice(-10).map(val), isReps, n: h.length };
  }
  function liftsHTML() {
    const rows = mainLifts().map(id => ({ id, ex: S.exercises[id], t: trend(id) })).filter(r => r.t);
    if (!rows.length) return '';
    const tot = rows.reduce((a, r) => a + r.t.cur, 0), first = rows.reduce((a, r) => a + r.t.first, 0);
    const dt = first ? (tot - first) / first * 100 : 0;
    const b = bw();
    const short = n => n.split(' ')[0];
    return `<h2>Forza</h2>
      <div class="total" data-act="goProg" data-ex="">
        <div class="k" style="width:100%">${rows.map(r => esc(short(r.ex.name))).join(' + ')}</div>
        <div><div class="v">${fmt(tot, 0)}<span style="font-size:18px;font-weight:300"> kg</span></div></div>
        <div style="text-align:right"><div class="d">${dt > 0 ? '+' : ''}${fmt(dt)}%</div><div style="font-size:12px;opacity:.8">dall'inizio del blocco</div>
        ${b ? `<div style="font-size:12px;opacity:.8">${fmt(tot / b, 2)}× peso corporeo</div>` : ''}</div>
      </div>
      <div class="lifts">${rows.map(r => `<div class="lift" data-act="goProg" data-ex="${r.id}"><div class="n">${esc(r.ex.name)}</div>
        <div class="v">${fmt(r.t.cur, 0)}</div><div class="d">${deltaHTML(r.t.delta)}${b ? ` <span class="muted" style="font-weight:400">· ${fmt(r.t.cur / b, 2)}×</span>` : ''}</div></div>`).join('')}</div>
      <small>1RM stimato: il migliore del blocco${b ? ', e in rapporto al peso corporeo' : ''}.</small>`;
  }

  // ---------- Mappa del corpo ----------
  const BODY = {
    front: {
      neutral: ['<circle cx="60" cy="18" r="12"/>', '<circle cx="21" cy="125" r="4.5"/>', '<circle cx="99" cy="125" r="4.5"/>',
        '<rect x="43" y="101" width="34" height="11" rx="5"/>',
        '<rect x="43.5" y="169" width="12" height="36" rx="6"/>', '<rect x="64.5" y="169" width="12" height="36" rx="6"/>'],
      parts: [['Collo', 'rect', 'x="54" y="28" width="12" height="9" rx="3"'],
        ['Trapezi', 'path', 'd="M49 37h22l10 6H39z"'],
        ['Deltoidi laterali', 'ellipse', 'cx="25" cy="52" rx="4.5" ry="10"'], ['Deltoidi laterali', 'ellipse', 'cx="95" cy="52" rx="4.5" ry="10"'],
        ['Deltoidi anteriori', 'ellipse', 'cx="35" cy="49" rx="8" ry="9.5"'], ['Deltoidi anteriori', 'ellipse', 'cx="85" cy="49" rx="8" ry="9.5"'],
        ['Petto', 'rect', 'x="42.5" y="44" width="16.5" height="20" rx="6"'], ['Petto', 'rect', 'x="61" y="44" width="16.5" height="20" rx="6"'],
        ['Bicipiti', 'rect', 'x="17" y="62" width="11" height="26" rx="5.5"'], ['Bicipiti', 'rect', 'x="92" y="62" width="11" height="26" rx="5.5"'],
        ['Avambracci', 'rect', 'x="16" y="90" width="10" height="30" rx="5"'], ['Avambracci', 'rect', 'x="94" y="90" width="10" height="30" rx="5"'],
        ['Addominali', 'rect', 'x="47" y="67" width="26" height="32" rx="6"'],
        ['Quadricipiti', 'rect', 'x="42" y="114" width="14" height="51" rx="7"'], ['Quadricipiti', 'rect', 'x="64" y="114" width="14" height="51" rx="7"'],
        ['Adduttori', 'path', 'd="M56 117v24q-5-6-6-20q3-3 6-4z"'], ['Adduttori', 'path', 'd="M64 117v24q5-6 6-20q-3-3-6-4z"']]
    },
    back: {
      neutral: ['<circle cx="60" cy="18" r="12"/>', '<circle cx="21" cy="125" r="4.5"/>', '<circle cx="99" cy="125" r="4.5"/>'],
      parts: [['Collo', 'rect', 'x="54" y="28" width="12" height="9" rx="3"'],
        ['Trapezi', 'path', 'd="M49 36h22l11 8-14 16h-16L38 44z"'],
        ['Deltoidi laterali', 'ellipse', 'cx="25" cy="52" rx="4.5" ry="10"'], ['Deltoidi laterali', 'ellipse', 'cx="95" cy="52" rx="4.5" ry="10"'],
        ['Deltoidi posteriori', 'ellipse', 'cx="35" cy="49" rx="8" ry="9.5"'], ['Deltoidi posteriori', 'ellipse', 'cx="85" cy="49" rx="8" ry="9.5"'],
        ['Dorsali', 'path', 'd="M43 60q8 1 14 4v27q-9-3-12-11z"'], ['Dorsali', 'path', 'd="M77 60q-8 1-14 4v27q9-3 12-11z"'],
        ['Tricipiti', 'rect', 'x="17" y="62" width="11" height="26" rx="5.5"'], ['Tricipiti', 'rect', 'x="92" y="62" width="11" height="26" rx="5.5"'],
        ['Avambracci', 'rect', 'x="16" y="90" width="10" height="30" rx="5"'], ['Avambracci', 'rect', 'x="94" y="90" width="10" height="30" rx="5"'],
        ['Lombari', 'rect', 'x="50" y="88" width="20" height="12" rx="4"'],
        ['Abduttori', 'ellipse', 'cx="39" cy="110" rx="3" ry="8"'], ['Abduttori', 'ellipse', 'cx="81" cy="110" rx="3" ry="8"'],
        ['Glutei', 'ellipse', 'cx="50.5" cy="112" rx="9.5" ry="11"'], ['Glutei', 'ellipse', 'cx="69.5" cy="112" rx="9.5" ry="11"'],
        ['Femorali', 'rect', 'x="42" y="126" width="14" height="39" rx="7"'], ['Femorali', 'rect', 'x="64" y="126" width="14" height="39" rx="7"'],
        ['Polpacci', 'rect', 'x="43" y="169" width="13" height="34" rx="6.5"'], ['Polpacci', 'rect', 'x="64" y="169" width="13" height="34" rx="6.5"']]
    }
  };
  // Sagoma femminile: spalle più strette, vita stretta, fianchi e glutei più ampi, chignon.
  const BODY_F = {
    front: {
      neutral: ['<circle cx="60" cy="7" r="5.5"/>', '<circle cx="60" cy="19" r="11"/>', '<circle cx="26" cy="123" r="4"/>', '<circle cx="94" cy="123" r="4"/>',
        '<path d="M46 100h28q6 4 7 12H39q1-8 7-12z"/>',
        '<rect x="44" y="170" width="11" height="35" rx="5.5"/>', '<rect x="65" y="170" width="11" height="35" rx="5.5"/>'],
      parts: [['Collo', 'rect', 'x="55.5" y="29" width="9" height="8" rx="3"'],
        ['Trapezi', 'path', 'd="M51 37h18l8 5H43z"'],
        ['Deltoidi laterali', 'ellipse', 'cx="30" cy="51" rx="4" ry="9"'], ['Deltoidi laterali', 'ellipse', 'cx="90" cy="51" rx="4" ry="9"'],
        ['Deltoidi anteriori', 'ellipse', 'cx="38.5" cy="48" rx="7" ry="8.5"'], ['Deltoidi anteriori', 'ellipse', 'cx="81.5" cy="48" rx="7" ry="8.5"'],
        ['Petto', 'ellipse', 'cx="51.5" cy="54" rx="8" ry="7.5"'], ['Petto', 'ellipse', 'cx="68.5" cy="54" rx="8" ry="7.5"'],
        ['Bicipiti', 'rect', 'x="23" y="60" width="9.5" height="25" rx="4.75"'], ['Bicipiti', 'rect', 'x="87.5" y="60" width="9.5" height="25" rx="4.75"'],
        ['Avambracci', 'rect', 'x="22" y="88" width="9" height="30" rx="4.5"'], ['Avambracci', 'rect', 'x="89" y="88" width="9" height="30" rx="4.5"'],
        ['Addominali', 'path', 'd="M49 64h22q-4 9-3.5 18t3.5 16H49q3.5-7 3.5-16T49 64z"'],
        ['Quadricipiti', 'rect', 'x="40" y="113" width="16" height="53" rx="8"'], ['Quadricipiti', 'rect', 'x="64" y="113" width="16" height="53" rx="8"'],
        ['Adduttori', 'path', 'd="M56 116v25q-5.5-6-6.5-21q3-3 6.5-4z"'], ['Adduttori', 'path', 'd="M64 116v25q5.5-6 6.5-21q-3-3-6.5-4z"']]
    },
    back: {
      neutral: ['<circle cx="60" cy="7" r="5.5"/>', '<circle cx="60" cy="19" r="11"/>', '<circle cx="26" cy="123" r="4"/>', '<circle cx="94" cy="123" r="4"/>'],
      parts: [['Collo', 'rect', 'x="55.5" y="29" width="9" height="8" rx="3"'],
        ['Trapezi', 'path', 'd="M51 36h18l9 7-12 14h-12L42 43z"'],
        ['Deltoidi laterali', 'ellipse', 'cx="30" cy="51" rx="4" ry="9"'], ['Deltoidi laterali', 'ellipse', 'cx="90" cy="51" rx="4" ry="9"'],
        ['Deltoidi posteriori', 'ellipse', 'cx="38.5" cy="48" rx="7" ry="8.5"'], ['Deltoidi posteriori', 'ellipse', 'cx="81.5" cy="48" rx="7" ry="8.5"'],
        ['Dorsali', 'path', 'd="M45 58q7 1 12 4v25q-8-3-10-10z"'], ['Dorsali', 'path', 'd="M75 58q-7 1-12 4v25q8-3 10-10z"'],
        ['Tricipiti', 'rect', 'x="23" y="60" width="9.5" height="25" rx="4.75"'], ['Tricipiti', 'rect', 'x="87.5" y="60" width="9.5" height="25" rx="4.75"'],
        ['Avambracci', 'rect', 'x="22" y="88" width="9" height="30" rx="4.5"'], ['Avambracci', 'rect', 'x="89" y="88" width="9" height="30" rx="4.5"'],
        ['Lombari', 'rect', 'x="51" y="87" width="18" height="11" rx="4"'],
        ['Abduttori', 'ellipse', 'cx="36.5" cy="110" rx="3" ry="9"'], ['Abduttori', 'ellipse', 'cx="83.5" cy="110" rx="3" ry="9"'],
        ['Glutei', 'ellipse', 'cx="50" cy="112" rx="11.5" ry="12.5"'], ['Glutei', 'ellipse', 'cx="70" cy="112" rx="11.5" ry="12.5"'],
        ['Femorali', 'rect', 'x="41" y="127" width="15" height="39" rx="7.5"'], ['Femorali', 'rect', 'x="64" y="127" width="15" height="39" rx="7.5"'],
        ['Polpacci', 'rect', 'x="43" y="170" width="12" height="34" rx="6"'], ['Polpacci', 'rect', 'x="65" y="170" width="12" height="34" rx="6"']]
    }
  };
  function muscleFill(v, lo, hi) { return !v ? 'var(--track)' : v < lo ? C.yellow : v <= hi ? C.orange : C.pink; }
  function bodyMapHTML(spm, lo, hi, sel) {
    const fig = (side, label) => {
      const b = (S.settings.body === 'f' ? BODY_F : BODY)[side];
      return `<div><svg viewBox="0 0 120 210"><g fill="var(--card2)">${b.neutral.join('')}</g>
        ${b.parts.map(([m, tag, attrs]) => `<${tag} ${attrs} data-act="pickMuscle" data-m="${esc(m)}" fill="${muscleFill(spm[m] || 0, lo, hi)}" class="${sel === m ? 'sel' : ''}"><title>${esc(m)}: ${fmt(spm[m] || 0)} serie</title></${tag}>`).join('')}
        </svg><div class="lbl">${label}</div></div>`;
    };
    return `<div class="bodymap">${fig('front', 'Fronte')}${fig('back', 'Retro')}</div>
      <div class="legend"><span><i style="background:var(--track)"></i>0</span><span><i style="background:${C.yellow}"></i>meno di ${lo}</span>
      <span><i style="background:${C.orange}"></i>${lo}-${hi}</span><span><i style="background:${C.pink}"></i>oltre ${hi}</span></div>`;
  }

  // ---------- Pittogrammi dei giorni ----------
  // Figure originali, tratti pieni e arrotondati. fg = figura, ac = dischi.
  const PICTO = {
    push: (fg, ac) => `<path d="M5 51h54" stroke="${ac}" stroke-width="3" stroke-linecap="round"/>
      <g stroke="${fg}" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M18 33l37 14" stroke-width="7"/>
        <path d="M22 35l-1 14" stroke-width="5.5"/></g>
      <circle cx="12" cy="30" r="6" fill="${fg}"/>`,
    pull: (fg, ac) => `<path d="M6 7h52" stroke="${ac}" stroke-width="4" stroke-linecap="round"/>
      <g stroke="${fg}" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M19 8l7 19M45 8l-7 19M26 27h12" stroke-width="5.5"/>
        <path d="M32 27v15" stroke-width="7"/>
        <path d="M32 42l-5 8 3 8M32 42l5 8-3 8" stroke-width="5.5"/></g>
      <circle cx="32" cy="19" r="6" fill="${fg}"/>`,
    legs: (fg, ac) => `<path d="M40 40h18M54 40v13" stroke="${ac}" stroke-width="4" stroke-linecap="round"/>
      <path d="M4 54h38" stroke="${ac}" stroke-width="3" stroke-linecap="round"/>
      <g stroke="${fg}" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M25 18l1 17" stroke-width="7"/>
        <path d="M26 35l-12 3v15" stroke-width="5.5"/>
        <path d="M26 35l8 12 10-7" stroke-width="5.5"/>
        <path d="M25 21l-2 12" stroke-width="5"/></g>
      <circle cx="25" cy="10" r="6" fill="${fg}"/>`,
    upper: (fg, ac) => `<g stroke="${fg}" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M8 47h36M13 47v9M40 47v9" stroke-width="4"/>
        <path d="M20 40h19l8 5 3 11" stroke-width="6.5"/>
        <path d="M25 39V24" stroke-width="5.5"/></g>
      <circle cx="14" cy="39" r="5.5" fill="${fg}"/><circle cx="25" cy="17" r="10" fill="${ac}"/><circle cx="25" cy="17" r="3" fill="${fg}"/>`,
    lower: (fg, ac) => `<g stroke="${fg}" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M25 23h14" stroke-width="5.5"/>
        <path d="M32 22v18" stroke-width="7"/>
        <path d="M25 23l-2 17M39 23l2 17" stroke-width="5"/>
        <path d="M32 40l-5 17M32 40l5 17" stroke-width="5.5"/>
        <path d="M10 42h44" stroke-width="3"/></g>
      <circle cx="32" cy="13" r="6" fill="${fg}"/><circle cx="10" cy="42" r="8" fill="${ac}"/><circle cx="54" cy="42" r="8" fill="${ac}"/>`,
    free: (fg, ac) => `<g stroke="${fg}" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M32 21v17" stroke-width="7"/>
        <path d="M32 25l-14-12M32 25l14-12" stroke-width="5.5"/>
        <path d="M32 38l-12 18M32 38l12 18" stroke-width="5.5"/></g>
      <circle cx="32" cy="13" r="6" fill="${fg}"/><path d="M10 50l8-8M46 42l8 8" stroke="${ac}" stroke-width="3" stroke-linecap="round"/>`
  };
  const DAY_STYLE = {
    upper: { bg: C.red, fg: C.white, ac: C.yellow },
    lower: { bg: C.navy, fg: C.white, ac: C.orange },
    push: { bg: C.orange, fg: C.white, ac: C.navy },
    pull: { bg: C.pink, fg: C.white, ac: C.yellow },
    legs: { bg: C.yellow, fg: C.navy, ac: C.red },
    free: { bg: 'var(--card2)', fg: 'var(--text)', ac: C.orange }
  };
  function dayIcon(d) {
    if (!d) return 'free';
    if (d.icon && PICTO[d.icon]) return d.icon;
    const n = L.normalize(d.name);
    if (/upper|petto|spalle|braccia|superiore/.test(n)) return 'upper';
    if (/lower|inferiore|glutei|posteriore/.test(n)) return 'lower';
    if (/push|spinta/.test(n)) return 'push';
    if (/pull|tirata|schiena|dorso/.test(n)) return 'pull';
    if (/legs|gambe|leg/.test(n)) return 'legs';
    return dayKind(d) === 'forza' ? 'upper' : 'free';
  }
  function dayStyle(d) { return DAY_STYLE[dayIcon(d)] || DAY_STYLE.free; }
  function pictoSVG(key, fg, ac, cls) {
    const f = PICTO[key] || PICTO.free;
    return `<svg class="${cls || 'picto'}" viewBox="0 0 64 64" aria-hidden="true">${f(fg, ac)}</svg>`;
  }
  const MOTTO = {
    forza: ['Pesante e pulito. RPE 8, non di più.', 'Poche ripetizioni, tutte perfette.', 'Oggi si alza pesante.'],
    volume: ['Tensione, allungamento, controllo.', 'Volume fatto bene, non volume a caso.', 'ROM completo, ogni ripetizione.']
  };
  function motto(kind) { const a = MOTTO[kind] || MOTTO.volume; return a[new Date().getDate() % a.length]; }

  // ======================================================================
  // Avvio
  // ======================================================================
  async function init() {
    await DB.open();
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
    S = await DB.get('kv', 'state');
    if (S) migrate();
    applyTheme();
    try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { applyTheme(); if (S) render(); }); } catch (e) {}
    renderNav();
    if (!S) return showWelcome();
    render();
    if (S.active) { acquireWakeLock(); ensureTick(); }
    registerSW();
    nativeStart();
    if (!startApp.vis) { startApp.vis = true; document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkPack(false).catch(() => {}); }); }
    checkPack(false).catch(() => {});
  }

  // Solo nell'APK: notifiche attive di default, backup automatico, controllo aggiornamenti, tasto indietro.
  function nativeStart() {
    if (!NAT || !S) return;
    if (!S.settings.nativeInit) { S.settings.nativeInit = true; S.settings.notify = true; save(true); }
    // 1.9.0: Bruno non sentiva nulla a fine recupero perché il suono era spento; lo attiviamo una volta (si toglie in Altro)
    if (!S.settings.soundOn190) { S.settings.soundOn190 = true; if (!S.settings.sound) { S.settings.sound = true; setTimeout(() => toast('Suono a fine recupero attivato (lo togli in Altro)', 3500), 800); } save(true); }
    sessionNotif();
    maybeAutoBackup(false);
    if (S.settings.update && !verNewer(S.settings.update.version, VERSION)) { delete S.settings.update; save(); }
    checkForUpdate(false).catch(() => {});
    if (!nativeStart.done && NAT.onSessionAction) NAT.onSessionAction(a => {
      if (!S.active || !rest) return;
      if (a === 'add30') A.restAdd({ dataset: { d: '30' } });
      else if (a === 'skip') A.restStop();
    });
    if (!nativeStart.done) NAT.onResume(() => {
      checkForUpdate(false).catch(() => {});
      checkPack(false).catch(() => {});
      if (waitInstallPerm) { waitInstallPerm = false; NAT.canInstall().then(ok => { if (ok) A.doUpdate(); else toast('Permesso non attivato: senza, l\'aggiornamento non si installa', 3500); }); }
    });
    nativeStart.done = true;
  }
  // ---------- Aggiornamenti dell'app (solo APK) ----------
  function verNewer(a, b) {
    const pa = String(a).replace(/^v/, '').split('.').map(Number), pb = String(b).replace(/^v/, '').split('.').map(Number);
    for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
    return false;
  }
  const upd = () => (NAT && S && S.settings.update && verNewer(S.settings.update.version, VERSION) ? S.settings.update : null);
  /** Controlla la Release più recente all'apertura e al ritorno nell'app (al massimo una volta l'ora). */
  function checkForUpdate(force) {
    if (!NAT) return Promise.resolve(null);
    if (!force && Date.now() - (S.settings.updateCheckedAt || 0) < 36e5) return Promise.resolve(upd());
    return NAT.checkUpdate(VERSION).then(u => {
      S.settings.updateCheckedAt = Date.now();
      const had = upd();
      if (u) S.settings.update = { version: u.version, url: u.url, notes: u.notes || '' }; else delete S.settings.update;
      save();
      if (u && (!had || had.version !== u.version)) { renderNav(); if (!S.active) render(); toast('Nuova versione ' + u.version + ' disponibile', 3500); }
      return u;
    });
  }
  function updNotes(u, max) { return String(u.notes || '').split('\n').map(l => l.trim()).filter(l => /^[-*•]\s+/.test(l)).map(l => l.replace(/^[-*•]\s+/, '')).slice(0, max); }
  const updProgressTxt = () => (dlPct < 0 ? 'Scarico…' : 'Scarico… ' + dlPct + '%');
  function setUpdProgress() { document.querySelectorAll('[data-upd-btn]').forEach(b => { b.textContent = dlBusy ? updProgressTxt() : 'Aggiorna'; b.disabled = dlBusy; }); }
  function updBanner() {
    const u = upd(); if (!u) return '';
    return `<div class="updbar"><div><b>Versione ${esc(u.version)} disponibile</b><span>I tuoi dati restano</span></div><button class="btn primary small" data-act="doUpdate" data-upd-btn ${dlBusy ? 'disabled' : ''}>${dlBusy ? updProgressTxt() : 'Aggiorna'}</button></div>`;
  }
  // ---------- Scheda online (link privato, per esempio un gist segreto) ----------
  /** Il link non è mai nel codice: lo inserisce la persona in Altro. Accetta la pagina di un gist, il suo id o un link diretto al JSON. */
  // Schede pubblicate nel repository (sito di GitHub Pages): nomi neutri, l'app mostra il nome della scheda prima di collegarla.
  const SCHEDE = [{ label: 'Scheda B', url: 'https://pbruno1919.github.io/Palestra/schede/scheda-1.json' }, { label: 'Scheda J', url: 'https://pbruno1919.github.io/Palestra/schede/scheda-2.json' }];
  function packSource(u) {
    u = String(u || '').trim();
    const g = u.match(/gist\.github\.com\/(?:[^/\s]+\/)?([0-9a-f]{8,})/i) || u.match(/^([0-9a-f]{20,})$/i);
    if (g && !/gist\.githubusercontent\.com/i.test(u)) return { api: 'https://api.github.com/gists/' + g[1] };
    if (/^https:\/\//i.test(u)) return { raw: u };
    return null;
  }
  async function fetchPack(u) {
    const src = packSource(u); if (!src) throw new Error('link non valido');
    let txt;
    if (src.api) {
      const r = await fetch(src.api, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' } });
      if (!r.ok) throw new Error(r.status === 404 ? 'gist non trovato' : 'errore ' + r.status);
      const j = await r.json(), files = Object.values(j.files || {});
      const fl = files.find(x => /\.json$/i.test(x.filename)) || files[0];
      if (!fl) throw new Error('il gist è vuoto');
      txt = fl.truncated ? await (await fetch(fl.raw_url, { cache: 'no-store' })).text() : fl.content;
    } else {
      const r = await fetch(src.raw + (src.raw.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('errore ' + r.status);
      txt = await r.text();
    }
    let d; try { d = JSON.parse(txt); } catch (e) { throw new Error('il contenuto non è un file JSON'); }
    if (d.app !== 'palestra-scheda' || !d.program || !d.program.days) throw new Error('non è una scheda di Palestra');
    return d;
  }
  const packPending = () => (S && S.settings.packUrl && S.settings.packNew && (S.settings.packNew.version || 0) > (S.settings.packVersion || 0) ? S.settings.packNew : null);
  function checkPack(force) {
    if (!S || !S.settings.packUrl) return Promise.resolve(null);
    if (!force && Date.now() - (S.settings.packCheckedAt || 0) < 36e5) return Promise.resolve(packPending());
    return fetchPack(S.settings.packUrl).then(d => {
      const had = packPending();
      S.settings.packCheckedAt = Date.now();
      if ((d.version || 0) > (S.settings.packVersion || 0)) S.settings.packNew = d; else delete S.settings.packNew;
      save();
      if (packPending() && (!had || had.version !== d.version)) { if (!S.active) render(); toast('Scheda aggiornata disponibile', 3000); }
      return packPending();
    });
  }
  /**
   * Applica una scheda: se esiste già una scheda con lo stesso id la aggiorna sul posto (stesso id, quindi
   * settimana in corso e sedute restano collegate); altrimenti la aggiunge e la rende attiva.
   * Non tocca mai sedute, storico, peso corporeo né esercizi già presenti (aggiunge solo quelli nuovi).
   */
  function applyScheda(d) {
    Object.entries(d.exercises || {}).forEach(([id, ex]) => { if (!S.exercises[id]) S.exercises[id] = ex; });
    const np = JSON.parse(JSON.stringify(d.program));
    const cur = S.programs.find(x => x.id === np.id);
    if (cur) {
      Object.assign(cur, { name: np.name, weeks: np.weeks, deloadWeek: np.deloadWeek == null ? null : np.deloadWeek, days: np.days });
      if (S.block && S.block.programId === cur.id && S.block.currentWeek > cur.weeks) S.block.currentWeek = cur.weeks;
    } else {
      if (!np.id) np.id = D.uid();
      S.programs.push(np); S.block = { programId: np.id, startDate: L.todayISO(), currentWeek: 1 };
    }
    S.settings.packVersion = d.version || 0; delete S.settings.packNew;
  }
  function packBanner() {
    const d = packPending(); if (!d) return '';
    return `<div class="updbar"><div><b>Scheda aggiornata</b><span>${esc(d.program.name || '')}${d.updated ? ' · ' + esc(d.updated) : ''}</span></div><button class="btn primary small" data-act="applyPackNew">Applica</button></div>`;
  }
  async function maybeAutoBackup(force) {
    if (!NAT || !S) return;
    const last = S.settings.lastAutoBackup ? Date.parse(S.settings.lastAutoBackup) : 0;
    if (!force && Date.now() - last < 6.5 * 864e5) return;
    try {
      const who = (S.settings.name || 'utente').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '') || 'utente';
      const data = Object.assign({}, S, { exportedAt: new Date().toISOString(), app: 'palestra', version: VERSION });
      const where = await NAT.autoBackup('palestra-auto-' + who + '-' + L.todayISO() + '.json', JSON.stringify(data));
      S.settings.lastAutoBackup = new Date().toISOString(); S.settings.lastAutoBackupPath = where; save();
    } catch (e) { S.settings.lastAutoBackupError = String(e && e.message || e).slice(0, 120); save(); }
  }
  function onBack() {
    if ($('#modal').classList.contains('show')) {
      if (confirmResolve) { const r = confirmResolve; confirmResolve = null; closeModal(); r(false); } else closeModal();
      return true;
    }
    if (ui.tab === 'train' && ui.preview && !S.active) { ui.preview = null; render(); window.scrollTo(0, 0); return true; }
    if (ui.tab !== 'train') { ui.tab = 'train'; ui.preview = null; renderNav(); render(); window.scrollTo(0, 0); return true; }
    return false;
  }
  if (NAT) NAT.onBack(onBack);

  function migrate() {
    S.settings = Object.assign(D.defaultSettings(), S.settings || {});
    S.bodyweight = S.bodyweight || [];
    const defs = D.exercisesMap(); for (const id in defs) if (!S.exercises[id]) S.exercises[id] = defs[id];
    S.sessions = S.sessions || [];
    if (!S.block) S.block = { programId: S.programs[0] && S.programs[0].id, startDate: null, currentWeek: 1 };
  }

  function registerSW() {
    if (NAT) return;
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
        <div class="poster">${logoSVG(true)}</div>
        <div class="wordmark">Palestra</div>
        <p class="muted" style="margin:8px 0 0">Schede, recuperi e progressi. I dati restano solo su questo telefono.</p>
        <div class="stack" style="margin-top:20px">
          <button class="btn primary block" data-act="importBackup">Ho un backup: ripristina i miei dati</button>
          <button class="btn block" data-act="welcomeEmpty">Nuovo utente: parto da zero</button>
        </div>
      </div>`;
  }

  function startApp(state) {
    S = state; migrate(); applyTheme(); save(true);
    $('#nav').style.display = '';
    ui.tab = 'train';
    renderNav(); render(); registerSW(); nativeStart();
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
      `<button class="${ui.tab === id ? 'on' : ''}" data-act="tab" data-tab="${id}">${ICONS[id]}${id === 'more' && upd() ? '<i class="ndot"></i>' : ''}<span>${label}</span></button>`).join('');
  }

  document.addEventListener('toggle', ev => {
    const d = ev.target; if (!d || !d.classList) return;
    if (d.classList.contains('sc-day')) { ui.schedaOpen = ui.schedaOpen || {}; ui.schedaOpen[d.dataset.day] = d.open; }
    if (d.classList.contains('sc-more')) ui.schedaMore = d.open;
  }, true);
  function render() {
    destroyCharts();
    const main = $('#main');
    const views = { train: viewTrain, scheda: viewScheda, prog: viewProg, tools: viewTools, more: viewMore };
    main.innerHTML = views[ui.tab]();
    if (ui.tab === 'prog') mountProgCharts();
    mountAnims(main);
    renderTimerBar();
  }

  // ======================================================================
  // ALLENAMENTO
  // ======================================================================
  function viewTrain() {
    if (S.active) return viewSession();
    const p = program();
    if (!p) return header() + '<div class="empty">Nessuna scheda. Creane una nella sezione Scheda.</div>';
    if (ui.preview && p.days.find(d => d.id === ui.preview)) return viewDayPreview(p.days.find(d => d.id === ui.preview));
    const wk = S.block.currentWeek || 1;
    const nextId = nextDayId();
    const next = p.days.find(d => d.id === nextId);
    const segs = Array.from({ length: p.weeks }, (_, i) => {
      const w = i + 1;
      const cls = [w < wk ? 'done' : '', w === wk ? 'cur' : '', p.deloadWeek === w ? 'deload' : ''].join(' ');
      return `<button class="${cls}" data-act="setWeekSeg" data-w="${w}" aria-label="Settimana ${w}"></button>`;
    }).join('');
    let hero;
    if (next) {
      const st = dayStyle(next);
      hero = `<div class="hero" style="background:${st.bg};color:${st.fg}" data-act="previewDay" data-day="${next.id}">
        <svg class="deco" viewBox="0 0 150 150" aria-hidden="true"><circle cx="92" cy="58" r="50" fill="${st.bg === C.yellow ? C.white : C.yellow}" opacity="${st.bg === C.yellow ? .5 : 1}"/></svg>
        ${pictoSVG(dayIcon(next), st.bg === C.yellow ? C.navy : C.navy, st.bg === C.red ? C.white : C.red, 'hero-picto')}
        <div class="k">Prossimo allenamento</div><div class="t">${esc(next.name)}</div>
        <div class="s">${esc(next.kind || '')}${next.kind ? ' · ' : ''}${weekItems(next, wk).length} esercizi · circa ${estMinutes(next, wk)} min</div>
        <div class="go">Vedi e inizia ${ICON.arrow}</div></div>`;
    } else {
      hero = `<div class="hero libero">${heroDeco('libero')}<div class="k">Settimana ${wk} completata</div><div class="t">Fatto</div>
        <div class="s">Hai chiuso tutti gli allenamenti della settimana.</div>
        ${wk < p.weeks ? `<div class="go" data-act="nextWeek">Vai alla settimana ${wk + 1} ${ICON.arrow}</div>` : ''}</div>`;
    }
    const tile = (d) => {
      const st = dayStyle(d); const done = dayDone(d.id, wk);
      return `<div class="tile pic ${done ? 'done' : ''}" style="background:${st.bg};color:${st.fg};border-color:transparent" data-act="previewDay" data-day="${d.id}">
        ${done ? `<span class="tick">${ICON.check}</span>` : ''}
        ${pictoSVG(dayIcon(d), st.fg, st.ac)}
        <div><div class="nm">${esc(d.name)}</div><div class="sub" style="color:inherit;opacity:.85">${esc(d.kind || '')}${d.kind ? ' · ' : ''}${weekItems(d, wk).length} esercizi</div></div></div>`;
    };
    const free = DAY_STYLE.free;
    const tiles = p.days.map(tile).join('') + `<div class="tile pic" data-act="startDay" data-day="">${pictoSVG('free', free.fg, free.ac)}
      <div><div class="nm">Libera</div><div class="sub">Scegli tu gli esercizi</div></div></div>`;
    const recent = S.sessions.filter(s => !s.imported).slice(-8).reverse();
    return `${header()}${updBanner()}${packBanner()}
      <div class="week"><div class="lab"><h2 style="margin:0">Settimana${p.deloadWeek === wk ? ' di scarico' : ''}</h2><span class="num"><b>${wk}</b> / ${p.weeks}</span></div>
        <div class="segs">${segs}</div></div>
      ${hero}
      <h2>Seleziona l'allenamento</h2>
      <div class="tiles">${tiles}</div>
      ${liftsHTML()}
      <h2>Ultime sedute</h2>
      <div class="pills">${recent.map(s => `<span class="pill" data-act="editSession" data-id="${s.id}"><b>${esc(sessionTitle(s))}</b> · ${dateIT(s.date, false)}</span>`).join('') || '<small>Ancora nessuna seduta</small>'}</div>
      <div class="row" style="margin-top:10px;gap:4px"><button class="btn small ghost" data-act="allSessions">Tutte le sedute</button><button class="btn small ghost" data-act="openWhatsApp">Importa da WhatsApp</button></div>`;
  }

  /** Anteprima di un giorno: si legge l'allenamento senza farlo partire. */
  function viewDayPreview(d) {
    const p = program();
    const wk = S.block.currentWeek || 1;
    const st = dayStyle(d);
    const kind = dayKind(d);
    const done = dayDone(d.id, wk);
    const items = weekItems(d, wk).map((it, k) => {
      const ex = S.exercises[it.exId] || { name: it.exId, loadType: 'load', type: 'multi' };
      const t = it.weeks[wk - 1] || it.weeks[it.weeks.length - 1];
      const open = ui.previewOpen === k;
      const last = lastEntry(it.exId);
      const notes = [it.note, t && t.note, ex.notes].filter(Boolean);
      const short = t ? (t.plan && t.plan.length ? planText(ex, t.plan) : `${t.sets} × ${t.reps || '?'}${t.load != null && (ex.loadType !== 'reps' || t.load) ? ' · ' + loadLabel(ex, t.load) : ''}`) : '';
      let detail = '';
      if (open) {
        const setNotes = last ? (last.entry.sets || []).map((s, i) => s.note ? `<li>Serie ${i + 1}: ${esc(s.note)}</li>` : '').join('') : '';
        detail = `<div class="pv-detail">
          <div class="pv-todo"><span class="k">Da fare</span>
            <div class="big">${t && t.plan && t.plan.length ? t.plan.map((p, n) => `<div>Serie ${n + 1}: ${p.reps || '?'} rip <span class="at">@ ${loadLabel(ex, p.load)}</span></div>`).join('') : `${t ? `${t.sets} serie × ${t.reps || '?'} rip` : 'Libero'}${t && t.load != null && (ex.loadType !== 'reps' || t.load) ? ` <span class="at">@ ${loadLabel(ex, t.load)}</span>` : ''}`}</div>
            <div class="meta">${it.rpe ? `RPE <b>${esc(it.rpe)}</b> · ` : ''}recupero <b>${mmss(restFor(ex))}</b>${ex.tempo && ex.tempo.length ? ` · tempo <b>${ex.tempo.map(x => x.sec).join('-')}</b>` : ''}</div></div>
          ${notes.length ? `<div class="pv-note">${notes.map(n => `<div>${esc(n)}</div>`).join('')}</div>` : ''}
          <div class="pv-last"><span class="k">Ultima volta</span>
            ${last ? `<div><b>${esc(setsString(ex, last.entry.sets))}</b> <span class="muted">· ${dateIT(last.date)}</span></div>
              ${last.entry.note ? `<div class="muted">${esc(last.entry.note)}</div>` : ''}${setNotes ? `<ul>${setNotes}</ul>` : ''}` : '<div class="muted">Mai fatto</div>'}</div>
          ${animBox(it.exId, true)}
          <button class="btn small ghost" data-act="showMedia" data-ex="${it.exId}">${ICON.play} Video e GIF</button>
        </div>`;
      }
      return `<div class="pv-item ${open ? 'open' : ''}" data-act="previewToggle" data-k="${k}">
        <div class="pv-row"><span class="pv-n" style="color:${st.bg === C.yellow ? C.orange : st.bg.startsWith('var') ? C.orange : st.bg}">${String(k + 1).padStart(2, '0')}</span>
          <div class="grow"><div class="pv-name">${esc(ex.name)}</div><div class="pv-short">${short}</div></div>
          <span class="pv-chev">${open ? '−' : '+'}</span></div>${detail}</div>`;
    }).join('');
    return `<div class="row between" style="margin-bottom:10px"><button class="btn small ghost" data-act="previewBack">‹ Indietro</button>
        <small>${weekLabel(p, wk)}${done ? ' · già fatto' : ''}</small></div>
      <div class="go-banner" data-act="startDay" data-day="${d.id}" style="--b:${st.bg};--f:${st.fg}">
        <svg class="gb-bg" viewBox="0 0 400 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="400" height="160" fill="${C.navy}"/>
          <polygon points="140,160 400,0 400,70 230,160" fill="${st.bg.startsWith('var') ? C.orange : st.bg}"/>
          <polygon points="250,160 400,68 400,98 300,160" fill="${C.yellow}"/>
          <g stroke="${C.pink}" stroke-width="5" stroke-linecap="round"><path d="M300 20h46M318 34h56M330 48h30"/></g></svg>
        ${pictoSVG(dayIcon(d), C.white, C.yellow, 'gb-picto')}
        <div class="gb-txt"><div class="gb-k">${esc(d.name)} · ${weekItems(d, wk).length} esercizi · ${estMinutes(d, wk)} min</div>
          <div class="gb-t">Inizia<br>l'allenamento</div><div class="gb-m">${esc(motto(kind))}</div></div>
        <div class="gb-go">${ICON.arrow}</div>
      </div>
      <label class="switch stswitch"><span>Stretching tra le serie<small>Durante il recupero ti propone un allungamento di un muscolo che oggi non alleni</small></span><input type="checkbox" data-act="toggleInterStretch" ${S.settings.interStretch ? 'checked' : ''}></label>
      <h1 style="margin-top:18px">${esc(d.name)}</h1>
      <div class="pv-list">${items || '<div class="empty">Nessun esercizio in questo giorno</div>'}</div>
      <button class="btn primary block" data-act="startDay" data-day="${d.id}" style="margin-top:14px">Inizia l'allenamento</button>`;
  }

  /** Il giorno di una seduta: prima nella scheda attiva, poi nelle precedenti, così le sedute vecchie tengono il nome. */
  function dayById(id) {
    if (!id) return null;
    for (const p of [program(), ...S.programs]) { const d = p && p.days.find(d => d.id === id); if (d) return d; }
    return null;
  }
  function sessionTitle(s) {
    const d = dayById(s.dayId);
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
    if (t && t.plan && t.plan.length) {
      return {
        exId,
        target: { sets: t.sets, reps: t.reps, load: t.load, note: t.note || '', rpe: it ? it.rpe : '', itemNote: it ? it.note : '', plan: t.plan },
        sets: t.plan.map(p => ({ load: p.load == null ? (load == null ? '' : load) : p.load, reps: p.reps || reps, rpe: '', done: false })),
        note: ''
      };
    }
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
    const entries = day ? weekItems(day, wk).map(it => makeEntry(it.exId, it.weeks[wk - 1] || it.weeks[it.weeks.length - 1], it)) : [];
    ui.preview = null; ui.noteOpen = {}; ui.sessOpen = null;
    S.active = { id: D.uid(), date: L.todayISO(), dayId: day ? day.id : null, week: day ? wk : null, startedAt: Date.now(), entries, notes: '', stretchOn: !!S.settings.interStretch, stretchLog: [] };
    unlockAudio();
    save(true);
    acquireWakeLock();
    if (NAT && S.settings.notify) NAT.notifyPermission().then(ok => { if (!ok) toast('Notifiche non permesse: a schermo spento non ti avviso', 3500); });
    ensureTick(); sessionNotif();
    window.scrollTo(0, 0);
    render();
  }

  function viewSession() {
    const a = S.active;
    const title = a.dayId ? sessionTitle(a) : 'Seduta libera';
    const cards = a.entries.length ? `<div class="pv-list">${a.entries.map((e, i) => sessionCard(e, i)).join('')}</div>` : '';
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
    const notes = [t && t.itemNote, t && t.note, ex.notes].filter(Boolean);
    if (notes.length) info += `<div class="pv-note" style="margin-top:8px">${notes.map(n => `<div>${esc(n)}</div>`).join('')}</div>`;
    if (last) info += `<div class="target" style="margin-top:6px"><span class="tag">Ultima volta</span><b>${esc(setsString(ex, last.entry.sets))}</b> · ${dateIT(last.date)}</div>`;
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
        if (!isReps && now.e1rm > 0 && pr.e1rm && now.e1rm > pr.e1rm.value * 1.001) after += `<div class="hint pr">Nuovo record di 1RM stimato: ${fmt(now.e1rm)}</div>`;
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
        <button class="set-n ${s.note ? 'has' : ''}" data-act="toggleSetNote" data-k="${i}:${j}" aria-label="Nota della serie ${j + 1}">${j + 1}<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button>
        <div class="stepper">${isReps && !ex.bw ? '' : `<button data-act="stepSet" data-e="${i}" data-s="${j}" data-f="load" data-d="-1">−</button>`}
          <input type="text" inputmode="decimal" value="${esc(s.load === '' || s.load == null ? '' : fmt(s.load, 2))}" data-set="${i}:${j}:load" placeholder="${isReps ? '+kg' : unitOf(ex)}">
          ${isReps && !ex.bw ? '' : `<button data-act="stepSet" data-e="${i}" data-s="${j}" data-f="load" data-d="1">+</button>`}</div>
        <div class="stepper"><button data-act="stepSet" data-e="${i}" data-s="${j}" data-f="reps" data-d="-1">−</button>
          <input type="text" inputmode="numeric" value="${esc(s.reps)}" data-set="${i}:${j}:reps" placeholder="rip">
          <button data-act="stepSet" data-e="${i}" data-s="${j}" data-f="reps" data-d="1">+</button></div>
        <select data-set="${i}:${j}:rpe">${rpeOpts(s.rpe)}</select>
        <button class="check ${s.done ? 'on' : ''}" data-act="toggleSet" data-e="${i}" data-s="${j}" aria-label="Fatta">${ICON.check}</button>
      </div>${s.done && s.gap != null ? `<div class="set-gap">${j ? 'dalla serie prima' : 'dall’ultima serie'} ${mmss(s.gap)}</div>` : ''}${ui.noteOpen[i + ':' + j] || s.note ? `<input type="text" class="set-note" data-set="${i}:${j}:note" value="${esc(s.note || '')}" placeholder="Nota della serie ${j + 1}">` : ''}`).join('');

    const menuOpen = ui.sessionMenu === i;
    const open = ui.sessOpen === i;
    const tShort = t ? (t.plan && t.plan.length ? esc(planText(ex, t.plan)) : `${t.sets} × ${t.reps || '?'}${t.load != null && (!isReps || t.load) ? ' · ' + loadLabel(ex, t.load) : ''}`) : 'Libero';
    const doneSets = e.sets.filter(s => s.done).map(s => ({ load: num(s.load), reps: num(s.reps) }));
    const status = allDone ? `<span class="up">${ICON.check}</span> ${esc(setsString(ex, doneSets))}` : doneCount ? `${doneCount}/${e.sets.length} serie · ${esc(setsString(ex, doneSets))}` : tShort;
    const head = `<div class="pv-row" data-act="sessToggle" data-e="${i}"><span class="pv-n">${String(i + 1).padStart(2, '0')}</span>
        <div class="grow"><div class="pv-name">${esc(ex.name)}</div><div class="pv-short">${status}</div></div>
        <span class="pv-chev">${open ? '−' : '+'}</span></div>`;
    if (!open) return `<div class="pv-item sess ${allDone ? 'done' : ''}" id="ex-${i}">${head}</div>`;
    return `<div class="pv-item sess open ${allDone ? 'done' : ''}" id="ex-${i}">${head}<div class="sess-body">
      <div class="row" style="align-items:flex-start;gap:8px">
        ${animBox(e.exId, 'mini')}<div class="grow"></div>
        <div class="row" style="gap:6px">
          <button class="btn icon small" data-act="showMedia" data-ex="${e.exId}" aria-label="Video">${ICON.play}</button>
          <button class="btn icon small" data-act="sessionMenu" data-e="${i}" aria-label="Altre azioni">⋯</button>
        </div></div>
      ${menuOpen ? `<div class="chips" style="margin:8px 0">
          ${!isReps ? `<span class="chip ${ui.warmOpen[i] ? 'on' : ''}" data-act="toggleWarm" data-e="${i}">Riscaldamento</span>` : ''}
          ${ex.tempo && ex.tempo.length ? `<span class="chip" data-act="openMetro" data-ex="${e.exId}">Metronomo</span>` : ''}
          <span class="chip" data-act="openMetro" data-ex="${e.exId}" data-custom="1">${ex.tempo && ex.tempo.length ? 'Tempo diverso' : 'Metronomo'}</span>
          <span class="chip" data-act="replaceEx" data-e="${i}">Sostituisci</span>
          <span class="chip" data-act="moveEx" data-e="${i}" data-d="-1">↑</span>
          <span class="chip" data-act="moveEx" data-e="${i}" data-d="1">↓</span>
          <span class="chip" data-act="removeEx" data-e="${i}">Rimuovi</span>
        </div>` : (ex.tempo && ex.tempo.length ? `<div class="chips" style="margin-top:6px"><span class="chip" data-act="openMetro" data-ex="${e.exId}">Tempo ${ex.tempo.map(p => p.sec).join('-')}</span>${!isReps ? `<span class="chip ${ui.warmOpen[i] ? 'on' : ''}" data-act="toggleWarm" data-e="${i}">Riscaldamento</span>` : ''}</div>`
          : (!isReps && ex.type === 'fond' ? `<div class="chips" style="margin-top:6px"><span class="chip ${ui.warmOpen[i] ? 'on' : ''}" data-act="toggleWarm" data-e="${i}">Riscaldamento</span></div>` : ''))}
      ${info}
      ${warm}
      <div class="set-row head"><div title="Tocca il numero per una nota">#</div><div style="text-align:center">${isReps ? 'zavorra' : ex.bw ? 'zavorra' : unitOf(ex)}</div><div style="text-align:center">rip</div><div style="text-align:center">RPE</div><div></div></div>
      ${rows}
      <div class="row" style="margin-top:8px">
        <button class="btn small" data-act="addSet" data-e="${i}">+ Serie</button>
        ${e.sets.length > 1 ? `<button class="btn small ghost" data-act="delSet" data-e="${i}">− Serie</button>` : ''}
        <div class="grow"></div>
        <button class="btn small ghost" data-act="startRestManual" data-e="${i}">${ICON.timer} ${mmss(restFor(ex))}</button>
      </div>
      <input type="text" class="ex-note" data-entry-note="${i}" value="${esc(e.note || '')}" placeholder="Nota sull'esercizio (facoltativa)">
      ${after}
    </div></div>`;
  }

  function toggleSet(i, j) {
    const e = S.active.entries[i];
    const s = e.sets[j];
    if (!s.done && !(num(s.reps) > 0)) { toast('Inserisci le ripetizioni'); return; }
    s.done = !s.done;
    const A = S.active;
    if (!s.done) {
      delete s.at; delete s.gap; delete s.rest;
      A.lastTick = Math.max(0, ...A.entries.flatMap(x => x.sets).filter(x => x.done && x.at).map(x => x.at));
      if (A.restRef && A.restRef[0] === i && A.restRef[1] === j) A.restRef = null;
    }
    if (s.done) {
      // tempi per l'analisi: ora della spunta, secondi dalla spunta precedente (recupero + durata della serie)
      const now = Date.now();
      if (rest && !rest.fired) restLog(rest.total - Math.max(0, (rest.end - now) / 1000)); // recupero interrotto spuntando la serie dopo
      s.at = now; s.gap = A.lastTick ? Math.round((now - A.lastTick) / 1000) : null;
      A.lastTick = now; A.restRef = [i, j];
      // propaga carico e ripetizioni alle serie successive non ancora fatte, se vuote
      for (let k = j + 1; k < e.sets.length; k++) {
        if (e.sets[k].done) continue;
        if (e.sets[k].load === '' || e.sets[k].load == null) e.sets[k].load = s.load;
        if (e.sets[k].reps === '' || e.sets[k].reps == null) e.sets[k].reps = s.reps;
      }
      const ex = S.exercises[e.exId];
      const isLastOfEntry = e.sets.every(x => x.done);
      s.rest = restFor(ex);
      startRest(s.rest, isLastOfEntry ? 'Prossimo esercizio' : ex.name);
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
      sets: e.sets.filter(s => s.done && num(s.reps) > 0).map(s => Object.assign({ load: num(s.load) || 0, reps: num(s.reps), rpe: num(s.rpe) }, s.note ? { note: s.note.trim() } : {},
        s.at ? { at: s.at } : {}, s.gap != null ? { gap: s.gap } : {}, s.rest != null ? { rest: s.rest } : {})),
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
    if (a.stretchLog && a.stretchLog.length) session.stretch = a.stretchLog;
    const stretchBy = {}; (a.stretchLog || []).forEach(l => { stretchBy[l.group] = (stretchBy[l.group] || 0) + l.sec; });
    S.sessions.push(session);
    S.sessions.sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : 0);
    S.active = null;
    rest = null; ui.warmOpen = {}; ui.sessionMenu = null;
    releaseWakeLock();
    restChanged();
    save(true);
    maybeAutoBackup(true);
    const nSets = entries.reduce((x, e) => x + e.sets.length, 0);
    const vol = entries.reduce((x, e) => { const m = L.entryMetrics(S.exercises[e.exId], e, bw()); return x + (m ? m.volume : 0); }, 0);
    const p = program();
    const weekComplete = session.week && p && p.days.every(d => dayDone(d.id, session.week)) && session.week === S.block.currentWeek && session.week < p.weeks;
    render();
    openModal(`
      <div class="sheet-head"><h2>Seduta salvata</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
      <div class="stats">
        <div class="stat"><div class="v">${hms(dur)}</div><div class="k">Durata</div></div>
        <div class="stat"><div class="v">${nSets}</div><div class="k">Serie</div></div>
        <div class="stat"><div class="v">${fmt(vol / 1000, 1)} t</div><div class="k">Volume (kg × rip)</div></div>
        <div class="stat"><div class="v">${prs.length}</div><div class="k">Record</div></div>
      </div>
      ${prs.length ? '<h2>Record</h2>' + prs.map(x => `<div class="hint pr">${esc(x)}</div>`).join('') : ''}
      ${Object.keys(stretchBy).length ? '<h2>Stretching tra le serie</h2><div class="stsum">' + Object.entries(stretchBy).sort((x, y) => y[1] - x[1]).map(([g, sec]) => `<div><span>${esc(window.StretchCat.GNAME[g] || g)}</span><b>${sec >= 60 ? Math.floor(sec / 60) + ' min ' + (sec % 60 ? sec % 60 + '″' : '') : sec + '″'}</b></div>`).join('') + '</div>' : ''}
      ${weekComplete ? `<div class="sep"></div><p>Hai completato tutti i giorni di <b>${weekLabel(p, session.week)}</b>.</p>
        <button class="btn primary block" data-act="nextWeek">Passa a ${weekLabel(p, session.week + 1)}</button>` : ''}
      <div style="height:8px"></div>
      <button class="btn block" data-act="closeModal">Chiudi</button>`);
  }

  function discardSession() {
    S.active = null; rest = null; ui.warmOpen = {}; ui.sessionMenu = null;
    restChanged(); releaseWakeLock(); save(true); render();
  }

  // ======================================================================
  // Timer di recupero, vibrazione, schermo acceso
  // ======================================================================
  /** Aggiorna il recupero registrato sulla serie che l'ha fatto partire (secondi effettivi del timer). */
  function restLog(sec) {
    const A = S.active, r = A && A.restRef; if (!r) return;
    const st = A.entries[r[0]] && A.entries[r[0]].sets[r[1]]; if (st && st.done) st.rest = Math.max(0, Math.round(sec));
  }
  function startRest(sec, label) {
    rest = { end: Date.now() + sec * 1000, total: sec, label: label || '', fired: false };
    if (S.active && S.active.stretchOn && window.StretchCat) rest.st = newStretch(sec);
    restChanged();
    ensureTick();
    renderTimerBar();
  }
  // ---------- Stretching tra le serie ----------
  const SC = () => window.StretchCat;
  function stretchBlock() { return SC().blocked((S.active ? S.active.entries : []).map(e => S.exercises[e.exId])); }
  function newStretch(sec, skip, last) {
    const s = SC().pick(stretchBlock(), sec, S.active.stretchLog, skip, last);
    return s ? { id: s.id, phase: 'suggest', skip: skip || [], restSec: sec } : { id: null, phase: 'none', skip: skip || [], restSec: sec };
  }
  function stretchPanel() {
    if (!rest || !rest.st || !S.active) return '';
    const st = rest.st;
    if (st.phase === 'rest') return '';
    if (st.phase === 'none') return `<div class="stp"><div class="stp-txt"><b>Nessuno stretching adatto</b><small>${st.skip.length ? 'Hai visto tutte le proposte per questo recupero.' : 'Il recupero è troppo corto o i muscoli liberi sono finiti.'}</small></div></div>`;
    const s = SC().byId(st.id); if (!s) return '';
    const head = `<div class="stp-thumb" data-act="stZoom" data-id="${s.id}" role="button" aria-label="Ingrandisci"><div class="stp-anim" data-st="${s.id}"></div></div>
      <div class="stp-txt"><span class="stp-k">${st.phase === 'done' ? 'Fatto · ' : 'Durante il recupero · '}${esc(SC().GNAME[s.group] || '')}</span><b>${esc(s.name)}</b><small>${s.sides > 1 ? '30″ per lato' : '30″'}</small></div>`;
    let btns;
    if (st.phase === 'run') btns = `<div class="stp-run"><span id="stPh"></span><span class="stp-num" id="stNum">–</span><button class="btn small ghost" data-act="stStop">Stop</button></div>`;
    else if (st.phase === 'done') btns = `<div class="stp-btns"><button class="btn small ghost" data-act="stRest">Ok, riposo</button></div>`;
    else btns = `<div class="stp-btns"><button class="btn small primary" data-act="stStart">Inizia</button><button class="btn small" data-act="stNext">Un altro</button><button class="btn small ghost" data-act="stRest">Nessuno stretching, devo riposare</button></div>`;
    return `<div class="stp">${head}${btns}</div>`;
  }
  function mountStretchThumb() {
    const el = document.querySelector('#timerbar .stp-anim:not([data-m])'); if (!el || !window.Omino) return;
    el.setAttribute('data-m', '1'); Omino.mount(el, 'st_' + el.dataset.st, rest && rest.st && rest.st.phase === 'run' ? {} : { still: true });
  }
  function stretchTick() {
    const st = rest.st; if (st.phase !== 'run') return;
    const now = Date.now(), ph = st.phases[st.i];
    if (now >= st.until) {
      if (st.i + 1 < st.phases.length) {
        st.i++; st.until = now + st.phases[st.i].sec * 1000; sessionNotif();
        if (S.settings.vibrate) vib(st.phases[st.i].sw ? [200, 100, 200] : [300]);
      } else {
        const s = SC().byId(st.id);
        S.active.stretchLog.push({ id: st.id, group: s.group, sec: st.phases.filter(p => !p.sw).reduce((a, p) => a + p.sec, 0) });
        st.phase = 'done'; save(); if (S.settings.vibrate) vib([500]); renderTimerBar(); sessionNotif(); return;
      }
    }
    const left = Math.ceil((st.until - now) / 1000), a = $('#stNum'), b = $('#stPh');
    if (a) a.textContent = left + '″'; if (b) b.textContent = st.phases[st.i].label;
  }
  // Nell'APK la fine del recupero viene anche programmata come notifica di sistema,
  // attiva solo quando l'app va in secondo piano o lo schermo si spegne.
  // Notifica fissa della seduta (solo APK): esercizio, carico e cronometro di recupero o di seduta
  function sessionInfo() {
    const a = S && S.active; if (!a) return null;
    let cur = null, si = 0;
    for (const e of a.entries) { const k = e.sets.findIndex(x => !x.done); if (k >= 0) { cur = e; si = k; break; } }
    const ex = cur && S.exercises[cur.exId];
    const st = cur && cur.sets[si];
    const tgt = ex && st ? ex.name + (num(st.reps) > 0 ? ' · ' + (num(st.load) > 0 || ex.loadType !== 'reps' ? loadLabel(ex, num(st.load) || 0) + ' × ' : '') + num(st.reps) : '') : 'Seduta completata';
    const serie = ex ? 'Serie ' + (si + 1) + ' di ' + cur.sets.length : '';
    const start = new Date(a.startedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    const info = { sessionStart: a.startedAt, setTitle: tgt, setText: (serie ? serie + ' · ' : '') + 'seduta dalle ' + start };
    Object.assign(info, stretchNotif());
    if (rest && !rest.fired) return Object.assign(info, { mode: 'rest', base: rest.end, title: 'Poi: ' + tgt, text: info.setText });
    return Object.assign(info, { mode: 'set' });
  }
  // Promemoria dello stretching nella notifica aperta: proposto, in corso o fatto (non quando hai scelto di riposare)
  function stretchNotif() {
    const st = rest && rest.st; if (!st || !st.id || !window.StretchCat) return {};
    if (rest.fired && st.phase !== 'run') return {};
    const s = SC().byId(st.id); if (!s) return {};
    const g = (SC().GNAME[s.group] || '').toUpperCase(), dur = s.sides > 1 ? '30″ per lato' : '30″';
    const o = st.phase === 'run' ? { stLabel: 'STRETCHING IN CORSO · ' + g, stSub: (st.phases && st.phases[st.i] ? st.phases[st.i].label + ' · ' : '') + dur }
      : st.phase === 'done' ? { stLabel: 'STRETCHING FATTO · ' + g, stSub: 'Ora riposa fino alla prossima serie' }
      : st.phase === 'suggest' ? { stLabel: 'STRETCHING · ' + g, stSub: dur + ' · apri l\'app per iniziare' } : null;
    if (!o) return {};
    o.stName = s.name;
    const img = stretchImg(s.id); if (img) o.stImg = img;
    return o;
  }
  // Miniatura dell'omino per la notifica: SVG disegnato fuori schermo e convertito in PNG una volta per allungamento
  const stImgs = {};
  function stretchImg(id) {
    if (stImgs[id] !== undefined) return stImgs[id];
    stImgs[id] = null;
    if (!NAT || !window.Omino) return null;
    try {
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-2000px;top:0;width:300px;height:300px';
      document.body.appendChild(host);
      if (!Omino.mount(host, 'st_' + id, { still: true })) { host.remove(); return null; }
      const svg = host.querySelector('svg'); svg.setAttribute('width', '300'); svg.setAttribute('height', '300');
      // inquadratura stretta sull'omino (il disegno occupa solo una parte del riquadro 600×600)
      try {
        // solo omino e attrezzi (i gruppi <g> del disegno), non la linea del pavimento che attraversa tutto
        const R = svg.getBoundingClientRect(), k = 600 / R.width; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        const world = svg.querySelector(':scope > g');
        for (const g of world ? world.children : []) { if (g.tagName !== 'g') continue; const r = g.getBoundingClientRect(); if (!r.width) continue;
          x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); }
        const bb = { x: (x0 - R.left) * k, y: (y0 - R.top) * k, width: (x1 - x0) * k, height: (y1 - y0) * k };
        const m = 40, side = Math.max(bb.width, bb.height) + 2 * m;
        const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
        if (bb.width > 10 && bb.width < 1e6) svg.setAttribute('viewBox', [cx - side / 2, cy - side / 2, side, side].map(v => v.toFixed(1)).join(' '));
      } catch (e) {}
      const xml = new XMLSerializer().serializeToString(svg); host.remove();
      const im = new Image();
      im.onload = () => {
        try {
          const c = document.createElement('canvas'); c.width = c.height = 192;
          const x = c.getContext('2d'); x.fillStyle = '#F5F7FC'; x.beginPath();
          if (x.roundRect) x.roundRect(0, 0, 192, 192, 22); else x.rect(0, 0, 192, 192); x.fill();
          x.drawImage(im, 4, 4, 184, 184);
          stImgs[id] = c.toDataURL('image/png').split(',')[1]; sessionNotif();
        } catch (e) {}
      };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    } catch (e) {}
    return null;
  }
  function sessionNotif() { if (NAT && NAT.setSession) NAT.setSession(S && S.settings.notify && S.active ? sessionInfo() : null); }
  function restChanged() {
    sessionNotif();
    if (!NAT) return;
    NAT.setRest(rest && !rest.fired ? { end: rest.end, label: rest.label, enabled: !!S.settings.notify } : null);
  }
  function ensureTick() {
    if (tickHandle) return;
    tickHandle = setInterval(tick, 250);
  }
  function tick() {
    if (!S || (!S.active && !rest)) { clearInterval(tickHandle); tickHandle = null; renderTimerBar(); return; }
    if (rest && !rest.fired && Date.now() >= rest.end) { rest.fired = true; rest.firedAt = Date.now(); onRestEnd(); }
    if (rest && rest.st) stretchTick();
    if (rest && rest.fired && Date.now() - rest.firedAt > 15000 && !(rest.st && rest.st.phase === 'run')) { rest = null; renderTimerBar(); }
    updateTimerBar();
  }
  function ringSVG(size, stroke, id) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r;
    return `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${stroke}"/>
      <circle id="${id}" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${C.orange}" stroke-width="${stroke}" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-c="${c}"/></svg>`;
  }
  function renderTimerBar() {
    const tb = $('#timerbar');
    if (!S || !S.active) { tb.classList.remove('show'); tb.innerHTML = ''; return; }
    tb.classList.add('show');
    tb.innerHTML = `<div class="tb">
      <div class="ring" data-act="bigRing" title="Ingrandisci">${ringSVG(56, 6, 'ringArc')}<div class="rv" id="restNum" style="font-size:17px">–</div></div>
      <div class="grow"><div id="restLabel" style="font-size:14px;font-weight:500"></div><div class="elapsed" id="elapsed"></div></div>
      <div class="row" id="restBtns" style="gap:4px">
        <button class="btn small" data-act="restAdd" data-d="-30">−30</button>
        <button class="btn small" data-act="restAdd" data-d="30">+30</button>
        <button class="btn small icon" data-act="restStop" aria-label="Ferma">${ICON.x}</button>
      </div></div>${stretchPanel()}`;
    updateTimerBar(); mountStretchThumb();
  }
  function setArc(id, frac) {
    const a = document.getElementById(id); if (!a) return;
    const c = Number(a.dataset.c);
    a.setAttribute('stroke-dashoffset', String(c * (1 - Math.max(0, Math.min(1, frac)))));
  }
  function updateTimerBar() {
    const n = $('#restNum');
    const big = $('#bigNum'), bigLab = $('#bigLabel');
    if (!n && !big) return;
    const el = $('#elapsed'), lab = $('#restLabel'), btns = $('#restBtns');
    if (S.active && el) el.textContent = 'Seduta ' + hms((Date.now() - S.active.startedAt) / 1000);
    let txt = '–', label = 'Nessun recupero', frac = 0, done = false;
    if (rest) {
      const left = (rest.end - Date.now()) / 1000;
      if (rest.fired) { txt = 'Vai'; label = 'Recupero finito'; frac = 1; done = true; }
      else { txt = mmss(Math.ceil(left)); label = 'Recupero · ' + rest.label; frac = left / rest.total; }
    }
    for (const [num, l] of [[n, lab], [big, bigLab]]) {
      if (num) { num.textContent = txt; num.classList.toggle('done', done); }
      if (l) l.textContent = label;
    }
    if (btns) btns.style.visibility = rest ? 'visible' : 'hidden';
    setArc('ringArc', frac); setArc('bigArc', frac);
  }
  function bigRingModal() {
    openModal(`<div class="sheet-head"><h2>Recupero</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
      <div class="bigring"><div class="ring">${ringSVG(250, 16, 'bigArc')}<div class="rv" id="bigNum">–</div></div>
      <div id="bigLabel" class="muted" style="margin-top:12px"></div></div>
      <div class="grid3"><button class="btn" data-act="restAdd" data-d="-30">−30 s</button><button class="btn" data-act="restAdd" data-d="30">+30 s</button>
      <button class="btn" data-act="restStop">Salta</button></div>`);
    updateTimerBar();
  }
  function onRestEnd() {
    const st = S.settings;
    sessionNotif();
    if (NAT) {
      if (NAT.isBackground()) return; // ci pensa la notifica programmata
      NAT.setRest(null);
    }
    if (st.vibrate) vib([350, 150, 350, 150, 700]);
    if (st.sound) beep([880, 880, 1320], 0.18);
    if (!NAT && st.notify && document.hidden && swReg && 'Notification' in window && Notification.permission === 'granted') {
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
    if (NAT) { if (S.settings.wakeLock && S.active) NAT.keepAwake(true); return; }
    if (!S.settings.wakeLock || !S.active || !('wakeLock' in navigator)) return;
    try { wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
  }
  function releaseWakeLock() { if (NAT) NAT.keepAwake(false); try { wakeLock && wakeLock.release(); } catch (e) {} wakeLock = null; }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { if (S && S.active) acquireWakeLock(); tick(); }
    else if (S) save(true);
  });

  // ---------- Metronomo ----------
  function openMetro(exId, custom) {
    const ex = S.exercises[exId];
    const phases = (!custom && ex.tempo && ex.tempo.length) ? ex.tempo : null;
    if (!phases) {
      openModal(`<div class="sheet-head"><h2>Metronomo</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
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
    openModal(`<div class="sheet-head"><h2>${esc(ex.name)}</h2><button class="btn icon small" data-act="metroStop">${ICON.x}</button></div>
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
    if (S.settings.vibrate) vib(i === 0 ? [120] : [60]);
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
    const cur = S.block.currentWeek || 1;
    const wk = Math.min(ui.schedaWeek || cur, p.weeks);
    const ed = ui.schedaEdit;
    const progOpts = S.programs.map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
    const segs = Array.from({ length: p.weeks }, (_, i) => {
      const w = i + 1, cls = [w < cur ? 'done' : '', w === wk ? 'cur' : '', p.deloadWeek === w ? 'deload' : ''].join(' ');
      return `<button class="${cls}" data-act="schedaWeek" data-w="${w}" aria-label="Settimana ${w}"></button>`;
    }).join('');
    const nextId = nextDayId();
    ui.schedaOpen = ui.schedaOpen || {};
    const days = p.days.map((d, di) => {
      const st = dayStyle(d), done = dayDone(d.id, wk);
      const open = ui.schedaOpen[d.id] != null ? ui.schedaOpen[d.id] : (ed || d.id === nextId);
      const items = d.items.map((it, ii) => {
        const ex = S.exercises[it.exId] || { name: it.exId, loadType: 'load' };
        const t = it.weeks[wk - 1] || it.weeks[it.weeks.length - 1];
        const short = t && t.skip ? 'Non in questa settimana' : t ? (t.plan && t.plan.length ? planText(ex, t.plan) : `${t.sets} × ${t.reps || '?'}${t.load != null && (ex.loadType !== 'reps' || t.load) ? ' · ' + loadLabel(ex, t.load) : ''}`) : '';
        const extra = [it.rpe ? 'RPE ' + it.rpe : '', t && t.note, it.note].filter(Boolean).join(' · ');
        return `<div class="sc-ex" ${ed ? `data-act="editItem" data-d="${di}" data-i="${ii}"` : ''}>
          <span class="sc-n" style="color:${[C.red, C.pink, C.orange].includes(st.bg) ? st.bg : C.orange}">${String(ii + 1).padStart(2, '0')}</span>
          <div class="grow"><div class="sc-name">${esc(ex.name)}</div><div class="sc-t">${esc(short)}</div>${extra ? `<div class="sc-x">${esc(extra)}</div>` : ''}</div>
          ${ed ? `<button class="btn icon small ghost" data-act="moveItem" data-d="${di}" data-i="${ii}" data-dir="-1" aria-label="Sposta su">↑</button><span class="sc-go">›</span>` : ''}
        </div>`;
      }).join('');
      return `<details class="sc-day" data-day="${d.id}" ${open ? 'open' : ''}>
        <summary><span class="sc-ic" style="background:${st.bg};color:${st.fg}">${pictoSVG(dayIcon(d), st.fg, st.ac)}</span>
          <div class="grow"><div class="sc-dn">${esc(d.name)}${done ? ' <span class="sc-done">fatto</span>' : ''}</div>
          <div class="sc-dk">${esc(d.kind || '')}${d.kind ? ' · ' : ''}${weekItems(d, wk).length} ${weekItems(d, wk).length === 1 ? 'esercizio' : 'esercizi'} · circa ${estMinutes(d, wk)} min</div></div>
          <span class="sc-chev" aria-hidden="true"></span></summary>
        <div class="sc-body">${items || '<div class="empty">Nessun esercizio</div>'}
          ${ed ? `<div class="grid2" style="margin-top:10px"><button class="btn small" data-act="addItem" data-d="${di}">+ Esercizio</button><button class="btn small ghost" data-act="editDay" data-d="${di}">Modifica giorno</button></div>` : ''}</div>
      </details>`;
    }).join('');
    return `
      <div class="row between"><h1>Scheda</h1>
        <button class="btn small ${ed ? 'primary' : ''}" data-act="toggleSchedaEdit">${ed ? 'Fatto' : 'Modifica'}</button></div>
      ${S.programs.length > 1 ? `<select data-act="pickProgram" style="margin-bottom:10px">${progOpts}</select>` : ''}
      <div class="sc-head">
        <div class="row between"><div><div class="sc-k">La tua scheda</div><div class="sc-title">${esc(p.name)}</div></div>
          ${ed ? '<button class="btn small" data-act="editProgram">Impostazioni</button>' : ''}</div>
        <div class="sc-meta">${p.weeks} settimane${p.deloadWeek ? ' · scarico in S' + p.deloadWeek : ''}${S.block.startDate ? ' · iniziata il ' + dateIT(S.block.startDate) : ''}</div>
        <div class="sc-wk"><span>Settimana <b>${wk}</b> / ${p.weeks}${p.deloadWeek === wk ? ' · scarico' : ''}${wk !== cur ? ` <button class="linkbtn" data-act="schedaWeek" data-w="${cur}">torna alla ${cur}</button>` : ' · in corso'}</span></div>
        <div class="segs">${segs}</div>
      </div>
      ${ed ? '<p class="small muted" style="margin:6px 2px 10px">Tocca un esercizio per cambiare serie, ripetizioni e carichi.</p>' : ''}
      <div class="sc-days">${days}</div>
      ${ed ? `<button class="btn block" data-act="addDay">+ Giorno</button>` : ''}
      <details class="sc-more" ${ui.schedaMore ? 'open' : ''}><summary>Esercizi e altre schede<span class="sc-chev" aria-hidden="true"></span></summary>
        <div class="sc-body">
          <div class="grid2"><button class="btn" data-act="library">Libreria esercizi</button><button class="btn" data-act="newExercise">Nuovo esercizio</button></div>
          <div class="grid2" style="margin-top:8px"><button class="btn" data-act="newProgram">Nuova scheda</button><button class="btn" data-act="exportProgram">Esporta scheda</button></div>
          <button class="btn ghost block" data-act="importProgram" style="margin-top:8px">Importa scheda da file</button>
        </div></details>`;
  }

  function editItemModal(di, ii) {
    const p = program(); const d = p.days[di]; const it = d.items[ii];
    const ex = S.exercises[it.exId];
    const weeks = Array.from({ length: p.weeks }, (_, w) => it.weeks[w] || { sets: 3, reps: 10, load: null, note: '' });
    openModal(`<div class="sheet-head"><h2>${esc(ex ? ex.name : 'Esercizio')}</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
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
    openModal(`<div class="sheet-head"><h2>Giorno</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
      <label class="f">Nome</label><input type="text" id="dayName" value="${esc(d.name)}">
      <label class="f">Tipo (es. Forza, Volume)</label><input type="text" id="dayKind" value="${esc(d.kind || '')}">
      <label class="f">Icona</label>
      <div class="chips">${[['', 'Automatica'], ['upper', 'Distensione'], ['lower', 'Stacco'], ['push', 'Panca'], ['pull', 'Trazione'], ['legs', 'Squat'], ['free', 'Libera']].map(([k, l]) => `<span class="chip ${(d.icon || '') === k ? 'on' : ''}" data-act="pickDayIcon" data-v="${k}">${l}</span>`).join('')}</div>
      <div class="grid3" style="margin-top:14px">
        <button class="btn" data-act="moveDay" data-d="${di}" data-dir="-1">↑ Su</button>
        <button class="btn danger" data-act="deleteDay" data-d="${di}">Elimina</button>
        <button class="btn primary" data-act="saveDay" data-d="${di}">Salva</button></div>`);
  }

  function goalRow(g) {
    return `<div class="row goalrow" style="margin-top:6px"><select class="gEx grow">${exOptions(g.exId, true)}</select>
      <input type="text" inputmode="decimal" class="gL" value="${g.load === '' || g.load == null ? '' : fmt(g.load, 2)}" placeholder="kg" style="width:72px">
      <input type="text" inputmode="numeric" class="gR" value="${g.reps || ''}" placeholder="rip" style="width:58px">
      <button class="btn icon small ghost" data-act="delGoalRow" aria-label="Togli">${ICON.x}</button></div>`;
  }
  function editProgramModal() {
    const p = program();
    openModal(`<div class="sheet-head"><h2>Impostazioni scheda</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
      <label class="f">Nome</label><input type="text" id="pName" value="${esc(p.name)}">
      <div class="grid2"><div><label class="f">Settimane</label><input type="text" inputmode="numeric" id="pWeeks" value="${p.weeks}"></div>
      <div><label class="f">Settimana di scarico</label><input type="text" inputmode="numeric" id="pDeload" value="${p.deloadWeek || ''}" placeholder="nessuna"></div></div>
      <label class="f">Data di inizio del blocco</label><input type="date" id="pStart" value="${S.block.startDate || ''}">
      <label class="f">Obiettivi del blocco (esercizio, carico, ripetizioni)</label>
      <div id="goalsBox">${(p.goals || []).map(goalRow).join('')}</div>
      <button class="btn small" data-act="addGoalRow" style="margin-top:8px">+ Obiettivo</button>
      <div class="grid2" style="margin-top:14px">
        <button class="btn danger" data-act="deleteProgram" ${S.programs.length < 2 ? 'disabled' : ''}>Elimina scheda</button>
        <button class="btn primary" data-act="saveProgram">Salva</button></div>`);
  }

  function exerciseModal(id) {
    const isNew = !id;
    const ex = isNew ? { id: '', name: '', aliases: [], primary: [], secondary: [], type: 'iso', equip: 'manubri', unit: 'kg', bw: false, loadType: 'load', step: 2.5, bar: null, tempo: null, rest: null, validFrom: null, mediaUrl: '', notes: '' } : S.exercises[id];
    const chips = (field) => D.MUSCLES.map(m => `<span class="chip ${ex[field].includes(m) ? 'on' : ''}" data-act="toggleChip" data-group="${field}" data-v="${esc(m)}">${esc(m)}</span>`).join('');
    const sel = (idv, opts, v) => `<select id="${idv}">${opts.map(([k, l]) => `<option value="${k}" ${String(v) === String(k) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    openModal(`<div class="sheet-head"><h2>${isNew ? 'Nuovo esercizio' : 'Esercizio'}</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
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
      <label class="f">Animazione</label>
      <select id="exAnim"><option value="">${window.Anim && Anim.MAP[ex.id] ? 'Automatica (' + esc(Anim.DEF[Anim.MAP[ex.id].split('|')[0]].name) + ')' : 'Nessuna'}</option>
        ${window.Anim ? Object.entries(Anim.DEF).map(([k, d]) => `<option value="${k}" ${ex.anim === k ? 'selected' : ''}>${esc(d.name)}</option>`).join('') : ''}</select>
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
    const we = L.addDays(L.todayISO(), ui.muscleOffset * 7);
    const ws = L.addDays(we, -6);
    const spm = L.setsPerMuscle(S, ws, we);
    const [lo, hi] = S.settings.setsRange || [10, 20];
    const withData = id => L.exerciseHistory(S, id).length > 0;
    const groups = D.MUSCLES.filter(m => exList().some(e => (e.primary || []).includes(m) && withData(e.id)));
    if (!ui.progMuscle || !D.MUSCLES.includes(ui.progMuscle)) ui.progMuscle = groups.includes('Petto') ? 'Petto' : groups[0];
    const exs = exList().filter(e => (e.primary || []).includes(ui.progMuscle) && withData(e.id)).map(e => ({ e, t: trend(e.id) })).filter(x => x.t);
    if (!ui.progEx || !S.exercises[ui.progEx]) ui.progEx = exs[0] ? exs[0].e.id : null;

    const rows = exs.map(({ e, t }) => `<div class="exrow ${ui.progEx === e.id ? 'on' : ''}" data-act="pickProgRow" data-id="${e.id}">
        <div><div class="nm">${esc(e.name)}</div><small>${t.n} sedute</small></div>${sparkSVG(t.series)}
        <div class="v">${fmt(t.cur, 0)}<small>${deltaHTML(t.delta)}</small></div></div>`).join('');

    return `${header()}
      <h1>Progressi</h1>
      ${liftsHTML()}
      <h2>Muscoli allenati</h2>
      <div class="card">
        <div class="row between" style="margin-bottom:6px"><button class="btn icon small" data-act="muscleWeek" data-d="-1" aria-label="Settimana precedente">‹</button>
          <b class="disp" style="font-size:15px">${ui.muscleOffset === 0 ? 'Ultimi 7 giorni' : dateIT(ws, false) + ' – ' + dateIT(we, false)}</b>
          <button class="btn icon small" data-act="muscleWeek" data-d="1" ${ui.muscleOffset >= 0 ? 'disabled' : ''} aria-label="Settimana successiva">›</button></div>
        ${bodyMapHTML(spm, lo, hi, ui.progMuscle)}
        <small>Serie dure a settimana per muscolo (i secondari contano mezza serie). Fascia indicativa per l'ipertrofia: ${lo}-${hi}. Tocca un muscolo per i suoi esercizi.</small>
      </div>
      <h2>Esercizi per gruppo</h2>
      <div class="chips scroll" id="muscleChips">${[ui.progMuscle].concat(D.MUSCLES.filter(m => groups.includes(m) && m !== ui.progMuscle)).filter(Boolean).map(m => `<span class="chip ${ui.progMuscle === m ? 'on' : ''}" data-act="pickMuscle" data-m="${esc(m)}">${esc(m)} <span style="opacity:.7">${fmt(spm[m] || 0)}</span></span>`).join('')}</div>
      <div class="card" style="margin-top:8px">${rows || `<div class="empty">Nessun dato per ${esc(ui.progMuscle || '')}</div>`}
        ${rows ? '<small>1RM stimato migliore del blocco (ripetizioni totali per gli esercizi a corpo libero) e variazione dall\'inizio del blocco.</small>' : ''}</div>
      <div id="exDetail">${ui.progEx ? exerciseDetailHTML(S.exercises[ui.progEx]) : ''}</div>
      <h2>Pagella del blocco</h2>
      <div class="card">${goalsHTML()}</div>
      <div class="card">${blockSummaryHTML()}</div>
      <h2>Calendario</h2>
      <div class="card">${calendarHTML()}</div>
      <h2>Peso corporeo</h2>
      <div class="card">
        <div class="grid3"><input type="text" inputmode="decimal" id="bwInput" placeholder="kg"><input type="date" id="bwDate" value="${L.todayISO()}"><button class="btn primary" data-act="addBw">Aggiungi</button></div>
        ${S.bodyweight.length ? '<div class="chart-box small" style="margin-top:10px"><canvas id="bwChart"></canvas></div>' : '<div class="empty">Nessuna misura</div>'}
        ${S.bodyweight.length ? `<div class="sep"></div>${S.bodyweight.slice(-5).reverse().map(b => `<div class="row between"><span>${dateIT(b.date)}</span><span class="row">${fmt(b.kg)} kg <button class="btn small ghost icon" data-act="delBw" data-date="${b.date}" aria-label="Elimina">${ICON.x}</button></span></div>`).join('')}` : ''}
      </div>`;
  }

  function exerciseDetailHTML(ex) {
    if (!ex) return '';
    let hist = L.exerciseHistory(S, ex.id);
    if (!ui.progImported) hist = hist.filter(h => !h.imported);
    const pr = L.personalRecords(hist);
    const stall = L.stallInfo(hist.filter(h => !h.imported), S.settings.stallThreshold);
    const isReps = ex.loadType === 'reps';
    const metrics = METRICS.filter(([k]) => !isReps || ['totalReps', 'repsAtTop'].includes(k));
    if (!metrics.find(m => m[0] === ui.progMetric)) ui.progMetric = metrics[0][0];
    const b = bw();
    return `<h2>${esc(ex.name)}</h2>
      <div class="chips scroll" style="margin-bottom:8px">${metrics.map(([k, l]) => `<span class="chip ${ui.progMetric === k ? 'on' : ''}" data-act="progMetric" data-m="${k}">${l}</span>`).join('')}</div>
      <div class="card"><div class="chart-box"><canvas id="progChart"></canvas></div>
        <label class="switch" style="padding-bottom:0"><span><small>Includi le tappe storiche importate</small></span><input type="checkbox" data-act="progImported" ${ui.progImported ? 'checked' : ''}></label>
        ${ex.bw && !b ? '<div class="hint warn">Imposta il peso corporeo in Altro: senza, l\'1RM delle trazioni usa solo la zavorra.</div>' : ''}
        ${ex.validFrom ? `<small>Dati dal ${dateIT(ex.validFrom)}: prima non confrontabili.</small>` : ''}
      </div>
      ${hist.length ? `<div class="stats">
        ${!isReps ? `<div class="stat"><div class="v">${fmt(pr.e1rm.value)}</div><div class="k">1RM stimato · ${dateIT(pr.e1rm.date)}</div></div>
        <div class="stat"><div class="v">${loadLabel(ex, pr.topLoad.value)} × ${pr.topLoad.reps}</div><div class="k">Carico max · ${dateIT(pr.topLoad.date)}</div></div>` : ''}
        ${!isReps && b && !ex.bw ? `<div class="stat"><div class="v">${fmt(pr.e1rm.value / b, 2)}×</div><div class="k">Forza relativa (1RM / peso)</div></div>` : ''}
        <div class="stat"><div class="v">${pr.maxReps.value}</div><div class="k">Rip. max in una serie</div></div>
        <div class="stat"><div class="v">${hist.length}</div><div class="k">Sedute registrate</div></div>
      </div>` : ''}
      ${stall.stalled ? `<div class="hint warn" style="margin-top:8px">Nessun miglioramento da ${stall.since} sedute.</div>` : ''}
      <div class="card tight" style="margin-top:8px">${hist.slice(-8).reverse().map(h => `<div class="list-item"><div class="grow">${esc(setsString(ex, h.sets))}<br><small>${dateIT(h.date)}${h.imported ? ' · storico' : ''}</small></div>
        ${!isReps ? `<span class="badge">${fmt(h.metrics.e1rm)}</span>` : ''}</div>`).join('') || '<div class="empty">Nessun dato</div>'}</div>`;
  }

  function goalsHTML() {
    const p = program();
    const goals = (p && p.goals) || [];
    if (!goals.length) return '<div class="empty" style="padding:8px 0">Nessun obiettivo. Aggiungili in Scheda → Impostazioni.</div>';
    const start = S.block.startDate || '0000';
    const out = goals.map(g => {
      const ex = S.exercises[g.exId]; if (!ex) return '';
      const h = L.exerciseHistory(S, g.exId).filter(x => !x.imported && x.date >= start);
      const hit = h.find(x => x.sets.some(s => Number(s.load) >= g.load && Number(s.reps) >= g.reps));
      const target = L.e1rm(L.effectiveLoad(ex, g.load, bw()), g.reps, 10);
      const best = h.length ? Math.max(...h.map(x => x.metrics.e1rm)) : 0;
      const pct = hit ? 100 : target ? Math.min(99, best / target * 100) : 0;
      return `<div class="goal ${hit ? 'ok' : ''}"><div class="row between"><span><b>${esc(ex.name)}</b> · ${loadLabel(ex, g.load)} × ${g.reps}</span>
        ${hit ? `<span class="badge pr">Raggiunto ${dateIT(hit.date, false)}</span>` : `<small>${fmt(pct, 0)}%</small>`}</div>
        <div class="bar"><i style="width:${pct}%"></i></div></div>`;
    }).join('');
    const stalled = mainProgramExercises().filter(id => L.stallInfo(L.exerciseHistory(S, id).filter(h => !h.imported), S.settings.stallThreshold).stalled);
    return `<h3 class="disp" style="font-size:16px">Obiettivi</h3>${out}
      ${stalled.length ? `<div class="sep"></div><h3 class="disp" style="font-size:16px">In stallo</h3><div class="chips" style="margin-top:8px">${stalled.map(id => `<span class="chip" data-act="goProg" data-ex="${id}">${esc(exName(id))}</span>`).join('')}</div>
        <small>Fermi da ${S.settings.stallThreshold} o più sedute: candidati a un cambio di variante o di ripetizioni nel prossimo blocco.</small>` : ''}`;
  }
  function mainProgramExercises() { const p = program(); return p ? [...new Set(p.days.flatMap(d => d.items.map(i => i.exId)))] : []; }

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
    Chart.defaults.color = cssVar('--muted') || '#5B6685';
    Chart.defaults.borderColor = cssVar('--line') || '#DCE0E8';
    Chart.defaults.font.family = 'Jost, system-ui, sans-serif';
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
            label: labelMap[key], data: vals, borderColor: C.orange, backgroundColor: 'rgba(255,106,0,.12)', fill: true, cubicInterpolationMode: 'monotone',
            pointRadius: hist.map((h, i) => isPr[i] ? 5 : 3),
            pointBackgroundColor: hist.map((h, i) => isPr[i] ? C.yellow : h.imported ? (cssVar('--muted') || '#888') : C.orange),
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
        data: { labels: list.map(x => dateIT(x.date)), datasets: [{ data: list.map(x => x.kg), borderColor: C.pink, pointBackgroundColor: C.pink, tension: .25, pointRadius: 3 }] },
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

      <h2>Aspetto</h2>
      <div class="card"><label class="f" style="margin-top:0">Tema</label>
        <select data-setting="theme">${[['auto', 'Automatico (come il telefono)'], ['light', 'Chiaro'], ['dark', 'Scuro']].map(([v, l]) => `<option value="${v}" ${(st.theme || 'auto') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <label class="f">Sagoma della mappa muscolare</label>
        <select data-setting="body">${[['m', 'Uomo'], ['f', 'Donna']].map(([v, l]) => `<option value="${v}" ${(st.body || 'm') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>

      <h2>Durante la seduta</h2>
      <div class="card">
        ${tgl('vibrate', 'Vibrazione a fine recupero', NAT ? '' : 'Funziona con lo schermo acceso')}
        ${tgl('wakeLock', 'Schermo sempre acceso durante la seduta', 'Consuma un po\' più batteria')}
        ${tgl('sound', 'Suono a fine recupero')}
        ${NAT ? tgl('notify', 'Notifica a fine recupero con schermo spento', 'Suona e vibra anche con il telefono bloccato o l\'app in secondo piano')
              : tgl('notify', 'Notifica se l\'app è in secondo piano', 'Non garantita: Android può sospendere la pagina')}
        <div class="grid2" style="margin-top:6px"><button class="btn small" data-act="testVibrate">Prova vibrazione</button><button class="btn small" data-act="testRest">Prova recupero 5 s</button></div>
        ${NAT ? '<button class="btn small block" style="margin-top:8px" data-act="testNotify">Prova notifica (blocca il telefono subito dopo)</button>' : ''}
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
        ${NAT ? `<small>Backup automatico a fine seduta e una volta a settimana in <b>Documenti/Palestra</b> (tiene gli ultimi 8).${st.lastAutoBackup ? ' Ultimo: ' + new Date(st.lastAutoBackup).toLocaleDateString('it-IT') + '.' : ''}${st.lastAutoBackupError && !st.lastAutoBackup ? ' Non riuscito: ' + esc(st.lastAutoBackupError) : ''} Per cambiare telefono usa comunque "Esporta backup" e mandatelo su Drive o WhatsApp. Le GIF non sono incluse.</small>`
              : '<small>I dati stanno solo su questo telefono. Fai un backup ogni tanto: se cancelli i dati del browser o cambi telefono, è l\'unico modo per recuperarli. Le GIF non sono incluse nel backup.</small>'}
      </div>

      <h2>Ricomincia</h2>
      <div class="card stack">
        <button class="btn danger block" data-act="resetEmpty">Cancella tutto e parti da zero</button>
      </div>
      <h2>Scheda online</h2><div class="card stack">
        ${S.settings.packUrl ? `<p style="margin:0"><b>Collegata</b>${S.settings.packVersion ? ' · versione ' + esc(String(S.settings.packVersion)) : ''}${S.settings.packCheckedAt ? '<br><small>Ultimo controllo: ' + esc(new Date(S.settings.packCheckedAt).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + '</small>' : ''}${packPending() ? '<br><b>Nuova versione ' + esc(String(packPending().version)) + ' disponibile</b>' : ''}</p>
          <div class="row" style="gap:8px">${packPending() ? '<button class="btn primary small" data-act="applyPackNew">Applica</button>' : '<button class="btn small" data-act="checkPackNow">Controlla ora</button>'}<button class="btn small ghost" data-act="unlinkPack">Scollega</button></div>`
        : `<p style="margin:0">Scegli la tua scheda:</p>
          <div class="grid2">${SCHEDE.map(x => `<button class="btn" data-act="linkPack" data-url="${x.url}">${x.label}</button>`).join('')}</div>
          <details><summary class="muted" style="font-size:13px;cursor:pointer">Oppure incolla un link</summary>
          <input type="url" id="packUrl" placeholder="Link del gist o del file della scheda" autocomplete="off" style="margin-top:8px"><button class="btn block" data-act="linkPack" style="margin-top:8px">Collega</button></details>
          <small>L'app controlla da sola se la scheda cambia e ti avvisa nella home. Sedute e storico non vengono mai toccati. Il link resta solo su questo telefono.</small>`}</div>
      ${NAT ? (() => { const u = upd(), notes = u ? updNotes(u, 6) : []; return `<h2>Versione</h2><div class="card stack">
        <p class="muted" style="margin:0">Installata: ${esc(VERSION)}</p>
        ${u ? `<p style="margin:0"><b>Disponibile la versione ${esc(u.version)}</b>. L'app la scarica e apre l'installazione di Android: conferma "Aggiorna", i dati restano.</p>${notes.length ? `<ul class="updnotes">${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
          <button class="btn primary block" data-act="doUpdate" data-upd-btn ${dlBusy ? 'disabled' : ''}>${dlBusy ? updProgressTxt() : 'Aggiorna'}</button><button class="btn small ghost block" data-act="openUpdate">Problemi? Scarica dal browser</button>` : ''}
        <button class="btn small block" data-act="checkUpdate">Controlla aggiornamenti</button></div>`; })() : ''}
      <p class="muted" style="text-align:center;font-size:12px">Palestra ${VERSION}${NAT ? ' · app Android' : ''} · ${DB.fallback ? 'archivio semplice' : 'archivio IndexedDB'}</p>`;
  }

  // ---------- WhatsApp ----------
  function whatsAppModal() {
    const p = program();
    openModal(`<div class="sheet-head"><h2>Importa da WhatsApp</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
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
    openModal(`<div class="sheet-head"><h2>Tutte le sedute</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
      ${list.map(sessionRow).join('') || '<div class="empty">Nessuna seduta</div>'}`);
  }
  function editSessionModal(id) {
    const s = S.sessions.find(x => x.id === id); if (!s) return;
    const p = program();
    const setsTxt = e => {
      const ex = S.exercises[e.exId];
      return e.sets.map(x => ex && ex.loadType === 'reps' && !x.load ? String(x.reps) : fmt(x.load, 2) + 'x' + x.reps + (x.rpe ? '@' + fmt(x.rpe) : '')).join(', ');
    };
    openModal(`<div class="sheet-head"><h2>${esc(sessionTitle(s))}</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
      <div class="grid2"><div><label class="f">Data</label><input type="date" id="esDate" value="${s.date}"></div>
      <div><label class="f">Giorno</label><select id="esDay"><option value="">${s.imported ? 'Storico' : 'Seduta libera'}</option>${s.dayId && dayById(s.dayId) && !(p && p.days.some(d => d.id === s.dayId)) ? `<option value="${s.dayId}" selected>${esc(dayById(s.dayId).name)} (scheda precedente)</option>` : ''}${p ? p.days.map(d => `<option value="${d.id}" ${d.id === s.dayId ? 'selected' : ''}>${esc(d.name)}</option>`).join('') : ''}</select></div></div>
      <label class="f">Serie: carico x rip @RPE, separate da virgole (es. 85x5, 85x5@8)</label>
      ${s.entries.map((e, k) => `<div class="card tight"><b>${esc(exName(e.exId))}</b>${e.note ? `<div class="muted" style="font-size:14px">${esc(e.note)}</div>` : ''}${e.sets.some(x => x.note) ? `<div class="muted" style="font-size:13px">${e.sets.map((x, n) => x.note ? 'Serie ' + (n + 1) + ': ' + esc(x.note) : '').filter(Boolean).join(' · ')}</div>` : ''}
        <input type="text" id="es${k}" value="${esc(setsTxt(e))}" style="margin-top:6px">${e.sets.some(x => x.gap != null || x.rest != null) ? `<div class="muted" style="font-size:13px;margin-top:4px">Tempi: ${e.sets.map((x, n) => 'S' + (n + 1) + ' ' + (x.gap != null ? mmss(x.gap) : '–') + (x.rest != null ? ' (rec. ' + mmss(x.rest) + ')' : '')).join(' · ')}</div>` : ''}</div>`).join('')}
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
    if (NAT) { NAT.shareFile(name, text).catch(e => toast('Esportazione non riuscita: ' + (e && e.message || e), 3500)); return; }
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
    const rows = [['data', 'giorno', 'settimana', 'esercizio', 'serie', 'carico', 'unita', 'ripetizioni', 'rpe', 'ora', 'tempo_dalla_serie_prima_s', 'recupero_timer_s', 'storico']];
    const hm = t => t ? new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
    for (const s of S.sessions) {
      for (const e of s.entries) {
        const ex = S.exercises[e.exId];
        e.sets.forEach((x, k) => rows.push([s.date, sessionTitle(s), s.week || '', exName(e.exId), k + 1, String(x.load).replace('.', ','), unitOf(ex), x.reps, x.rpe == null ? '' : String(x.rpe).replace('.', ','), hm(x.at), x.gap == null ? '' : x.gap, x.rest == null ? '' : x.rest, s.imported ? 'si' : '']));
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
    const anim = animBox(exId);
    if (anim) body = anim + `<div class="anim-cap">Animazione schematica · in rosa i muscoli che lavorano</div>` + body;
    else if (!m) body = `<div class="empty">Nessuna animazione per questo esercizio.<br>Puoi caricare una tua GIF dalla galleria: resta solo su questo telefono.</div>`;
    openModal(`<div class="sheet-head"><h2>${esc(ex.name)}</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
      ${body}
      ${ex.mediaUrl ? `<a class="btn block" href="${esc(ex.mediaUrl)}" target="_blank" rel="noopener" style="margin-top:10px;text-decoration:none">Apri il video collegato</a>` : ''}
      <a class="btn block" href="https://www.youtube.com/results?search_query=${encodeURIComponent(ex.name + ' esecuzione')}" target="_blank" rel="noopener" style="margin-top:10px;text-decoration:none">${ICON.play} Cerca un video dell'esecuzione</a>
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
    mountAnims($('#modalInner'));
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
  function pickExerciseModal(title, onPick, muscles, excludeId) {
    pickExerciseModal.cb = onPick;
    pickExerciseModal.muscles = muscles || null; pickExerciseModal.exclude = excludeId || null;
    openModal(`<div class="sheet-head"><h2>${esc(title)}</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
      <input type="text" id="exSearch" placeholder="Cerca..." autocomplete="off">
      ${muscles ? `<small>Solo esercizi per: <b>${esc(muscles.join(', '))}</b></small>` : ''}
      <div id="exPickList">${exPickList('')}</div>
      <button class="btn block" data-act="newExercise" style="margin-top:10px">+ Nuovo esercizio</button>`);
  }
  function groupedByMuscle(list, rowFn, idPrefix) {
    const groups = {};
    for (const e of list) { const m = (e.primary || [])[0] || 'Altro'; (groups[m] = groups[m] || []).push(e); }
    return D.MUSCLES.concat(['Altro']).filter(m => groups[m]).map(m => `<h2 ${idPrefix ? `id="${idPrefix}${L.normalize(m).replace(/ /g, '-')}"` : ''} style="margin:18px 0 4px">${esc(m)} <span style="opacity:.6">${groups[m].length}</span></h2>${groups[m].map(rowFn).join('')}`).join('');
  }
  function libraryList(q) {
    const n = L.normalize(q);
    const list = exList().filter(e => !n || L.normalize(e.name + ' ' + (e.aliases || []).join(' ')).includes(n));
    if (!list.length) return '<div class="empty">Nessun esercizio trovato</div>';
    const TYPE = { fond: 'fondamentale', multi: 'multiarticolare', iso: 'isolamento' };
    return groupedByMuscle(list, e => `<div class="list-item" data-act="editExercise" data-id="${e.id}" style="cursor:pointer"><div class="grow">${esc(e.name)}<br>
      <small>${TYPE[e.type] || ''} · ${esc(e.equip)}${(e.primary || []).length > 1 || (e.secondary || []).length ? ' · ' + esc((e.primary || []).slice(1).concat(e.secondary || []).join(', ')) : ''}</small></div><span class="muted">›</span></div>`, 'lib-');
  }
  function exPickList(q) {
    const n = L.normalize(q);
    const ms = pickExerciseModal.muscles, ex0 = pickExerciseModal.exclude;
    const list = exList().filter(e => e.id !== ex0 && (!ms || (e.primary || []).some(m => ms.includes(m))) && (!n || L.normalize(e.name + ' ' + (e.aliases || []).join(' ')).includes(n)));
    if (!list.length) return '<div class="empty">Nessun esercizio dello stesso gruppo. Creane uno nuovo.</div>';
    return groupedByMuscle(list, e => `<div class="list-item" data-act="pickEx" data-id="${e.id}" style="cursor:pointer"><div class="grow">${esc(e.name)}<br><small>${esc((e.primary || []).concat(e.secondary || []).join(', '))}</small></div></div>`);
  }

  // ======================================================================
  // Azioni (click)
  // ======================================================================
  const A = {
    sessToggle(el) { const i = +el.dataset.e; ui.sessOpen = ui.sessOpen === i ? null : i; ui.sessionMenu = null; haptic(); renderKeepScroll();
      if (ui.sessOpen === i) setTimeout(() => { const c = $('#ex-' + i); if (c && c.getBoundingClientRect().top < 70) c.scrollIntoView({ behavior: 'smooth' }); }, 30); },
    previewDay(el) { ui.preview = el.dataset.day; ui.previewOpen = null; render(); window.scrollTo(0, 0); },
    animView(el) {
      S.settings.animView = el.dataset.v; save(); haptic();
      $$('.anim-view .chip').forEach(c => c.classList.toggle('on', c.dataset.v === el.dataset.v));
      $$('[data-anim]').forEach(b => { b.innerHTML = ''; delete b.dataset.mounted; }); mountAnims(document);
    },
    previewToggle(el) { const k = +el.dataset.k; ui.previewOpen = ui.previewOpen === k ? null : k; haptic(); renderKeepScroll(); },
    previewBack() { ui.preview = null; render(); window.scrollTo(0, 0); },
    toggleSetNote(el) {
      const k = el.dataset.k; ui.noteOpen[k] = !ui.noteOpen[k]; renderKeepScroll();
      if (ui.noteOpen[k]) setTimeout(() => { const inp = $(`[data-set="${k}:note"]`); inp && inp.focus(); }, 30);
    },
    setWeekSeg(el) { S.block.currentWeek = +el.dataset.w; haptic(); save(); renderKeepScroll(); },
    goProg(el) {
      const id = el.dataset.ex;
      ui.tab = 'prog';
      if (id && S.exercises[id]) { ui.progEx = id; ui.progMuscle = (S.exercises[id].primary || [])[0] || ui.progMuscle; }
      renderNav(); render();
      setTimeout(() => { const d = $(id ? '#exDetail' : '#main'); d && d.scrollIntoView({ behavior: 'smooth' }); }, 60);
    },
    pickMuscle(el) {
      ui.progMuscle = el.dataset.m; ui.progEx = null; haptic(); renderKeepScroll();
    },
    pickProgRow(el) {
      ui.progEx = el.dataset.id; renderKeepScroll();
      setTimeout(() => { const d = $('#exDetail'); d && d.scrollIntoView({ behavior: 'smooth' }); }, 60);
    },
    bigRing() { bigRingModal(); },
    addGoalRow() { $('#goalsBox').insertAdjacentHTML('beforeend', goalRow({ exId: '', load: '', reps: '' })); },
    delGoalRow(el) { el.closest('.goalrow').remove(); },
    tab(el) { ui.preview = null; ui.tab = el.dataset.tab; ui.sessionMenu = null; renderNav(); render(); window.scrollTo(0, 0); },
    closeModal() { closeModal(); },
    confirmYes() { const r = confirmResolve; confirmResolve = null; closeModal(); r && r(true); },
    confirmNo() { const r = confirmResolve; confirmResolve = null; closeModal(); r && r(false); },

    welcomeEmpty() {
      openModal(`<div class="sheet-head"><h2>Benvenuto/a</h2></div>
        <label class="f">Nome</label><input type="text" id="wName">
        <label class="f">Peso corporeo (kg, facoltativo)</label><input type="text" inputmode="decimal" id="wBw">
        <label class="f">Sagoma della mappa muscolare</label><select id="wBody"><option value="f">Donna</option><option value="m">Uomo</option></select>
        <p class="muted">Partirai con la libreria degli esercizi e una scheda vuota da riempire nella sezione Scheda.</p>
        <button class="btn primary block" data-act="welcomeEmptyGo">Inizia</button>`);
    },
    welcomeEmptyGo() {
      const st = D.emptyState($('#wName').value.trim());
      const b = num($('#wBw').value);
      st.settings.body = $('#wBody').value;
      if (b) { st.settings.bodyweight = b; st.bodyweight.push({ date: L.todayISO(), kg: b }); }
      closeModal(); startApp(st); ui.tab = 'scheda'; ui.schedaEdit = true; renderNav(); render();
    },

    // allenamento
    toggleInterStretch(el) { S.settings.interStretch = !!el.checked; if (S.active) S.active.stretchOn = S.settings.interStretch; save(); haptic(); },
    stStart() {
      if (!rest || !rest.st) return; const s = window.StretchCat.byId(rest.st.id); if (!s) return;
      const ph = window.StretchCat.phases(s);
      Object.assign(rest.st, { phase: 'run', phases: ph, i: 0, until: Date.now() + ph[0].sec * 1000 }); haptic(); renderTimerBar(); sessionNotif();
    },
    stNext() { if (!rest || !rest.st) return; const st = rest.st; rest.st = newStretch(st.restSec, st.skip.concat(st.id ? [st.id] : []), st.id); haptic(); renderTimerBar(); sessionNotif(); },
    stRest() { if (rest && rest.st) { rest.st.phase = 'rest'; renderTimerBar(); sessionNotif(); } },
    stStop() { if (rest && rest.st) { rest.st.phase = 'suggest'; renderTimerBar(); sessionNotif(); } },
    stZoom(el) {
      const s = window.StretchCat.byId(el.dataset.id); if (!s) return;
      openModal(`<div class="sheet-head"><h2>${esc(s.name)}</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
        <div class="anim-box st-zoom"><div id="stZoomAnim" style="width:100%;height:100%"></div></div>
        <p style="margin:10px 0 4px">${esc(s.how)}</p><ul class="updnotes">${s.cues.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
        <p class="muted" style="font-size:13px">${s.sides > 1 ? '30″ per lato' : '30″'} · allunga: ${esc(window.StretchCat.GNAME[s.group])}</p>`);
      Omino.mount($('#stZoomAnim'), 'st_' + s.id, {});
    },
    async startDay(el) {
      const id = el.dataset.day;
      if (id && dayDone(id, S.block.currentWeek) && !(await confirmBox('Questo giorno risulta già fatto in questa settimana. Iniziarlo di nuovo?', 'Inizia'))) return;
      startSession(id);
    },
    toggleSet(el) { haptic(); toggleSet(+el.dataset.e, +el.dataset.s); sessionNotif(); },
    stepSet(el) {
      const e = S.active.entries[+el.dataset.e]; const s = e.sets[+el.dataset.s];
      const ex = S.exercises[e.exId]; const f = el.dataset.f; const d = +el.dataset.d; haptic();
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
      [arr[i], arr[j]] = [arr[j], arr[i]]; ui.sessionMenu = j; ui.sessOpen = j; ui.warmOpen = {}; save(); renderKeepScroll();
    },
    async removeEx(el) {
      if (!(await confirmBox('Togliere questo esercizio dalla seduta di oggi?', 'Togli'))) return;
      S.active.entries.splice(+el.dataset.e, 1); ui.sessionMenu = null; ui.sessOpen = null; ui.warmOpen = {}; save(); renderKeepScroll();
    },
    replaceEx(el) {
      const i = +el.dataset.e;
      const cur = S.exercises[S.active.entries[i].exId];
      pickExerciseModal('Sostituisci con', id => {
        const e = S.active.entries[i]; e.exId = id; e.target = e.target ? Object.assign({}, e.target, { load: null }) : null;
        closeModal(); ui.sessionMenu = null; save(); renderKeepScroll();
      }, cur && cur.primary && cur.primary.length ? cur.primary : null, cur && cur.id);
    },
    addExToSession() {
      pickExerciseModal('Aggiungi esercizio', id => {
        S.active.entries.push(makeEntry(id, null, null)); ui.sessOpen = S.active.entries.length - 1; closeModal(); save(); render();
        setTimeout(() => { const c = $('#ex-' + (S.active.entries.length - 1)); c && c.scrollIntoView({ behavior: 'smooth' }); }, 50);
      });
    },
    pickEx(el) { const cb = pickExerciseModal.cb; pickExerciseModal.cb = null; cb && cb(el.dataset.id); },
    sessionDate() {
      openModal(`<div class="sheet-head"><h2>Data della seduta</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
        <input type="date" id="sdDate" value="${S.active.date}"><button class="btn primary block" data-act="sessionDateSave" style="margin-top:10px">Salva</button>`);
    },
    sessionDateSave() { S.active.date = $('#sdDate').value || S.active.date; save(); closeModal(); render(); },
    finishSession() { finishSession(); },
    async discardSession() { if (await confirmBox('Annullare la seduta? Le serie segnate non verranno salvate.', 'Annulla seduta')) discardSession(); },
    startRestManual(el) { const e = S.active.entries[+el.dataset.e]; const ex = S.exercises[e.exId]; unlockAudio(); startRest(restFor(ex), ex.name); },
    restAdd(el) { if (!rest) return; if (rest.fired) { rest = null; restChanged(); updateTimerBar(); return; } rest.end += (+el.dataset.d) * 1000; rest.total = Math.max(1, rest.total + (+el.dataset.d)); restLog(rest.total); save(); restChanged(); updateTimerBar(); },
    restStop() { if (rest && !rest.fired) { restLog(rest.total - Math.max(0, (rest.end - Date.now()) / 1000)); save(); } rest = null; restChanged(); updateTimerBar(); },
    nextWeek() { const p = program(); S.block.currentWeek = Math.min(p.weeks, S.block.currentWeek + 1); save(); closeModal(); render(); toast('Ora sei in ' + weekLabel(p, S.block.currentWeek)); },
    allSessions() { sessionsListModal(); },
    editSession(el) { editSessionModal(el.dataset.id); },
    saveSession(el) {
      const s = S.sessions.find(x => x.id === el.dataset.id);
      s.date = $('#esDate').value || s.date;
      const day = $('#esDay').value; s.dayId = day || null;
      if (day && !s.week) s.week = S.block.currentWeek;
      s.entries.forEach((e, k) => { const old = e.sets; e.sets = parseSetsText($('#es' + k).value); e.sets.forEach((x, n) => { const o = old[n]; if (!o) return; if (o.note) x.note = o.note; ['at', 'gap', 'rest'].forEach(f => { if (o[f] != null) x[f] = o[f]; }); }); });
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
      const old = it.weeks;
      it.weeks = Array.from({ length: p.weeks }, (_, k) => {
        const w = { sets: num($('#w' + k + 's').value) || 1, reps: num($('#w' + k + 'r').value), load: num($('#w' + k + 'l').value), note: $('#w' + k + 'n').value.trim() };
        const o = old[k];
        if (o && o.plan && o.sets === w.sets && o.reps === w.reps && o.load === w.load) w.plan = o.plan;
        if (o && o.skip && o.sets === w.sets && o.reps === w.reps && o.load === w.load) w.skip = true;
        return w;
      });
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
    saveDay(el) { const d = program().days[+el.dataset.d]; d.name = $('#dayName').value.trim() || d.name; d.kind = $('#dayKind').value.trim(); const ic = $('.chip.on[data-act="pickDayIcon"]'); d.icon = ic && ic.dataset.v ? ic.dataset.v : null; save(); closeModal(); render(); },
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
      p.goals = $$('.goalrow').map(r => ({ exId: $('.gEx', r).value, load: num($('.gL', r).value), reps: num($('.gR', r).value) })).filter(g => g.exId && g.load != null && g.reps);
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
      download('scheda-' + L.normalize(p.name).replace(/ /g, '-') + '.json', JSON.stringify({ app: 'palestra-scheda', version: S.settings.packVersion || 1, updated: new Date().toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }), program: p, exercises }, null, 1));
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
      openModal(`<div class="sheet-head"><h2>Libreria esercizi</h2><button class="btn icon small" data-act="closeModal">${ICON.x}</button></div>
        <input type="text" id="libSearch" placeholder="Cerca un esercizio" autocomplete="off">
        <div class="chips scroll" style="margin:10px 0">${D.MUSCLES.map(m => `<span class="chip" data-act="libJump" data-m="${esc(m)}">${esc(m)}</span>`).join('')}</div>
        <div id="libList">${libraryList('')}</div>`);
    },
    libJump(el) { const h = document.getElementById('lib-' + L.normalize(el.dataset.m).replace(/ /g, '-')); h && h.scrollIntoView({ behavior: 'smooth' }); },
    newExercise() { exerciseModal(null); },
    editExercise(el) { exerciseModal(el.dataset.id); },
    toggleChip(el) { el.classList.toggle('on'); },
    pickDayIcon(el) { $$('[data-act="pickDayIcon"]').forEach(c => c.classList.remove('on')); el.classList.add('on'); },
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
        mediaUrl: $('#exUrl').value.trim(), notes: $('#exNotes').value.trim(), anim: $('#exAnim').value || null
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
    testVibrate() { if (NAT) { vib([350, 150, 350, 150, 700]); toast('Vibrazione inviata'); return; } if (navigator.vibrate) { navigator.vibrate([350, 150, 350, 150, 700]); toast('Vibrazione inviata'); } else toast('Questo browser non supporta la vibrazione'); },
    testRest() { unlockAudio(); if (!S.active) toast('Il timer si vede durante una seduta: senti solo vibrazione e suono'); startRest(5, 'Prova'); },
    openWhatsApp() { whatsAppModal(); },
    async testNotify() {
      if (!(await NAT.notifyPermission())) return toast('Permesso notifiche negato: attivalo dalle impostazioni di Android', 3500);
      NAT.testNotification().then(() => toast('Notifica tra 3 secondi')).catch(e => toast('Errore: ' + (e && e.message || e), 3500));
    },
    openUpdate() { const u = upd(); if (u) NAT.openUrl(u.url); },
    async doUpdate() {
      const u = upd(); if (!u || dlBusy) return;
      if (!/\.apk(\?|$)/i.test(u.url)) return NAT.openUrl(u.url);
      if (!(await NAT.canInstall())) {
        if (await confirmBox('Per aggiornare, Android deve permettere a Palestra di installare app (serve una volta sola). Si apre l\'impostazione: attiva "Consenti da questa fonte" e torna qui.', 'Apri impostazione')) { waitInstallPerm = true; NAT.openInstallSettings().catch(() => { waitInstallPerm = false; toast('Impostazione non disponibile', 3000); }); }
        return;
      }
      dlBusy = true; dlPct = -1; setUpdProgress();
      try {
        await maybeAutoBackup(true);
        const path = await NAT.downloadUpdate(u.url, u.version, (dd, t) => { const p = t > 0 ? Math.floor(dd * 100 / t) : -1; if (p !== dlPct) { dlPct = p; setUpdProgress(); } });
        await NAT.installApk(path);
      } catch (e) {
        if (await confirmBox('Aggiornamento non riuscito (' + ((e && e.message) || e) + '). Vuoi scaricarlo dal browser?', 'Apri browser')) NAT.openUrl(u.url);
      } finally { dlBusy = false; dlPct = -1; setUpdProgress(); }
    },
    checkUpdate() { checkForUpdate(true).then(u => { renderNav(); render(); toast(u ? 'Nuova versione ' + u.version + ' disponibile' : 'Hai già l\'ultima versione'); }).catch(() => toast('Controllo non riuscito: sei offline?')); },
    async linkPack(el) {
      const u = (el && el.dataset && el.dataset.url) || ($('#packUrl') && $('#packUrl').value || '').trim();
      if (!packSource(u)) return toast('Incolla il link del gist', 2500);
      toast('Scarico la scheda…', 1500);
      let d; try { d = await fetchPack(u); } catch (e) { return toast('Non riesco a leggerla: ' + e.message, 3500); }
      const same = S.programs.some(x => x.id === d.program.id);
      if (!(await confirmBox('Collegare la scheda "' + d.program.name + '"' + (d.version ? ' (versione ' + d.version + ')' : '') + '? ' + (same ? 'Sostituisce la scheda con lo stesso nome; settimana in corso e sedute restano.' : 'Viene aggiunta come scheda attiva; le sedute restano.'), 'Collega'))) return;
      S.settings.packUrl = u; S.settings.packCheckedAt = Date.now(); applyScheda(d); save(true); render(); toast('Scheda collegata');
    },
    async applyPackNew() {
      const d = packPending(); if (!d) return;
      if (!(await confirmBox('Applicare la nuova versione della scheda "' + d.program.name + '"? Settimana in corso, sedute e storico restano.', 'Applica'))) return;
      applyScheda(d); save(true); render(); toast('Scheda aggiornata');
    },
    checkPackNow() { checkPack(true).then(d => { render(); if (!d) toast('La scheda è già aggiornata'); }).catch(e => toast('Controllo non riuscito: ' + e.message, 3500)); },
    async unlinkPack() { if (!(await confirmBox('Scollegare la scheda online? La scheda e le sedute restano; l\'app smette solo di controllare gli aggiornamenti.', 'Scollega'))) return; delete S.settings.packUrl; delete S.settings.packNew; delete S.settings.packCheckedAt; save(); render(); },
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
      if (k === 'notify' && el.checked && NAT) {
        NAT.notifyPermission().then(ok => { if (!ok) { S.settings.notify = false; el.checked = false; toast('Permesso notifiche negato: attivalo dalle impostazioni di Android', 3500); save(); } });
      } else if (k === 'notify' && el.checked && 'Notification' in window && Notification.permission !== 'granted') {
        Notification.requestPermission().then(p => { if (p !== 'granted') { S.settings.notify = false; el.checked = false; toast('Permesso notifiche negato'); save(); } });
      }
      if (k === 'theme') { applyTheme(); render(); }
      if (k === 'body') render();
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
    if (el.dataset.entryNote != null && S.active) { const e = S.active.entries[+el.dataset.entryNote]; if (e) { e.note = el.value; save(); } }
    if (el.dataset.bindActive && S.active) { S.active[el.dataset.bindActive] = el.value; save(); }
    if (el.id === 'exSearch') $('#exPickList').innerHTML = exPickList(el.value);
    if (el.id === 'libSearch') $('#libList').innerHTML = libraryList(el.value);
  });

  function onSetInput(el, commit) {
    if (!S.active) return;
    const [i, j, f] = el.dataset.set.split(':');
    const s = S.active.entries[+i] && S.active.entries[+i].sets[+j];
    if (!s) return;
    const v = el.value.trim();
    s[f] = f === 'rpe' || f === 'note' ? (f === 'note' ? el.value : v) : (v === '' ? '' : (num(v) == null ? s[f] : num(v)));
    save();
    if (commit && f === 'rpe') renderKeepScroll();
  }

  init();
})();
