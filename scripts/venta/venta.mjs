#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────
// La venta del taller viene de BujíaOps, que hace de CMS: los artículos se
// capturan en Ajustes → Página del taller → Venta de garage y salen por una
// dirección pública de sólo lectura (contrato `venta.json` v1). Este archivo
// es el ÚNICO lugar con esa dirección y con la "huella" de la venta: lo usan
// el build (src/lib/venta.ts) y el workflow que revisa si hay que republicar
// (.github/workflows/venta.yml). Sin dependencias: corre con `node` a secas.
//
// Uso (workflow):
//   node scripts/venta/venta.mjs --comparar https://bujiaprojectmusic.com/venta/huella.txt
//   → imprime `cambio=true|false` (y el motivo por stderr).
// ─────────────────────────────────────────────────────────────────────────
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

/** La dirección de la venta en BujíaOps (producción). */
export const VENTA_URL = 'https://bujiapm.bujiops.app/venta.json';

/** Versión del contrato que este sitio entiende. */
export const VENTA_VERSION = 1;

/** Huella de lo publicado: cambia si cambia cualquier dato de cualquier artículo. */
export function huellaDeVenta(items) {
  return createHash('sha256').update(JSON.stringify(items ?? [])).digest('hex');
}

/**
 * Lee la venta. `404` es una respuesta válida del contrato (página en
 * borrador o sin plan): la venta está vacía. Cualquier otra falla —red,
 * 5xx, otra versión— lanza, para no confundir "se cayó" con "no hay nada".
 */
export async function leerVenta(url = VENTA_URL, { intentos = 3, esperaMs = 1500 } = {}) {
  let ultimo;
  for (let i = 0; i < intentos; i++) {
    try {
      const res = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      if (res.status === 404) return { version: VENTA_VERSION, items: [] };
      if (!res.ok) throw new Error(`respondió ${res.status}`);
      const data = await res.json();
      if (data?.version !== VENTA_VERSION) throw new Error(`versión ${data?.version}; este sitio entiende la ${VENTA_VERSION}`);
      if (!Array.isArray(data.items)) throw new Error('la respuesta no trae `items`');
      return data;
    } catch (e) {
      ultimo = e;
      if (i < intentos - 1) await new Promise((r) => setTimeout(r, esperaMs * (i + 1)));
    }
  }
  throw new Error(`No pude leer la venta (${url}): ${ultimo?.message ?? ultimo}`);
}

// ── CLI ──────────────────────────────────────────────────────────────────
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const i = process.argv.indexOf('--comparar');
  const publicada = i > -1 ? process.argv[i + 1] : null;
  if (!publicada) {
    console.error('Uso: node scripts/venta/venta.mjs --comparar <url de /venta/huella.txt>');
    process.exit(2);
  }
  try {
    const viva = huellaDeVenta((await leerVenta()).items);
    const res = await fetch(publicada, { signal: AbortSignal.timeout(15000), cache: 'no-store' });
    // Sin huella publicada (primer deploy, o el sitio aún no trae /venta): hay que publicar.
    const actual = res.ok ? (await res.text()).trim() : '';
    const cambio = viva !== actual;
    console.error(cambio ? `La venta cambió (publicada ${actual.slice(0, 12) || '—'}, viva ${viva.slice(0, 12)}).` : 'La venta no cambió.');
    console.log(`cambio=${cambio}`);
  } catch (e) {
    // BujíaOps o el sitio no contestaron: no se republica a ciegas.
    console.error(`::warning::${e.message}`);
    console.log('cambio=false');
  }
}
