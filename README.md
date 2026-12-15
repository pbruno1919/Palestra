# Palestra

Web app personale per l'allenamento: schede a settimane, registro delle serie, timer dei recuperi con vibrazione, metronomo, grafici dei progressi, calcolatore RPE/1RM, dischi e riscaldamento.

Funziona offline e si installa dal browser ("Aggiungi a schermata Home"). I dati restano solo nel telefono (IndexedDB): usa **Altro → Esporta backup** ogni tanto.

## File
- `logic.js` — tutti i calcoli (1RM, RPE, progressione, stallo, riscaldamento, dischi, import WhatsApp). È la parte da portare in Python per l'APK.
- `data.js` — libreria esercizi, scheda iniziale, storico importato.
- `app.js` — interfaccia.
- `sw.js` — service worker per l'uso offline. Ad ogni nuova versione cambia `CACHE`.

## App Android (APK)
La stessa web app impacchettata con [Capacitor](https://capacitorjs.com): `native.js` collega notifica di fine recupero programmata (suona anche a schermo spento), vibrazione, schermo acceso, tasto indietro, condivisione dei file e backup automatico in Documenti/Palestra.

- `npm run sync` copia la web app in `www/`, allinea la versione dell'APK a `VERSION` di `app.js` e aggiorna `android/`.
- GitHub Actions (`.github/workflows/apk.yml`) compila l'APK a ogni push; quando cambia `VERSION` crea la Release con `Palestra.apk`, da cui l'app scopre gli aggiornamenti.
- La firma usa il segreto `PALESTRA_SIGNING` (`password:keystore-in-base64`). Senza segreto esce un APK di prova con chiave temporanea.

## Pubblicazione
Repository pubblico + GitHub Pages (Settings → Pages → Deploy from branch → `main` / root).
