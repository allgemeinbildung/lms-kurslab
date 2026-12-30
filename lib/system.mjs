// Prüft, was auf dem Gerät vorhanden sein muss. Ohne Abhängigkeiten geladen, damit die Meldung auch ohne node_modules kommt.
export const NODE_MIN = 22;
export const nodeFehler = (version = process.versions.node) => (Number(version.split('.')[0]) >= NODE_MIN ? null : `Es braucht Node ${NODE_MIN} oder neuer, hier läuft Node ${version}. Neue Fassung: https://nodejs.org (LTS).`);

export async function systemPruefen() {
  const aus = [], knoten = nodeFehler(); aus.push({ ok: !knoten, text: knoten ?? `Node ${process.versions.node}` });
  try { for (const p of ['yaml', 'zod', 'playwright-core', '@modelcontextprotocol/server', '@missing-elements/h5p-author', '@missing-elements/h5p-embed', '@missing-elements/h5p-verify']) import.meta.resolve(p); await import('yaml'); aus.push({ ok: true, text: 'Pakete installiert' }); } catch { aus.push({ ok: false, text: 'Die Pakete fehlen. Im Ordner des Werkzeugs «npm ci» ausführen.' }); return aus; }
  try { const { browserStarten } = await import('./browser.mjs'), b = await browserStarten(); aus.push({ ok: true, text: `Browser ${b.version()}` }); await b.close(); } catch (x) { aus.push({ ok: false, text: x.message }); }
  return aus;
}
