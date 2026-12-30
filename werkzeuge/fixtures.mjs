// Schreibt die Testquellen in test/fixtures/ neu. Danach den Unterschied in Git lesen: Er zeigt, was sich im Paket ändert.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { uebersetzen } from '../lib/einheit.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..'), ziel = join(WURZEL, 'test', 'fixtures');
const lies = n => parse(readFileSync(join(WURZEL, 'einheiten', n, `${n}.yaml`), 'utf8')), quelle = (e, basis, z) => uebersetzen(e, { basis, ziel: z }).quelle;
const schreib = (n, q) => writeFileSync(join(ziel, `${n}.json`), JSON.stringify(q, null, 2) + '\n');
mkdirSync(ziel, { recursive: true });

schreib('alle-bausteine', quelle(lies('alle-bausteine'), join(WURZEL, 'einheiten', 'alle-bausteine')));
const k = lies('kostenbeteiligung'), nur = (...arten) => ({ titel: k.titel, kapitel: k.kapitel.map(x => ({ titel: x.titel, bausteine: x.bausteine.filter(b => arten.includes(b.art)) })).filter(x => x.bausteine.length) });
schreib('buch', { ...quelle(nur('einfuehrung', 'text', 'karteikarten', 'fragenset', 'lueckentext'), WURZEL, 'scorm'), title: 'Buch' });
schreib('luecken', { ...quelle(nur('lueckentext'), WURZEL, 'scorm'), title: 'Lücken' });
schreib('einzelfrage', {
  type: 'H5P.MultiChoice', title: 'Einzelfrage', language: 'de', license: 'CC BY-SA', licenseVersion: '4.0', authors: [{ name: 'Test', role: 'Author' }],
  params: { question: '<p>Was zahlen Sie bei der ersten Arztrechnung im Jahr zuerst?</p>', behaviour: { type: 'single' }, answers: [
    { text: 'Die Franchise', correct: true, tipsAndFeedback: { chosenFeedback: 'Richtig. Der Selbstbehalt beginnt erst danach.' } },
    { text: 'Den Selbstbehalt', correct: false, tipsAndFeedback: { chosenFeedback: 'Zuerst zahlen Sie die Franchise, danach den Selbstbehalt.' } },
  ] },
});
