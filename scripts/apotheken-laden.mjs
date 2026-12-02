// Erzeugt public/apotheken.json: alle Apotheken in Brandenburg aus OpenStreetMap,
// mit geschätzter Entfernung ab Nauen (Straßenkilometer ≈ Luftlinie × 1,3).
// Aufruf: node scripts/apotheken-laden.mjs [apotheken.json orte.json]
// Ohne Argumente werden beide Listen über die Overpass-API geladen.
// Daten © OpenStreetMap-Mitwirkende, Lizenz ODbL (Hinweis steht auf der Website).

import fs from 'node:fs'
import path from 'node:path'

const OVERPASS = 'https://overpass-api.de/api/interpreter'
const BRANDENBURG = 'area["ISO3166-2"="DE-BB"]->.bb;'
const ABFRAGEN = {
	apotheken: `[out:json][timeout:90];${BRANDENBURG}nwr["amenity"="pharmacy"](area.bb);out center tags;`,
	orte: `[out:json][timeout:90];${BRANDENBURG}node["place"~"^(city|town|village|suburb)$"](area.bb);out qt;`,
}

async function lade(abfrage) {
	const antwort = await fetch(OVERPASS, {
		method: 'POST',
		body: new URLSearchParams({ data: abfrage }),
		headers: { 'User-Agent': 'notdienst-vertretung/0.1' },
	})
	if (!antwort.ok) throw new Error(`Overpass ${antwort.status}`)
	return antwort.json()
}

const [dateiApotheken, dateiOrte] = process.argv.slice(2)
const rohApotheken = dateiApotheken ? JSON.parse(fs.readFileSync(dateiApotheken, 'utf8')) : await lade(ABFRAGEN.apotheken)
const rohOrte = dateiOrte ? JSON.parse(fs.readFileSync(dateiOrte, 'utf8')) : await lade(ABFRAGEN.orte)

const orte = rohOrte.elements.filter((o) => o.tags?.name).map((o) => ({ name: o.tags.name, lat: o.lat, lon: o.lon }))

// Fehlt der Ort in der Adresse, nehmen wir den nächstgelegenen Ortsnamen.
function naechsterOrt(lat, lon) {
	let bester = null
	let abstand = Infinity
	for (const o of orte) {
		const d = (o.lat - lat) ** 2 + ((o.lon - lon) * Math.cos((lat * Math.PI) / 180)) ** 2
		if (d < abstand) [bester, abstand] = [o, d]
	}
	return bester?.name ?? ''
}

const NAUEN = { lat: 52.6056, lon: 12.877 }
const UMWEGFAKTOR = 1.3

function luftlinie(a, b) {
	const rad = (grad) => (grad * Math.PI) / 180
	const dLat = rad(b.lat - a.lat)
	const dLon = rad(b.lon - a.lon)
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
	return 2 * 6371 * Math.asin(Math.sqrt(h))
}

const apotheken = rohApotheken.elements
	.filter((e) => e.tags?.name && e.tags.disused !== 'yes')
	.map((e) => {
		const t = e.tags
		const lat = e.lat ?? e.center.lat
		const lon = e.lon ?? e.center.lon
		const strasse = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ')
		const ort = t['addr:city'] || naechsterOrt(lat, lon)
		const plzOrt = [t['addr:postcode'], ort].filter(Boolean).join(' ')
		return {
			name: t.name.trim(),
			adresse: [strasse, plzOrt].filter(Boolean).join(', '),
			ort,
			km: Math.round(luftlinie(NAUEN, { lat, lon }) * UMWEGFAKTOR),
		}
	})
	.sort((a, b) => a.ort.localeCompare(b.ort, 'de') || a.name.localeCompare(b.name, 'de'))

const ziel = path.join(import.meta.dirname, '..', 'public', 'apotheken.json')
fs.writeFileSync(ziel, JSON.stringify(apotheken) + '\n')
console.log(`${apotheken.length} Apotheken nach ${ziel} geschrieben`)
