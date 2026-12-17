/* Palestra — ponte con le funzioni native di Android (solo nell'APK).
   Nella versione web questo file non viene caricato e window.Native resta undefined:
   app.js usa allora le API del browser come prima. */
(function () {
  'use strict';
  const Cap = window.Capacitor;
  if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) return;

  const reg = name => Cap.registerPlugin(name);
  const App = reg('App');
  const Haptics = reg('Haptics');
  const KeepAwake = reg('KeepAwake');
  const LN = reg('LocalNotifications');
  const FS = reg('Filesystem');
  const Share = reg('Share');
  const Browser = reg('Browser');
  const Upd = reg('ApkUpdater');
  const SN = reg('SessionNotif');

  const REST_ID = 7001;
  const CHANNEL = 'recupero';
  const REPO = 'pbruno1919/Palestra';
  let restInfo = null;      // { end, label, enabled }
  let background = false;
  let backHandler = null;
  const resumeFns = [];

  const quiet = p => (p && p.catch ? p.catch(() => {}) : p);

  // Canale delle notifiche di fine recupero: importanza massima (compare in alto e suona),
  // vibrazione attiva, visibile anche a schermo bloccato.
  quiet(LN.createChannel({
    id: CHANNEL, name: 'Fine recupero', description: 'Avviso quando finisce il recupero tra le serie',
    importance: 5, visibility: 1, vibration: true
  }));

  async function scheduleRest() {
    if (!restInfo || !restInfo.enabled) return;
    const at = restInfo.end;
    if (at <= Date.now() + 500) return;
    try {
      await LN.schedule({ notifications: [{
        id: REST_ID, channelId: CHANNEL, title: 'Recupero finito',
        body: restInfo.label ? restInfo.label + ' · prossima serie' : 'Prossima serie',
        schedule: { at: new Date(at), allowWhileIdle: true }, autoCancel: true
      }] });
    } catch (e) {}
  }
  async function cancelRest() {
    quiet(LN.cancel({ notifications: [{ id: REST_ID }] }));
    quiet(LN.removeDeliveredNotificationsById && LN.removeDeliveredNotificationsById({ ids: [REST_ID] }));
    quiet(LN.removeAllDeliveredNotifications());
  }

  function goBackground() { if (background) return; background = true; scheduleRest(); }
  function goForeground() { if (!background) return; background = false; cancelRest(); resumeFns.forEach(f => { try { f(); } catch (e) {} }); }
  quiet(App.addListener('pause', goBackground));
  quiet(App.addListener('resume', goForeground));
  quiet(App.addListener('appStateChange', s => (s && s.isActive ? goForeground() : goBackground())));

  quiet(App.addListener('backButton', () => {
    let handled = false;
    try { handled = !!(backHandler && backHandler()); } catch (e) {}
    if (!handled) quiet(App.minimizeApp());
  }));

  // Link esterni (YouTube, aggiornamenti): si aprono nel browser, non dentro l'app.
  document.addEventListener('click', ev => {
    const a = ev.target.closest && ev.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (/^https?:\/\//i.test(href)) { ev.preventDefault(); quiet(Browser.open({ url: href })); }
  }, true);

  function vibrate(pattern) {
    const p = Array.isArray(pattern) ? pattern : [pattern];
    let t = 0;
    p.forEach((ms, i) => {
      if (i % 2 === 0) setTimeout(() => quiet(Haptics.vibrate({ duration: ms })), t);
      t += ms;
    });
  }

  function utf8ToBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  // Esporta: scrive il file nella cache e apre il menu Condividi (Drive, WhatsApp, File...).
  async function shareFile(name, text) {
    const w = await FS.writeFile({ path: name, data: utf8ToBase64(text), directory: 'CACHE' });
    try { await Share.share({ title: name, files: [w.uri], dialogTitle: 'Salva o invia il file' }); }
    catch (e) { if (!/cancel/i.test(String(e && e.message))) throw e; }
  }

  // Backup automatico in Documenti/Palestra: un file al giorno, tiene gli ultimi 8.
  async function autoBackup(name, text) {
    const dir = 'Palestra';
    try { await FS.requestPermissions(); } catch (e) {}
    await FS.writeFile({ path: dir + '/' + name, data: utf8ToBase64(text), directory: 'DOCUMENTS', recursive: true });
    try {
      const r = await FS.readdir({ path: dir, directory: 'DOCUMENTS' });
      const own = (r.files || []).map(f => (typeof f === 'string' ? f : f.name))
        .filter(n => /^palestra-auto-.*\.json$/.test(n)).sort();
      const prefix = name.replace(/\d{4}-\d{2}-\d{2}\.json$/, '');
      const mine = own.filter(n => n.startsWith(prefix));
      for (const n of mine.slice(0, Math.max(0, mine.length - 8))) quiet(FS.deleteFile({ path: dir + '/' + n, directory: 'DOCUMENTS' }));
    } catch (e) {}
    return 'Documenti/' + dir + '/' + name;
  }

  function newer(a, b) {
    const pa = String(a).replace(/^v/, '').split('.').map(Number), pb = String(b).replace(/^v/, '').split('.').map(Number);
    for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
    return false;
  }
  async function checkUpdate(current) {
    const r = await fetch('https://api.github.com/repos/' + REPO + '/releases/latest', { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return null;
    const j = await r.json();
    if (!j.tag_name || !newer(j.tag_name, current)) return null;
    const apk = (j.assets || []).find(a => /\.apk$/i.test(a.name));
    return { version: j.tag_name.replace(/^v/, ''), url: apk ? apk.browser_download_url : j.html_url, notes: j.body || '' };
  }

  window.Native = {
    isNative: true,
    isBackground: () => background,
    vibrate,
    tap: () => quiet(Haptics.impact({ style: 'LIGHT' })),
    keepAwake: on => quiet(on ? KeepAwake.keepAwake() : KeepAwake.allowSleep()),
    setRest(info) { restInfo = info; if (!info) cancelRest(); else if (background) scheduleRest(); },
    async notifyPermission() {
      try {
        let p = await LN.checkPermissions();
        if (p.display !== 'granted') p = await LN.requestPermissions();
        return p.display === 'granted';
      } catch (e) { return false; }
    },
    testNotification() {
      return LN.schedule({ notifications: [{ id: REST_ID + 1, channelId: CHANNEL, title: 'Prova notifica', body: 'Così ti avviso a fine recupero', schedule: { at: new Date(Date.now() + 3000), allowWhileIdle: true } }] });
    },
    shareFile, autoBackup, checkUpdate,
    /** Aggiornamento dentro l'app: permesso di installare, download con avanzamento, installer di Android. */
    async canInstall() { try { return !!(await Upd.canInstall()).allowed; } catch (e) { return true; } },
    openInstallSettings: () => Upd.openInstallSettings(),
    async downloadUpdate(url, version, onProgress) {
      const h = await Upd.addListener('progress', p => { try { onProgress && onProgress(p.done, p.total); } catch (e) {} });
      try { return (await Upd.download({ url, name: 'Palestra-' + version + '.apk' })).path; }
      finally { quiet(h && h.remove && h.remove()); }
    },
    installApk: path => Upd.install({ path }),
    onResume(fn) { resumeFns.push(fn); },
    /** Notifica fissa della seduta (layout personalizzato): { mode, title, text, base, sessionStart, setTitle, setText } oppure null. */
    setSession(info) { if (info) quiet(SN.show(info)); else quiet(SN.clear()); },
    /** Pulsanti della notifica: fn('add30' | 'skip'). */
    onSessionAction(fn) { quiet(SN.addListener('action', e => { try { fn(e && e.a); } catch (x) {} })); },
    openUrl: url => quiet(Browser.open({ url })),
    onBack(fn) { backHandler = fn; }
  };
})();
