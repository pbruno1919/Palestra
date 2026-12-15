// Allinea versionName/versionCode dell'APK alla VERSION di app.js (1.6.0 -> 10600).
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const v = readFileSync(join(root, 'app.js'), 'utf8').match(/const VERSION = '(\d+)\.(\d+)\.(\d+)'/);
if (!v) throw new Error('VERSION non trovata in app.js');
const name = `${v[1]}.${v[2]}.${v[3]}`;
const code = Number(v[1]) * 10000 + Number(v[2]) * 100 + Number(v[3]);
const gradle = join(root, 'android/app/build.gradle');
let g = readFileSync(gradle, 'utf8');
g = g.replace(/versionCode \d+/, `versionCode ${code}`).replace(/versionName "[^"]*"/, `versionName "${name}"`);
writeFileSync(gradle, g);
console.log(`APK ${name} (${code})`);
