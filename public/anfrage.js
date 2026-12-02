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

// Honorar: Grundhonorar (= Kosten einer angestellten Nacht) + Anfahrt.
function berechne(entfernung) {
	const posten = [{ name: 'Grundhonorar Nachtdienst', betrag: Math.round(grundhonorar().summe) }, anfahrt(entfernung)]
	return { posten, summe: aufZehn(posten) }
}

// Anstellung: Bruttolohn je Nacht = Tarif + 20 % + Anfahrt. Die Apotheke trägt
// zusätzlich Arbeitgeberanteil, Umlagen und – wie beim Grundhonorar – den
// Anteil für bezahlten Urlaub und Krankheit. Damit sind beide Wege vergleichbar.
function lohn(entfernung) {
	const a = ANGESTELLT
	const prozent = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 2 }).format
	const ausfall = (a.urlaubstage + a.krankentage) / (a.arbeitstage - a.urlaubstage - a.krankentage)
	// Kosten pro Nacht = Honorarpreis. Der Bruttolohn wird daraus zurückgerechnet;
	// was über Tarif + 20 % hinausgeht, ist der Anfahrtsanteil im Lohn.
	const faktor = (1 + a.sozial + a.umlagen) * (1 + ausfall)
	const summe = berechne(entfernung).summe / faktor
	const tarif = a.tarif * (1 + a.uebertarif)
	const fahrt = anfahrt(entfernung)
	const posten = [
		{ name: 'Notdienstvergütung ADEXA-Tarif 2026, ab 11. Berufsjahr (18:30–8:00)', betrag: a.tarif },
		{ name: 'Übertarifliche Bezahlung 20 %', betrag: a.tarif * a.uebertarif },
		{ name: `${fahrt.name}, als Lohnanteil`, betrag: Math.max(0, summe - tarif) },
	]
	const mitAbgaben = summe * (1 + a.sozial + a.umlagen)
	const kosten = [
		{ name: 'Bruttolohn', betrag: summe },
		{ name: `Arbeitgeberanteil Sozialversicherung ${prozent(a.sozial)}`, betrag: summe * a.sozial },
		{ name: `Umlagen U1–U3 und Berufsgenossenschaft ca. ${prozent(a.umlagen)}`, betrag: summe * a.umlagen },
		{
			name: `Urlaub und Krankheit (${a.urlaubstage} + ${a.krankentage} Tage) ${prozent(ausfall)}`,
			betrag: mitAbgaben * ausfall,
		},
	]
	return { posten, summe, kosten, kostenSumme: mitAbgaben * (1 + ausfall) }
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
	vergleichPosten: document.querySelector('#vergleich-posten'),
	vergleichTitel: document.querySelector('#vergleich-titel'),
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

const zeilen = (liste) =>
	liste.map((p) => `<li><span>${maskiere(p.name)}</span><span>${euro.format(p.betrag)}</span></li>`).join('')

function zeige(hinweis) {
	const anstellung = form.art.value === 'anstellung'
	// Honorarvertrag und Rechtsgrundlagen zur Selbständigkeit nur bei Honorar zeigen.
	for (const s of document.querySelectorAll('[data-nur-honorar]')) s.hidden = anstellung
	if (!entfernung) {
		el.titel.textContent = anstellung ? 'Ihre Kosten pro Monat' : 'Ihr Honorar'
		el.preis.textContent = '– €'
		el.info.textContent = hinweis || 'Wählen Sie Ihre Apotheke aus der Liste.'
		form.classList.remove('hat-ergebnis')
		return
	}

	const ort = ortsname(entfernung)
	const fahrt = `inklusive Anfahrt aus Nauen (ca. ${entfernung.km} km)`
	if (anstellung) {
		const l = lohn(entfernung)
		const proMonat = 365 / 20 / 12
		el.titel.textContent = `Nachtdienst in ${ort} · Anstellung`
		// Anstellung: nur die Monatskosten bei einem Notdienst alle 20 Tage (365 / 20 / 12 ≈ 1,5 Dienste).
		el.preis.innerHTML = `${euro.format(l.kostenSumme * proMonat)} <small>pro Monat</small>`
		el.info.textContent =
			hinweis ||
			`Ihre Kosten inkl. Arbeitgeberanteil bei einem Notdienst alle 20 Tage, ${DIENSTBEGINN}–${DIENSTENDE} Uhr, ${fahrt}`
		el.posten.innerHTML =
			zeilen(l.posten) + `<li class="summe"><span>Bruttolohn pro Nacht</span><span>${euro.format(l.summe)}</span></li>`
		el.vergleichTitel.hidden = true
		el.vergleichPosten.innerHTML =
			zeilen(l.kosten.slice(1)) +
			`<li class="summe"><span>Kosten pro Nacht</span><span>${euro.format(l.kostenSumme)}</span></li>` +
			`<li class="summe"><span>Kosten pro Monat (alle 20 Tage, Ø ${proMonat.toFixed(1).replace('.', ',')} Dienste)</span><span>${euro.format(l.kostenSumme * proMonat)}</span></li>`
	} else {
		const { posten, summe } = berechne(entfernung)
		el.titel.textContent = `Nachtdienst in ${ort} · Honorar`
		el.preis.innerHTML = `${euro.format(summe)} <small>pro Nacht</small>`
		el.info.textContent = hinweis || `${DIENSTBEGINN}–${DIENSTENDE} Uhr, ${fahrt}`
		// Grundhonorar eingerückt direkt darunter aufschlüsseln (= Kosten einer angestellten Nacht).
		const unter = grundhonorar()
			.posten.map((p) => `<li class="unter"><span>${maskiere(p.name)}</span><span>${euro.format(p.betrag)}</span></li>`)
			.join('')
		el.posten.innerHTML = zeilen(posten.slice(0, 1)) + unter + zeilen(posten.slice(1))
		el.vergleichTitel.hidden = true
		el.vergleichPosten.innerHTML = ''
	}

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
		`Gewünschte Beschäftigung: ${form.art.value === 'anstellung' ? 'Anstellung' : 'Honorarbasis'}`,
		'',
		'Mit freundlichen Grüßen',
	].join('\n')
	window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(text)}`
	meldung(`Ihr E-Mail-Programm öffnet sich. Falls nicht, schreiben Sie bitte an ${EMAIL} oder rufen Sie an: ${TELEFON}.`, 'ok')
})

zeige()
