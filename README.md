# Palestra

Web app personale per l'allenamento: schede a settimane, registro delle serie, timer dei recuperi con vibrazione, metronomo, grafici dei progressi, calcolatore RPE/1RM, dischi e riscaldamento.

Funziona offline e si installa dal browser ("Aggiungi a schermata Home"). I dati restano solo nel telefono (IndexedDB): usa **Altro → Esporta backup** ogni tanto.

## File
- `logic.js` — tutti i calcoli (1RM, RPE, progressione, stallo, riscaldamento, dischi, import WhatsApp). È la parte da portare in Python per l'APK.
- `data.js` — libreria esercizi, scheda iniziale, storico importato.
- `app.js` — interfaccia.
- `sw.js` — service worker per l'uso offline. Ad ogni nuova versione cambia `CACHE`.

## Pubblicazione
Repository pubblico + GitHub Pages (Settings → Pages → Deploy from branch → `main` / root).
