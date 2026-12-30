// Copia la web app in www/ per l'APK (Capacitor).
// Differenze rispetto alla versione web: niente viewport-fit=cover (i margini
// delle barre di sistema li gestisce Android), si caricano capacitor.js e native.js.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'www');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const files = ['app.js', 'logic.js', 'data.js', 'omino.js', 'omino3d.js', 'anim.js', 'stretch-anim.js', 'stretch.js', 'native.js', 'styles.css', 'manifest.json'];
const dirs = ['fonts', 'icons', 'vendor'];
for (const f of files) cpSync(join(root, f), join(out, f));
for (const d of dirs) cpSync(join(root, d), join(out, d), { recursive: true });

const core = join(root, 'node_modules/@capacitor/core/dist/capacitor.js');
if (!existsSync(core)) throw new Error('Esegui prima npm install');
cpSync(core, join(out, 'vendor/capacitor.js'));

let html = readFileSync(join(root, 'index.html'), 'utf8');
html = html.replace(', viewport-fit=cover', '');
html = html.replace('<link rel="manifest" href="manifest.json">\n', '');
html = html.replace('<script src="vendor/chart.umd.js"></script>',
  '<script src="vendor/capacitor.js"></script>\n  <script src="native.js"></script>\n  <script src="vendor/chart.umd.js"></script>');
if (!html.includes('native.js')) throw new Error('index.html: punto di inserimento non trovato');
writeFileSync(join(out, 'index.html'), html);
console.log('www/ pronto');
