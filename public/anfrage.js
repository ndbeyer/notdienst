// Honorarrechner und Anfrageformular.
// Honorar = pauschales Grundhonorar + Anfahrt ab Nauen.
// Anstellung = Grundlohn + Anfahrt als Bruttolohn je Nacht.
// Alle Sätze hier sind Vorschläge und können frei angepasst werden.

const TELEFON = '0162 987 3949'
const EMAIL = 'kontakt@nachtapotheker.de'

// Jeder Dienst geht von 18:00 bis 8:00 Uhr am Folgetag.
const DIENSTBEGINN = '18:00'
const DIENSTENDE = '8:00'

// Pauschale je Nachtdienst (ohne Anfahrt): Honorarbasis (freiberuflich) bzw. Anstellung.
const GRUNDHONORAR = 500
const GRUNDLOHN = 400

// Anfahrt: Hin- und Rückweg, Kilometerpauschale plus Fahrzeit als Arbeitszeit.
const KM_SATZ = 0.3
const FAHRZEIT_SATZ = 25
const SCHNITT_KMH = 60

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const cent = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })

const maskiere = (text) =>
	String(text).replace(/[&<>"]/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[z])

function anfahrt(entfernung) {
	const km = entfernung.km * 2
	const stunden = km / SCHNITT_KMH
	return {
		name: `Anfahrt ${km} km × ${cent.format(KM_SATZ)} + ${stunden.toFixed(1).replace('.', ',')} h Fahrzeit`,
		betrag: km * KM_SATZ + stunden * FAHRZEIT_SATZ,
	}
}

const aufZehn = (posten) => Math.round(posten.reduce((s, p) => s + p.betrag, 0) / 10) * 10

// Preis je Nacht = Pauschale + Anfahrt, auf 10 € gerundet.
// Honorar: Grundhonorar. Anstellung: Grundlohn als Bruttolohn (zzgl. Arbeitgeberanteil).
function berechne(entfernung, anstellung) {
	const grund = anstellung
		? { name: 'Grundlohn Nachtdienst', betrag: GRUNDLOHN }
		: { name: 'Grundhonorar Nachtdienst', betrag: GRUNDHONORAR }
	const posten = [grund, anfahrt(entfernung)]
	return { posten, summe: aufZehn(posten) }
}

const form = document.querySelector('#anfrage')
const el = {
	titel: document.querySelector('#ergebnis-titel'),
	preis: document.querySelector('#preis'),
	info: document.querySelector('#ergebnis-info'),
	posten: document.querySelector('#posten'),
	liste: document.querySelector('#apotheken-liste'),
	loeschen: document.querySelector('#apotheke-loeschen'),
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
	el.loeschen.hidden = false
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

const zeilen = (liste) =>
	liste.map((p) => `<li><span>${maskiere(p.name)}</span><span>${euro.format(p.betrag)}</span></li>`).join('')

function zeige(hinweis) {
	const anstellung = form.art.value === 'anstellung'
	// Honorarvertrag und Rechtsgrundlagen zur Selbständigkeit nur bei Honorar zeigen.
	for (const s of document.querySelectorAll('[data-nur-honorar]')) s.hidden = anstellung
	if (!entfernung) {
		el.titel.textContent = anstellung ? 'Ihr Bruttolohn' : 'Ihr Honorar'
		el.preis.textContent = '– €'
		el.info.textContent = hinweis || 'Wählen Sie Ihre Apotheke aus der Liste.'
		form.classList.remove('hat-ergebnis')
		return
	}

	const ort = ortsname(entfernung)
	const fahrt = `inklusive Anfahrt aus Nauen (ca. ${entfernung.km} km)`
	const { posten, summe } = berechne(entfernung, anstellung)
	const art = anstellung ? 'Bruttolohn' : 'Honorar'
	el.titel.textContent = `Nachtdienst in ${ort} · ${anstellung ? 'Anstellung' : 'Honorar'}`
	el.preis.innerHTML = `${euro.format(summe)} <small>pro Nacht</small>`
	el.info.textContent =
		hinweis ||
		`${anstellung ? 'Bruttolohn zzgl. Arbeitgeberanteil, ' : ''}${DIENSTBEGINN}–${DIENSTENDE} Uhr, ${fahrt}`
	el.posten.innerHTML =
		zeilen(posten) + `<li class="summe"><span>${art} pro Nacht</span><span>${euro.format(summe)}</span></li>`

	form.classList.add('hat-ergebnis')
}

function meldung(text, art) {
	el.status.textContent = text
	el.status.dataset.art = art
	el.status.hidden = false
}

for (const radio of form.querySelectorAll('input[name="art"]')) radio.addEventListener('change', () => zeige())
form.apotheke.addEventListener('focus', oeffneListe)
form.apotheke.addEventListener('click', oeffneListe)
form.apotheke.addEventListener('blur', schliesseListe)
// Löschen-Knopf nur zeigen, wenn etwas im Feld steht.
const zeigeLoeschen = () => (el.loeschen.hidden = !form.apotheke.value)
el.loeschen.addEventListener('mousedown', (event) => event.preventDefault())
el.loeschen.addEventListener('click', () => {
	form.apotheke.value = ''
	zeigeLoeschen()
	entfernung = null
	zeige()
	form.apotheke.focus()
	oeffneListe()
})
form.apotheke.addEventListener('input', () => {
	zeigeLoeschen()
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
		`Gewünschte Beschäftigung: ${form.art.value === 'anstellung' ? 'Anstellung' : 'Honorarbasis'}`,
		'',
		'Mit freundlichen Grüßen',
	].join('\n')
	window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(text)}`
	meldung(`Ihr E-Mail-Programm öffnet sich. Falls nicht, schreiben Sie bitte an ${EMAIL} oder rufen Sie an: ${TELEFON}.`, 'ok')
})

zeigeLoeschen()
zeige()
