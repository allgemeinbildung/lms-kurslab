// Beispiel für eine eigene Übung: anmelden, alten Stand zeigen, nach dem Prüfen melden.
const $ = id => document.getElementById(id), franken = n => `${n.toFixed(2)} Franken`;
const alt = Kurslab.aufgabe('rechner', { frage: 'Bruttolohn für 1104 Franken netto bei 8 Prozent Abzügen', max: 2,
  // Damit die Prüfung vor dem Speichern die Übung wirklich bedient
  loesen() { for (const [id, w] of [['prozent', 8], ['brutto', 1200]]) { $(id).value = w; $(id).dispatchEvent(new Event('input')); } $('fertig').click(); } });
if (Array.isArray(alt?.antwort)) { $('brutto').value = alt.antwort[0]; $('prozent').value = alt.antwort[1]; $('antwort').textContent = `Ihr letztes Ergebnis: ${alt.punkte} von 2 Punkten.`; }

const werte = () => [Number($('brutto').value), Number($('prozent').value)], netto = ([b, p]) => b * (1 - p / 100);
function zeigen() {
  const w = werte(), n = netto(w);
  $('teil1').style.flex = 100 - w[1]; $('teil2').style.flex = w[1];
  $('netto').textContent = `Abzüge: ${franken(w[0] - n)}. Nettolohn: ${franken(n)}.`;
}
$('brutto').addEventListener('input', zeigen); $('prozent').addEventListener('input', zeigen); zeigen();
$('fertig').addEventListener('click', () => {
  const w = werte(), ziel = Math.abs(netto(w) - 1104) < 0.01, satz = w[1] === 8, punkte = satz && ziel ? 2 : satz ? 1 : 0;
  Kurslab.antwort('rechner', { antwort: w, punkte });
  $('antwort').textContent = punkte === 2 ? 'Richtig: 1200 Franken minus 96 Franken Abzüge ergibt 1104 Franken.' : satz ? 'Der Prozentsatz stimmt. Der Bruttolohn noch nicht: 1104 Franken sind 92 Prozent davon.' : 'Stellen Sie zuerst 8 Prozent Abzüge ein.';
});
