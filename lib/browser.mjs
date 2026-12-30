// Startet den installierten Browser: Chrome, sonst Edge. Nichts wird heruntergeladen.
import { chromium } from 'playwright-core';

export async function browserStarten(optionen = {}) {
  const gruende = [];
  for (const channel of ['chrome', 'msedge']) try { return await chromium.launch({ ...optionen, channel }); } catch (x) { gruende.push(x.message.split('\n')[0]); }
  throw new Error(`Es braucht Google Chrome oder Microsoft Edge, keiner der beiden liess sich starten. [${gruende.join(' | ')}]`);
}
