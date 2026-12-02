// Honorarrechner und Anfrageformular.
// Honorar = Grundhonorar + Anfahrt ab Nauen. Das Grundhonorar entspricht dem,
// was dieselbe Nacht mit angestelltem Apotheker kostet.
// Alle Sätze hier sind Vorschläge und können frei angepasst werden.

const TELEFON = '0162 987 3949'
const EMAIL = 'kontakt@nachtapotheker.de'

// Jeder Dienst geht von 18:00 bis 8:00 Uhr am Folgetag.
const DIENSTBEGINN = '18:00'
const DIENSTENDE = '8:00'

// Grundhonorar: Was dieselbe Nacht mit angestelltem Apotheker kostet.
// Tarif: ADEXA/ADA 2026, Spalten 2a + 2b (18:30–8:00), ab 11. Berufsjahr: 102 + 160 €.
// Approbierte erhalten üblicherweise rund 20 % über Tarif.
// Sozialversicherung 2026, Arbeitgeberanteil: KV 7,3 % + halber Ø-Zusatzbeitrag
// 1,45 %, PV 1,8 %, RV/Versorgungswerk 9,3 %, AV 1,3 %.
// Urlaub und Krankheit: Die Notdienstvergütung fließt ins Urlaubsentgelt (§ 11 BUrlG)
// und in die Entgeltfortzahlung ein – jede Nacht trägt anteilig die bezahlten
// Ausfalltage mit. Urlaubs- und Krankentage sind Annahmen.
const ANGESTELLT = {
	tarif: 262,
	uebertarif: 0.2,
	sozial: 0.2115,
	umlagen: 0.02,
	urlaubstage: 28,
	krankentage: 7,
	arbeitstage: 250,
}

// Pauschale aus dem Nacht- und Notdienstfonds (NNF) je Vollnotdienst (20–6 Uhr).
// Der DAV setzt sie jedes Quartal neu fest: dav-notdienstfonds.de
const NNF = { betrag: 566.85, stand: '2. Quartal 2026' }

// Anfahrt: Hin- und Rückweg, Kilometerpauschale plus Fahrzeit als Arbeitszeit.
const KM_SATZ = 0.3
const FAHRZEIT_SATZ = 25
const SCHNITT_KMH = 60

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const cent = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })

const maskiere = (text) =>
	String(text).replace(/[&<>"]/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[z])

function berechne(entfernung) {
	const km = entfernung.km * 2
	const stunden = km / SCHNITT_KMH
	const posten = [
		{ name: 'Grundhonorar Nachtdienst', betrag: Math.round(grundhonorar().summe) },
		{
			name: `Anfahrt ${km} km × ${cent.format(KM_SATZ)} + ${stunden.toFixed(1).replace('.', ',')} h Fahrzeit`,
			betrag: km * KM_SATZ + stunden * FAHRZEIT_SATZ,
		},
	]

	const summe = Math.round(posten.reduce((s, p) => s + p.betrag, 0) / 10) * 10
	return { posten, summe }
}

function grundhonorar() {
	const a = ANGESTELLT
	const ausfall = (a.urlaubstage + a.krankentage) / (a.arbeitstage - a.urlaubstage - a.krankentage)
	const prozent = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 2 }).format
	const brutto = a.tarif * (1 + a.uebertarif)
	const mitAbgaben = brutto * (1 + a.sozial + a.umlagen)
	const posten = [
		{ name: 'Notdienstvergütung ADEXA-Tarif 2026, ab 11. Berufsjahr', betrag: a.tarif },
		{ name: `Übertarifliche Bezahlung ${prozent(a.uebertarif)}`, betrag: a.tarif * a.uebertarif },
		{ name: `Arbeitgeberanteil Sozialversicherung ${prozent(a.sozial)}`, betrag: brutto * a.sozial },
		{ name: `Umlagen U1–U3 und Berufsgenossenschaft ca. ${prozent(a.umlagen)}`, betrag: brutto * a.umlagen },
		{
			name: `Urlaub und Krankheit (${a.urlaubstage} + ${a.krankentage} Tage) ${prozent(ausfall)}`,
			betrag: mitAbgaben * ausfall,
		},
	]
	return { posten, summe: mitAbgaben * (1 + ausfall) }
}

const form = document.querySelector('#anfrage')
const el = {
	titel: document.querySelector('#ergebnis-titel'),
	preis: document.querySelector('#preis'),
	info: document.querySelector('#ergebnis-info'),
	posten: document.querySelector('#posten'),
	fonds: document.querySelector('#fonds'),
	vergleichPosten: document.querySelector('#vergleich-posten'),
	liste: document.querySelector('#apotheken-liste'),
	status: document.querySelector('#status'),
	senden: document.querySelector('#senden'),
}
let entfernung = null

// Auswahlliste: "Name – Straße, PLZ Ort" → Apotheke mit Entfernung.
const apotheken = new Map()
const eintrag = (a) => `${a.name} – ${a.adresse || a.ort}`
const normal = (text) => text.toLocaleLowerCase('de').replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '')

fetch('/apotheken.json')
	.then((antwort) => (antwort.ok ? antwort.json() : []))
	.then((liste) => {
		for (const a of liste) apotheken.set(eintrag(a), { ...a, suche: normal(eintrag(a)) })
		if (document.activeElement === form.apotheke) oeffneListe()
	})
	.catch(() => {})

// Nur Apotheken aus der Liste: Die Entfernung steht dort schon fest.
function waehleApotheke() {
	const a = apotheken.get(form.apotheke.value.trim())
	if (!a) return false
	entfernung = { ort: a.ort, km: a.km }
	zeige()
	return true
}

// Eigene Vorschlagsliste: öffnet beim Hineinklicken, filtert nach allen
// eingegebenen Wörtern (Name, Straße, PLZ, Ort), bedienbar mit Pfeiltasten.
const MAX_TREFFER = 60
let treffer = []
let aktiv = -1

function oeffneListe() {
	const woerter = normal(form.apotheke.value).split(/\s+/).filter(Boolean)
	treffer = [...apotheken.values()].filter((a) => woerter.every((w) => a.suche.includes(w)))
	aktiv = -1
	const sichtbar = treffer.slice(0, MAX_TREFFER)
	el.liste.replaceChildren(
		...sichtbar.map((a, i) => {
			const li = document.createElement('li')
			li.id = `apotheke-${i}`
			li.setAttribute('role', 'option')
			li.innerHTML = `<strong>${maskiere(a.name)}</strong><span>${maskiere(a.adresse || a.ort)} · ca. ${a.km} km</span>`
			li.addEventListener('mousedown', (event) => {
				event.preventDefault()
				uebernimm(a)
			})
			return li
		}),
	)
	if (!sichtbar.length && apotheken.size) {
		el.liste.innerHTML = '<li class="leer">Keine Apotheke gefunden. Rufen Sie mich gern an: 0162 987 3949</li>'
	} else if (treffer.length > MAX_TREFFER) {
		el.liste.insertAdjacentHTML('beforeend', `<li class="leer">… ${treffer.length - MAX_TREFFER} weitere, bitte weitertippen</li>`)
	}
	el.liste.hidden = !apotheken.size
	form.apotheke.setAttribute('aria-expanded', String(!el.liste.hidden))
}

function schliesseListe() {
	el.liste.hidden = true
	form.apotheke.setAttribute('aria-expanded', 'false')
	form.apotheke.removeAttribute('aria-activedescendant')
}

function uebernimm(a) {
	form.apotheke.value = eintrag(a)
	schliesseListe()
	waehleApotheke()
}

function markiere(index) {
	const eintraege = el.liste.querySelectorAll('[role="option"]')
	if (!eintraege.length) return
	aktiv = (index + eintraege.length) % eintraege.length
	eintraege.forEach((li, i) => li.setAttribute('aria-selected', String(i === aktiv)))
	eintraege[aktiv].scrollIntoView({ block: 'nearest' })
	form.apotheke.setAttribute('aria-activedescendant', eintraege[aktiv].id)
}

const ortsname = (e) => e.ort.split(',').find((teil) => !/^\s*\d/.test(teil))?.trim() || e.ort

function zeige(hinweis) {
	if (!entfernung) {
		el.titel.textContent = 'Ihr Honorar'
		el.preis.textContent = '– €'
		el.info.textContent = hinweis || 'Wählen Sie Ihre Apotheke aus der Liste.'
		form.classList.remove('hat-ergebnis')
		el.fonds.hidden = true
		return
	}

	const { posten, summe } = berechne(entfernung)
	el.titel.textContent = `Nachtdienst in ${ortsname(entfernung)}`
	el.preis.textContent = euro.format(summe)
	el.info.textContent = hinweis || `${DIENSTBEGINN}–${DIENSTENDE} Uhr, inklusive Anfahrt aus Nauen (ca. ${entfernung.km} km)`
	const rest = summe - NNF.betrag
	el.fonds.innerHTML = `
		<dt>Notdienstfonds zahlt Ihnen</dt><dd>− ${euro.format(NNF.betrag)}</dd>
		<dt>${rest > 0 ? 'Ihr Eigenanteil' : 'Bleibt Ihnen übrig'}</dt><dd>${euro.format(Math.abs(rest))}</dd>`
	el.fonds.hidden = false
	el.posten.innerHTML = posten
		.map((p) => `<li><span>${maskiere(p.name)}</span><span>${euro.format(p.betrag)}</span></li>`)
		.join('')
	const grund = grundhonorar()
	el.vergleichPosten.innerHTML = [
		...grund.posten.map((p) => `<li><span>${p.name}</span><span>${euro.format(p.betrag)}</span></li>`),
		`<li class="summe"><span>Grundhonorar</span><span>${euro.format(grund.summe)}</span></li>`,
	].join('')
	form.classList.add('hat-ergebnis')
}

function meldung(text, art) {
	el.status.textContent = text
	el.status.dataset.art = art
	el.status.hidden = false
}

form.apotheke.addEventListener('focus', oeffneListe)
form.apotheke.addEventListener('click', oeffneListe)
form.apotheke.addEventListener('blur', schliesseListe)
form.apotheke.addEventListener('input', () => {
	oeffneListe()
	// Text geändert: altes Ergebnis passt nicht mehr.
	if (!waehleApotheke() && entfernung) {
		entfernung = null
		zeige()
	}
})
form.apotheke.addEventListener('keydown', (event) => {
	if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
		event.preventDefault()
		if (el.liste.hidden) oeffneListe()
		markiere(aktiv + (event.key === 'ArrowDown' ? 1 : -1))
	} else if (event.key === 'Enter') {
		event.preventDefault()
		if (!el.liste.hidden && aktiv >= 0) return uebernimm(treffer[aktiv])
		if (treffer.length === 1) return uebernimm(treffer[0])
		// Mehrere Treffer: Liste offen lassen und den ersten markieren.
		if (treffer.length > 1 && waehleApotheke() === false) {
			if (el.liste.hidden) oeffneListe()
			return markiere(0)
		}
		schliesseListe()
	} else if (event.key === 'Escape') {
		schliesseListe()
	}
})

// „Anfrage senden“ öffnet das E-Mail-Programm mit vorausgefüllter Nachricht.
form.addEventListener('submit', (event) => {
	event.preventDefault()
	// Ohne Auswahl aus der Liste geht der eingetippte Text (oder nichts) mit.
	const a = apotheken.get(form.apotheke.value.trim())
	const zeilen = a ? [a.name, a.adresse || a.ort] : [form.apotheke.value.trim()].filter(Boolean)
	const betreff = zeilen.length ? `Notdienst-Anfrage: ${zeilen[0]}` : 'Notdienst-Anfrage'
	const text = [
		'Hallo Herr Beyer,',
		'',
		`wir interessieren uns für Ihr Angebot, Notdienste in unserer Apotheke zu übernehmen${zeilen.length ? ':' : '.'}`,
		...(zeilen.length ? ['', ...zeilen] : []),
		'',
		'Mit freundlichen Grüßen',
	].join('\n')
	window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(text)}`
	meldung(`Ihr E-Mail-Programm öffnet sich. Falls nicht, schreiben Sie bitte an ${EMAIL} oder rufen Sie an: ${TELEFON}.`, 'ok')
})

zeige()
