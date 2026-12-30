// Aus dem Link, den man im Browser kopiert, wird die Nummer des Beitrags (Film oder Hörbeitrag). null: kein SRG-Link; '' : SRG-Link ohne Nummer.
export function srgUrn(adresse) {
  let u; try { u = new URL(adresse); } catch { return null; }
  if (!/(^|\.)(srf|rts|rsi|rtr|swissinfo)\.ch$/.test(u.hostname)) return null;
  const urn = u.searchParams.get('urn'), id = u.searchParams.get('id'), sender = u.hostname.split('.').at(-2);
  if (/^urn:[a-z]+:(video|audio):[\w-]+$/.test(urn ?? '')) return urn;
  const teil = u.searchParams.get('partId') ?? id; if (/^\/audio\//.test(u.pathname) && /^[\w-]{6,}$/.test(teil ?? '')) return `urn:${sender}:audio:${teil}`;
  return /^\/play\/tv\//.test(u.pathname) && /^[\w-]{6,}$/.test(id ?? '') && sender !== 'swissinfo' ? `urn:${sender}:video:${id}` : '';
}
// Alle Formen von YouTube-Links auf die eine, die der Player sicher kennt.
export function youtube(adresse) {
  let u; try { u = new URL(adresse); } catch { return null; }
  const id = u.hostname === 'youtu.be' ? u.pathname.slice(1) : /(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname) ? u.searchParams.get('v') ?? /^\/(?:shorts|embed|live)\/([\w-]+)/.exec(u.pathname)?.[1] : null;
  return /^[\w-]{11}$/.test(id ?? '') ? `https://www.youtube.com/watch?v=${id}` : null;
}
