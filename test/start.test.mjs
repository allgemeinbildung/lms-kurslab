import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { arbeitsordnerWaehlen, paketeInstallieren } from '../lib/start.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..'), json = p => JSON.parse(readFileSync(join(WURZEL, p), 'utf8'));
const mitOrdner = async tun => { const t = mkdtempSync(join(tmpdir(), 'h5p-start-')); try { await tun(t); } finally { rmSync(t, { recursive: true, force: true }); } };

test('Arbeitsordner: Projekt, sonst ein fester Ordner im Benutzerordner', () => mitOrdner(t => {
  const heim = join(t, 'heim'), wurzel = join(heim, '.codex', 'plugins', 'lms-kurslab'), projekt = join(heim, 'projekt'), fest = join(heim, 'lms-kurslab'); for (const o of [wurzel, projekt]) mkdirSync(o, { recursive: true });
  const w = (cwd, umgebung = {}) => arbeitsordnerWaehlen({ wurzel, cwd, umgebung, heim });
  assert.equal(w(projekt), projekt); assert.equal(w(wurzel, { CLAUDE_PROJECT_DIR: projekt }), projekt);
  for (const cwd of [wurzel, heim, join(heim, '.codex')]) assert.equal(w(cwd), fest, cwd);
  assert.equal(w(projekt, { KURSLAB_ARBEITSORDNER: join(t, 'eigen') }), join(t, 'eigen')); assert.ok(homedir());
}));

test('Pakete: einmal installieren, auch bei zwei Starts zugleich; Abbruch lässt keine Sperre liegen', () => mitOrdner(async t => {
  let n = 0; const npm = async w => { n++; await new Promise(o => setTimeout(o, 80)); mkdirSync(join(w, 'node_modules')); writeFileSync(join(w, 'node_modules', '.package-lock.json'), '{}'); };
  await assert.rejects(paketeInstallieren(t, { npm: async () => { throw new Error('kein Netz'); }, takt: 10 }), /kein Netz/); assert.ok(!existsSync(join(t, '.installation')));
  await Promise.all([paketeInstallieren(t, { npm, takt: 10 }), paketeInstallieren(t, { npm, takt: 10 })]); await paketeInstallieren(t, { npm }); assert.equal(n, 1); assert.ok(!existsSync(join(t, '.installation')));
  // Sperre eines beendeten Prozesses hält nicht auf
  const tot = spawnSync(process.execPath, ['-e', '']).pid; rmSync(join(t, 'node_modules'), { recursive: true }); mkdirSync(join(t, '.installation')); writeFileSync(join(t, '.installation', 'pid'), String(tot));
  await paketeInstallieren(t, { npm, takt: 10, grenze: 2000 }); assert.equal(n, 2);
}));

test('Beschreibungen: überall dieselbe Fassung, dieselbe Skill, derselbe Start', () => {
  const v = json('package.json').version, starts = [];
  for (const p of ['.claude-plugin/plugin.json', '.codex-plugin/plugin.json', '.antigravity-plugin/plugin.json']) { const m = json(p); assert.equal(m.name, 'lms-kurslab', p); assert.equal(m.version, v, p); if (m.mcpServers?.['lms-kurslab']) starts.push(m.mcpServers['lms-kurslab']); }
  starts.push(json('mcp_config.json').mcpServers['lms-kurslab'], json('codex.mcp.json').mcpServers['lms-kurslab']); assert.equal(starts.length, 3);
  for (const s of starts) { assert.equal(s.command, 'node'); assert.match(s.args[0], /bin\/start\.mjs$/); }
  const kopf = parse(/^---\n([\s\S]*?)\n---/.exec(readFileSync(join(WURZEL, 'skills', 'lms-kurslab', 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n'))[1]); assert.equal(kopf.name, 'lms-kurslab'); assert.ok(kopf.description.length < 1024);
});
