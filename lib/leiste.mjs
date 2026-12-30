// Leiste der Werkstatt (läuft im Browser): eine Stelle in der Vorschau wählen, dann kommentieren oder direkt bearbeiten.
// Sie steht neben dem Rahmen der Vorschau: Angefangene Texte überleben jede neue Fassung.
const NAMEN = { titel: 'Titel', text: 'Text', html: 'Text', frage: 'Frage', aussage: 'Aussage', wahr: 'Die Aussage ist richtig', richtig: 'Richtig', falsch: 'Falsch', warum: 'Rückmeldung, wenn richtig', korrektur: 'Rückmeldung, wenn falsch', erklaerung: 'Rückmeldung',
  fragen: 'Fragen', gruppen: 'Gruppen', woerter: 'Wörter', karten: 'Karten', vorne: 'Vorderseite', hinten: 'Rückseite', tipp: 'Tipp', auftrag: 'Auftrag', lernziele: 'Lernziele: Sie können …', eintraege: 'Einträge', legende: 'Text unter dem Bild', alt: 'Beschreibung für Screenreader',
  stichworte: 'Stichworte', da: 'Hinweis, wenn das Wort vorkommt', fehlt: 'Hinweis, wenn es fehlt', muster: 'Musterlösung', seiten: 'Seiten', felder: 'Felder', zeilen: 'Zeilen (1, 3 oder 10)', pflicht: 'Pflichtfeld', schluss: 'Text am Schluss', ziele: 'Auftrag zu den Zielen', einschaetzung: 'Auftrag zur Einschätzung',
  punkte: 'Punkte', ereignisse: 'Ereignisse', wann: 'Datum', bis: 'Bis', name: 'Name', satz: 'Satz', kapitel: 'Kapitel', start: 'Startseite vor den Fragen', zeigen: 'Anzahl zeigen' };
const EINZAHL = { fragen: 'Frage', gruppen: 'Gruppe', karten: 'Karte', eintraege: 'Eintrag', stichworte: 'Stichwort', seiten: 'Seite', felder: 'Feld', punkte: 'Punkt', ereignisse: 'Ereignis', lernziele: 'Lernziel', woerter: 'Wort', falsch: 'Eintrag', kapitel: 'Kapitel' };
const STAND = { gesammelt: 'gesammelt', gesendet: 'gesendet', abgeholt: 'in Arbeit', erledigt: 'erledigt', rueckfrage: 'Rückfrage' };
const WACH = { arbeitet: 'Der Chat arbeitet daran. Dauert es lange, schreiben Sie dort: Kommentare holen', geweckt: 'Gesendet, der Chat meldet sich gleich', bereit: 'Der Chat wartet auf Kommentare', weg: 'Der Chat wartet nicht. Schreiben Sie nach dem Senden dort: Kommentare holen' };
const objekt = w => w !== null && typeof w === 'object' && !Array.isArray(w), ohneTags = t => String(t).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

// Text mit Auszeichnung: Diese Tags bleiben, alles andere wird zu blossem Text.
const ERLAUBT = new Set(['P', 'H2', 'H3', 'H4', 'STRONG', 'EM', 'U', 'UL', 'OL', 'LI', 'BR', 'A', 'SUB', 'SUP']), ERSATZ = { B: 'STRONG', I: 'EM', DIV: 'P' };
const schutz = t => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
export function htmlLesen(k) {
  return [...k.childNodes].map(n => {
    if (n.nodeType === 3) return schutz(n.data); if (n.nodeType !== 1) return '';
    const t = ERSATZ[n.tagName] ?? n.tagName, innen = htmlLesen(n); if (!ERLAUBT.has(t)) return innen; if (t === 'BR') return '<br>';
    if (t === 'P' && !innen.replace(/<br>|&nbsp;|\s/g, '')) return '';
    if (t === 'A') { const h = n.getAttribute('href') ?? ''; return /^https?:/i.test(h) ? `<a href="${schutz(h).replaceAll('"', '&quot;')}" target="_blank">${innen}</a>` : innen; }
    return `<${t.toLowerCase()}>${innen}</${t.toLowerCase()}>`;
  }).join('');
}
const reichGeht = html => { const v = document.createElement('template'); v.innerHTML = html; return [...v.content.querySelectorAll('*')].every(x => ERLAUBT.has(ERSATZ[x.tagName] ?? x.tagName) && [...x.attributes].every(a => x.tagName === 'A' && ['href', 'target'].includes(a.name))); };

// stellen: { bereich: Auswahl für alles Wählbare, ziel(el, modus): was umrandet wird, stelle(el, dokument): { stelle, name } }; ganzes: Name des ersten Eintrags der Liste
export function leisteStarten(leiste, { neu, dokument, paket, stellen, ganzes = 'Ganze Einheit (Titel und Kapitel)' }) {
  leiste.innerHTML = `<button type="button" class="auf" id="auf" aria-expanded="false"><span>Kommentieren und bearbeiten</span><span id="aufzahl"></span></button>
<h2>Kommentieren und bearbeiten</h2>
<div class="knoepfe"><button type="button" id="mk" aria-pressed="false">Markieren</button><button type="button" id="be" aria-pressed="false">Bearbeiten</button></div>
<p id="hilfe" class="leise" role="status" hidden></p>
<details id="liste"><summary>Stelle aus einer Liste wählen</summary><label for="ort">Stelle</label><select id="ort"></select><div class="knoepfe"><button type="button" id="okomm">Kommentieren</button><button type="button" id="obearb">Bearbeiten</button></div></details>
<p id="lfehler" class="fehler" role="alert"></p>
<form id="kform" hidden><div class="leise" id="kort"></div><div class="zitat" id="kzitat"></div><label for="ktext">Was soll anders sein?</label><textarea id="ktext"></textarea>
<div class="knoepfe"><button class="haupt" type="submit">Senden</button><button type="button" id="sammeln">Sammeln</button><button type="button" id="kweg">Verwerfen</button></div></form>
<form id="bform" hidden><div class="leise" id="bort"></div><div id="bfelder"></div><p id="bfehler" class="fehler" role="alert"></p>
<div class="knoepfe"><button class="haupt" type="submit">Speichern</button><button type="button" id="bweg">Schliessen</button></div></form>
<div id="danach" hidden><p role="status" id="dtext"></p><div class="knoepfe"><button type="button" id="zurueck">Rückgängig</button><button type="button" id="gegen">Chat gegenlesen lassen</button></div></div>
<h2>Kommentare</h2><p id="wach" class="leise" role="status"></p><button type="button" id="alle" class="haupt" hidden></button><ul id="kliste"></ul>`;
  const $ = s => leiste.querySelector(s);
  let modus = null, entwurf = null, offen = null, dran = null, zuletzt = null, gliederung = '', kommentare = '';

  async function ruf(name, o = {}, wo = '#lfehler') {
    const r = await fetch(`/${name}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }).catch(() => null), a = await r?.json().catch(() => null);
    $(wo).textContent = r?.ok ? '' : a?.fehler ?? 'Die Werkstatt antwortet nicht. Ihr Text bleibt hier stehen.'; return r?.ok ? a : null;
  }
  const aufklappen = an => { leiste.classList.toggle('offen', an); $('#auf').setAttribute('aria-expanded', an); };
  $('#auf').onclick = () => aufklappen(!leiste.classList.contains('offen'));

  // ---- Stelle wählen: in der Vorschau oder aus der Liste ----
  function waehlen(m) {
    modus = m; for (const [id, x] of [['#mk', 'markieren'], ['#be', 'bearbeiten']]) $(id).setAttribute('aria-pressed', m === x);
    $('#hilfe').hidden = !m; $('#hilfe').textContent = m === 'markieren' ? 'Wählen Sie in der Vorschau Text aus oder klicken Sie ein Element an. Esc bricht ab.' : m ? 'Klicken Sie in der Vorschau an, was Sie ändern möchten. Esc bricht ab.' : '';
    anhaengen(); dran?.documentElement.classList.toggle('kk-an', !!m); zuletzt?.classList.remove('kk-ziel'); if (m) aufklappen(false);
  }
  // Der Klick gilt der Stelle, nicht der Übung. Die Navigation bleibt bedienbar.
  function anhaengen() {
    const d = dokument(); if (!d || d === dran) return; dran = d;
    const s = d.createElement('style'); s.textContent = `.kk-an :is(${stellen.bereich}),.kk-an :is(${stellen.bereich}) *{cursor:crosshair!important;user-select:text!important}.kk-an iframe{pointer-events:none!important}.kk-an .kk-ziel{outline:3px solid #c26a00!important;outline-offset:2px}`; d.head.append(s);
    const waehlbar = e => modus && e.target.closest?.(stellen.bereich);
    d.addEventListener('mousemove', e => { if (!modus) return; zuletzt?.classList.remove('kk-ziel'); zuletzt = waehlbar(e) ? stellen.ziel(e.target, modus) ?? null : null; zuletzt?.classList.add('kk-ziel'); }, true);
    for (const t of ['pointerdown', 'mousedown', 'mouseup', 'pointerup', 'touchstart', 'touchend', 'dragstart']) d.addEventListener(t, e => { if (waehlbar(e)) e.stopPropagation(); }, true);
    d.addEventListener('click', e => {
      if (!waehlbar(e)) return; e.preventDefault(); e.stopPropagation();
      const el = e.target, s = stellen.stelle(el, d), auswahl = String(d.defaultView.getSelection()).trim();
      const zitat = (auswahl || el.innerText || el.alt || el.getAttribute('aria-label') || '').trim().replace(/\s*\n\s*/g, '\n').slice(0, 800);
      gewaehlt(modus, { paket: paket(), ...s.stelle, zitat }, s.name);
    }, true);
    d.addEventListener('keydown', e => { if (e.key === 'Escape' && modus) waehlen(null); }, true);
  }
  function gewaehlt(m, stelle, name) { waehlen(null); aufklappen(true); if (m === 'bearbeiten') bearbeiten(stelle); else kommentieren({ stelle, name }); }
  setInterval(() => { if (modus && dokument() !== dran) waehlen(modus); }, 400); // neue Fassung während des Wählens
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modus) waehlen(null); });
  $('#mk').onclick = () => waehlen(modus === 'markieren' ? null : 'markieren'); $('#be').onclick = () => waehlen(modus === 'bearbeiten' ? null : 'bearbeiten');
  const ausListe = m => () => { const [k, b] = JSON.parse($('#ort').value); gewaehlt(m, { paket: paket(), ...(k == null ? {} : { kapitel: k }), ...(b == null ? {} : { baustein: b }) }, $('#ort').selectedOptions[0].textContent.trim()); };
  $('#okomm').onclick = ausListe('markieren'); $('#obearb').onclick = ausListe('bearbeiten');

  // ---- Kommentieren ----
  function kommentieren(o) { entwurf = o; $('#kform').hidden = false; $('#kort').textContent = o.name; $('#kzitat').textContent = o.stelle?.zitat ?? ''; $('#kzitat').hidden = !o.stelle?.zitat; $('#sammeln').hidden = !!o.id; $('#ktext').focus(); }
  const kommentarZu = () => { $('#ktext').value = ''; $('#kform').hidden = true; };
  async function abschicken(senden) {
    const text = $('#ktext').value.trim(); if (!text) return $('#ktext').focus();
    if (await (entwurf.id ? ruf('antworten', { id: entwurf.id, text }) : ruf('kommentar', { text, senden, stelle: entwurf.stelle }))) kommentarZu();
  }
  $('#kform').onsubmit = e => { e.preventDefault(); abschicken(true); }; $('#sammeln').onclick = () => abschicken(false); $('#kweg').onclick = kommentarZu; $('#alle').onclick = () => ruf('senden');

  // ---- Bearbeiten: Aus dem Baustein wird ein Formular, jedes Feld gibt mit lesen() seinen Wert zurück ----
  let nr = 0;
  const zahl = (alt, t) => (typeof alt === 'number' && /^-?\d+(\.\d+)?$/.test(t.trim()) ? Number(t) : t);
  function textfeld(wert, name, inZeile) {
    const w = String(wert), reich = /<[a-z]/i.test(w);
    if (!reich || !reichGeht(w)) { const f = neu('textarea'); f.id = `f${++nr}`; f.value = w; f.rows = Math.min(8, 1 + Math.floor(w.length / 38)); let neuer = false; f.oninput = () => { neuer = true; }; return { el: f, id: f.id, name: reich ? `${name} (HTML)` : name, lesen: () => (neuer ? zahl(wert, f.value) : wert) }; }
    const h = neu('div'), f = neu('div', null, 'reich'), l = neu('div', null, 'knoepfe'); let neuer = false; f.contentEditable = 'true'; f.setAttribute('role', 'textbox'); f.setAttribute('aria-multiline', 'true'); f.setAttribute('aria-label', name); f.innerHTML = w; f.oninput = () => { neuer = true; };
    f.onpaste = e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); };
    for (const [t, b] of [['Fett', 'bold'], ['Kursiv', 'italic'], ...(inZeile ? [] : [['Liste', 'insertUnorderedList']])]) { const k = neu('button', t, 'klein'); k.type = 'button'; k.onmousedown = e => e.preventDefault(); k.onclick = () => { f.focus(); document.execCommand(b); }; l.append(k); }
    h.append(f, l); return { el: h, name, lesen: () => (neuer ? htmlLesen(f) : w) };
  }
  // Ein Feld mit Beschriftung. gesperrt: bleibt, wie es ist, und erscheint nicht.
  function feld(wert, key, o) {
    const name = NAMEN[key] ?? key;
    if (Array.isArray(wert)) return listenfeld(wert, key, o);
    if (objekt(wert)) { const g = gruppe(wert, o), h = neu('div'); h.append(neu('div', name, 'name'), g.el); return { el: h, lesen: g.lesen }; }
    if (typeof wert === 'boolean') { const l = neu('label', null, 'haken'), f = neu('input'); f.type = 'checkbox'; f.checked = wert; l.append(f, name); return { el: l, lesen: () => f.checked }; }
    const h = neu('div'), f = textfeld(wert, name, o.inZeile), l = neu(f.id ? 'label' : 'div', f.name, 'name'); if (f.id) l.htmlFor = f.id; h.append(l, f.el); return { el: h, lesen: f.lesen };
  }
  function gruppe(wert, o) {
    const el = neu('div'), teile = Object.entries(wert).map(([k, w]) => { if (o.gesperrt.has(k) || w === null) return [k, () => w]; const f = feld(w, k, o); el.append(f.el); return [k, f.lesen]; });
    return { el, lesen: () => Object.fromEntries(teile.map(([k, l]) => [k, l()])) };
  }
  // Kurse aus freiem HTML: eine flache Liste { name, wert } in der Reihenfolge der Seite
  function felderliste(felder) { const el = neu('div'), teile = felder.map(f => { const x = feld(f.wert, f.name, { inZeile: true }); el.append(x.el); return x.lesen; }); return { el, lesen: () => teile.map(l => l()) }; }
  const kopf = w => ohneTags(w.titel || w.frage || w.aussage || w.vorne || w.richtig || w.name || w.woerter?.[0] || '');
  function listenfeld(werte, key, o) {
    const h = neu('div'), kasten = neu('div'), einzahl = EINZAHL[key] ?? 'Eintrag', teile = []; h.append(neu('div', NAMEN[key] ?? key, 'name'), kasten);
    const fest = o.festeListen || !werte.every(w => objekt(w) || ['string', 'number'].includes(typeof w));
    const zaehlen = () => teile.forEach((t, i) => { t.nummer(i + 1); if (t.weg) t.weg.disabled = teile.length < 2; });
    function dazu(w, frisch) {
      const weg = fest ? null : neu('button', 'Entfernen', 'klein'), t = { weg }; if (weg) { weg.type = 'button'; weg.onclick = () => { teile.splice(teile.indexOf(t), 1); t.el.remove(); zaehlen(); }; }
      if (objekt(w)) {
        const g = gruppe(w, o), s = neu('summary'); t.el = neu('details', null, 'eintrag'); t.el.open = !!frisch || (!!o.zitat && enthaelt(w, o.zitat)); t.el.append(s, g.el, ...(weg ? [weg] : [])); t.lesen = g.lesen; t.nummer = i => { s.textContent = `${einzahl} ${i}${kopf(w) ? `: ${kopf(w).slice(0, 60)}` : ''}`; if (weg) weg.setAttribute('aria-label', `${einzahl} ${i} entfernen`); };
      } else { const f = textfeld(w, einzahl); t.el = neu('div', null, 'zeile'); t.el.append(f.el, ...(weg ? [weg] : [])); t.lesen = f.lesen; t.nummer = i => { (f.id ? f.el : f.el.firstChild).setAttribute('aria-label', `${NAMEN[key] ?? key} ${i}`); if (weg) weg.setAttribute('aria-label', `${NAMEN[key] ?? key} ${i} entfernen`); }; }
      teile.push(t); kasten.append(t.el); return t;
    }
    for (const w of werte) dazu(w); zaehlen();
    const muster = fest ? [] : o.vorlagen[key] ?? [];
    for (const m of muster) { const art = muster.length > 1 ? ('aussage' in m ? 'Richtig/Falsch' : 'Auswahl') : einzahl, b = neu('button', `+ ${art}`, 'klein'); b.type = 'button'; b.onclick = () => { const t = dazu(structuredClone(m), true); zaehlen(); t.el.querySelector('textarea, .reich')?.focus(); }; h.append(b, ' '); }
    return { el: h, lesen: () => teile.map(t => t.lesen()) };
  }
  // Fragen erscheinen im Player einzeln: Der Eintrag, zu dem der angeklickte Text gehört, geht auf.
  const alleTexte = w => (typeof w === 'string' ? [ohneTags(w)] : w && typeof w === 'object' ? Object.values(w).flatMap(alleTexte) : []);
  const enthaelt = (w, zitat) => { const z = ohneTags(zitat); return z.length > 2 && alleTexte(w).some(t => t.length > 2 && (t.includes(z) || (t.length > 12 && z.includes(t)))); };
  let ausgang = '';
  const geaendert = () => offen && JSON.stringify(offen.lesen()) !== ausgang;
  async function bearbeiten(stelle) {
    if (geaendert()) { $('#lfehler').textContent = 'Im Formular stehen noch Änderungen. Speichern oder schliessen Sie es zuerst.'; return $('#bform').scrollIntoView({ block: 'nearest' }); }
    const a = await ruf('oeffnen', stelle); if (!a) return;
    const g = a.felder ? felderliste(a.felder) : gruppe(a.wert, { gesperrt: new Set(a.gesperrt), vorlagen: a.vorlagen, zitat: stelle.zitat, festeListen: a.kapitel == null }); offen = { ...a, lesen: g.lesen }; ausgang = JSON.stringify(g.lesen());
    $('#bort').textContent = a.name; $('#bfelder').replaceChildren(...(g.el.children.length ? [g.el] : [neu('p', 'Hier lässt sich nichts direkt ändern. Schreiben Sie einen Kommentar.')])); $('#bfehler').textContent = ''; $('#danach').hidden = true; $('#bform').hidden = false; $('#bform').scrollIntoView({ block: 'nearest' });
    $('#bfelder').querySelector('details[open] textarea, textarea, .reich')?.focus();
  }
  const formularZu = () => { offen = null; $('#bform').hidden = true; $('#bfelder').replaceChildren(); $('#bfehler').textContent = ''; };
  $('#bform').onsubmit = async e => {
    e.preventDefault(); const a = await ruf('bearbeiten', { kapitel: offen.kapitel, baustein: offen.baustein, summe: offen.summe, wert: offen.lesen() }, '#bfehler'); if (!a) return;
    formularZu(); $('#danach').hidden = false; $('#gegen').hidden = !a.geaendert; $('#dtext').textContent = a.geaendert ? 'Gespeichert. Die Vorschau erneuert sich.' : 'Es war nichts geändert.';
  };
  $('#bweg').onclick = formularZu;
  $('#zurueck').onclick = async () => { if (await ruf('rueckgaengig')) { $('#dtext').textContent = 'Rückgängig gemacht.'; $('#gegen').hidden = true; } };
  $('#gegen').onclick = async () => { if (await ruf('gegenlesen')) $('#danach').hidden = true; };

  // ---- Stand vom Server ----
  function kommentarZeigen(k) {
    const li = neu('li'), kn = neu('div', null, 'knoepfe'), knopf = (t, f) => { const b = neu('button', t); b.type = 'button'; b.setAttribute('aria-label', `${t}: ${k.id}`); b.onclick = f; kn.append(b); };
    li.append(neu('b', `${k.id} ${STAND[k.status]}`), neu('div', k.ort.text, 'leise')); if (k.zitat) li.append(neu('div', k.zitat, 'zitat'));
    for (const v of k.verlauf) li.append(neu('p', `${v.von === 'chat' ? 'Chat' : 'Sie'}: ${v.text}`, v.von));
    if (k.status === 'gesammelt') { knopf('Senden', () => ruf('senden', { id: k.id })); knopf('Löschen', () => ruf('loeschen', { id: k.id })); }
    if (k.status === 'erledigt') knopf('Passt', () => ruf('passt', { id: k.id }));
    if (k.status === 'erledigt' || k.status === 'rueckfrage') knopf(k.status === 'erledigt' ? 'Nachfassen' : 'Antworten', () => kommentieren({ id: k.id, name: `Zu ${k.id}` }));
    if (kn.children.length) li.append(kn); return li;
  }
  return {
    malen(z) {
      const w = $('#wach'); w.dataset.s = z.chat; if (w.textContent !== WACH[z.chat]) w.textContent = WACH[z.chat];
      $('#zurueck').hidden = !z.zurueck;
      const g = JSON.stringify(z.gliederung); if (g !== gliederung) { gliederung = g; const o = (t, v) => { const e = neu('option', t); e.value = JSON.stringify(v); return e; }, war = $('#ort').value; $('#ort').replaceChildren(o(ganzes, []), ...z.gliederung.flatMap((k, i) => k.bausteine.map((b, j) => o(`${i + 1}.${j + 1} ${k.titel}: ${b.titel || b.art}`, [i, j])))); if ([...$('#ort').options].some(x => x.value === war)) $('#ort').value = war; }
      const k = JSON.stringify(z.kommentare); if (k === kommentare) return; kommentare = k; // nur neu zeichnen, wenn sich etwas ändert
      const n = z.kommentare.filter(x => x.status === 'gesammelt').length, antworten = z.kommentare.filter(x => ['erledigt', 'rueckfrage'].includes(x.status)).length;
      $('#alle').hidden = !n; $('#alle').textContent = n === 1 ? 'Gesammelten Kommentar senden' : `Alle ${n} senden`; $('#aufzahl').textContent = antworten ? `${antworten} Antwort${antworten > 1 ? 'en' : ''}` : '';
      $('#kliste').replaceChildren(...z.kommentare.toReversed().map(kommentarZeigen));
    },
    beendet() { waehlen(null); const w = $('#wach'); w.dataset.s = 'weg'; w.textContent = 'Die Werkstatt läuft nicht mehr. Öffnen Sie sie im Chat neu.'; },
  };
}
