// Zeiten im Film und die Faustregeln für Stopps und Zusammenfassung.
export const ABSTAND = { kleinster: 20, richtig: 60, groesster: 90 }; // Sekunden zwischen zwei Stopps

// «3:52», «1:02:03» oder 232 → Sekunden; null, wenn es keine Zeit ist.
export function sekunden(w) {
  if (typeof w === 'number') return Number.isFinite(w) && w >= 0 ? Math.floor(w) : null;
  const m = /^(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)$/.exec(String(w ?? '').trim()); return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
}
export const uhr = s => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = String(Math.floor(s % 60)).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`; };

// Kapitel aus dem Beschrieb unter dem Film, wie YouTube sie selbst liest: Zeilen «0:47 Titel», die erste bei 0:00, mindestens drei.
export function kapitelAus(beschrieb, ende = Infinity) {
  const aus = String(beschrieb ?? '').split(/\r?\n/).map(z => /^\W{0,3}((?:\d{1,2}:)?\d{1,2}:\d{2})\)?\s*[-–—:|]?\s*(\S.*)$/.exec(z.trim())).filter(Boolean).map(m => ({ zeit: sekunden(m[1]), titel: m[2].trim() })).filter(k => k.zeit !== null && k.zeit < ende);
  return aus.length >= 3 && aus[0].zeit === 0 && aus.every((k, i) => !i || k.zeit > aus[i - 1].zeit) ? aus : [];
}

// Vorschlag: rund alle 75 Sekunden ein Stopp, wenn möglich dort, wo ein Kapitel endet; ein Satz Zusammenfassung pro Minute.
export function filmplan(ende, kapitel = []) {
  const saetze = Math.max(1, Math.round(ende / 60)), grenzen = kapitel.slice(1).map(k => k.zeit - 1), stopps = []; let vorher = 0;
  // Nach dem letzten Stopp darf höchstens ein kurzes Stück übrig bleiben: Dort folgt die Zusammenfassung.
  while (ende - vorher > ABSTAND.groesster) {
    const zwischen = kurz => grenzen.filter(g => g - vorher >= kurz && g - vorher <= ABSTAND.groesster + 5 && ende - g >= ABSTAND.kleinster);
    let passend = zwischen(ABSTAND.richtig - 5); if (!passend.length) passend = zwischen(40); // lieber etwas früher am Ende eines Kapitels als mitten darin
    const n = passend.length ? passend.reduce((a, g) => (Math.abs(g - vorher - 75) < Math.abs(a - vorher - 75) ? g : a)) : vorher + 75; stopps.push(n); vorher = n;
  }
  if (!stopps.length) stopps.push(Math.max(5, Math.round(ende * 0.6)));
  return { stopps, saetze };
}
