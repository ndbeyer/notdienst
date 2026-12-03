// Baut public/analyse/index.html: die Notdienst-Analyse (analyse/seite.html + analyse/daten.json),
// verschlüsselt mit AES-256-GCM. Schlüssel aus dem Passwort per PBKDF2-SHA256 (600.000 Runden).
// Die Seite fragt im Browser nach dem Passwort und entschlüsselt erst dann.
// Aufruf: ANALYSE_PASSWORT=... node scripts/analyse-verschluesseln.mjs
// analyse/ ist in .gitignore: Klartext und Daten landen nie im (öffentlichen) Repo.

import fs from 'node:fs'
import path from 'node:path'
import { webcrypto as crypto } from 'node:crypto'

const passwort = process.env.ANALYSE_PASSWORT
if (!passwort || passwort.length < 12) throw new Error('ANALYSE_PASSWORT fehlt oder ist kürzer als 12 Zeichen')

const RUNDEN = 600000
const wurzel = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const daten = JSON.parse(fs.readFileSync(path.join(wurzel, 'analyse/daten.json'), 'utf8'))
// Nur die Felder, die die Seite braucht.
const FELDER = ['name', 'ort', 'fahrzeit_min', 'fahrt_km', 'notdienst_einzug', 'notdienst_km', 'notdienst_tage', 'einw_20_ohne_berlin', 'einw_30_ohne_berlin', 'apotheken_30', 'einw_pro_apotheke_30', 'stellen', 'anzeige', 'referenz']
const schlank = daten.map((r) => Object.fromEntries(FELDER.filter((f) => r[f] != null && r[f] !== '' && r[f] !== false).map((f) => [f, r[f]])))
const klartext = fs.readFileSync(path.join(wurzel, 'analyse/seite.html'), 'utf8')
	.replace('__DATEN__', () => JSON.stringify(schlank).replace(/</g, '\\u003c'))

const salz = crypto.getRandomValues(new Uint8Array(16))
const iv = crypto.getRandomValues(new Uint8Array(12))
const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(passwort), 'PBKDF2', false, ['deriveKey'])
const schluessel = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salz, iterations: RUNDEN, hash: 'SHA-256' }, basis, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
const geheim = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, schluessel, new TextEncoder().encode(klartext)))
const b64 = (u8) => Buffer.from(u8).toString('base64')

const huelle = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Geschützter Bereich</title>
<style>
:root { color-scheme: light dark; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; background: light-dark(#f6f7f9, #14181d); color: light-dark(#18202a, #e7ebf0); }
form { display: grid; gap: 12px; width: min(340px, 90vw); padding: 28px; border-radius: 14px; background: light-dark(#fff, #1d232a); box-shadow: 0 10px 30px rgb(0 0 0 / 12%); }
h1 { margin: 0; font-size: 20px; }
input, button { font: inherit; padding: 12px 14px; border-radius: 10px; border: 1px solid light-dark(#dfe4ea, #2d353e); }
input { background: transparent; color: inherit; }
button { background: #0a7d4f; color: #fff; border: 0; font-weight: 600; cursor: pointer; }
button:disabled { opacity: .6; cursor: wait; }
p { margin: 0; font-size: 14px; min-height: 1.5em; color: light-dark(#b3261e, #ff8a80); }
</style>
</head>
<body>
<form id="f">
  <h1>Geschützter Bereich</h1>
  <input type="password" id="pw" autocomplete="current-password" placeholder="Passwort" aria-label="Passwort" autofocus required>
  <button id="b">Öffnen</button>
  <p id="m" role="status"></p>
</form>
<script>
const D = { salz: '${b64(salz)}', iv: '${b64(iv)}', runden: ${RUNDEN}, daten: '${b64(geheim)}' }
const u8 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
async function oeffne(pw) {
  const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey'])
  const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: u8(D.salz), iterations: D.runden, hash: 'SHA-256' }, basis, { name: 'AES-GCM', length: 256 }, false, ['decrypt'])
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8(D.iv) }, k, u8(D.daten)))
}
document.getElementById('f').addEventListener('submit', async (e) => {
  e.preventDefault()
  const b = document.getElementById('b'), m = document.getElementById('m')
  b.disabled = true; m.textContent = ''
  try {
    const html = await oeffne(document.getElementById('pw').value)
    document.open(); document.write(html); document.close()
  } catch {
    m.textContent = 'Falsches Passwort.'; b.disabled = false
  }
})
</script>
</body>
</html>
`
fs.mkdirSync(path.join(wurzel, 'public/analyse'), { recursive: true })
fs.writeFileSync(path.join(wurzel, 'public/analyse/index.html'), huelle)
console.log(`public/analyse/index.html geschrieben (${Math.round(huelle.length / 1024)} KB, ${schlank.length} Apotheken)`)
