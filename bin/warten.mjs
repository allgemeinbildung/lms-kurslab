#!/usr/bin/env node
// Wartet still, bis die Lehrperson in der Werkstatt auf «Senden» klickt, und endet dann. Das Ende weckt den Chat.
// Aufruf: node warten.mjs <port>. Exit 0: Kommentare da. Exit 1: Werkstatt nicht (mehr) offen.
import { request } from 'node:http';

const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port < 1 || port > 65535) { console.error('Aufruf: node warten.mjs <port>'); process.exit(2); }
const weg = () => { console.log('Die Werkstatt ist nicht offen. Diesen Befehl nicht neu starten; bei Bedarf kurslab_werkstatt_oeffnen.'); process.exit(1); };
request({ host: '127.0.0.1', port, path: '/warten', method: 'POST', headers: { 'content-type': 'application/json' } }, r => {
  let t = ''; r.setEncoding('utf8'); r.on('data', d => { t += d; }); r.on('error', weg);
  r.on('end', () => { if (r.statusCode !== 200 || !t.trim()) weg(); console.log(t.trim()); });
}).on('error', weg).end('{}');
