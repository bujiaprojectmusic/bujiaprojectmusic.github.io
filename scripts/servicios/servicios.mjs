#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────
// Los servicios del taller vienen de BujíaOps, igual que la venta: se
// capturan en Ajustes → Página del taller → Servicios y salen por una
// dirección pública de sólo lectura (contrato `servicios.json` v1). Es el
// mismo servidor que la venta, así que la dirección se deriva de VENTA_URL
// (scripts/venta/venta.mjs): un solo lugar sabe dónde vive BujíaOps.
//
// Este archivo es el ÚNICO lugar con esa dirección y con la "huella" de los
// servicios: lo usan el build (src/lib/servicios.ts) y el workflow que
// revisa si hay que republicar (.github/workflows/venta.yml). Sin
// dependencias: corre con `node` a secas.
//
// Uso (workflow):
//   node scripts/servicios/servicios.mjs --comparar https://bujiaprojectmusic.com/servicios/huella.txt
//   → imprime `cambio=true|false` (y el motivo por stderr).
// ─────────────────────────────────────────────────────────────────────────
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { VENTA_URL } from '../venta/venta.mjs';

/** La dirección de los servicios en BujíaOps: mismo origen que venta.json. */
export const SERVICIOS_URL = new URL('/servicios.json', VENTA_URL).href;

/** Versión del contrato que este sitio entiende. */
export const SERVICIOS_VERSION = 1;

/** Huella de lo publicado: cambia si cambia cualquier dato de cualquier servicio (o su orden). */
export function huellaDeServicios(servicios) {
  return createHash('sha256').update(JSON.stringify(servicios ?? [])).digest('hex');
}

/**
 * Lee los servicios. `404` es una respuesta válida del contrato (página del
 * taller sin publicar): la lista viene vacía. Cualquier otra falla —red,
 * 5xx, otra versión— lanza, para no confundir "se cayó" con "no hay nada".
 */
export async function leerServicios(url = SERVICIOS_URL, { intentos = 3, esperaMs = 1500 } = {}) {
  let ultimo;
  for (let i = 0; i < intentos; i++) {
    try {
      const res = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      if (res.status === 404) return { version: SERVICIOS_VERSION, services: [] };
      if (!res.ok) throw new Error(`respondió ${res.status}`);
      const data = await res.json();
      if (data?.version !== SERVICIOS_VERSION) throw new Error(`versión ${data?.version}; este sitio entiende la ${SERVICIOS_VERSION}`);
      if (!Array.isArray(data.services)) throw new Error('la respuesta no trae `services`');
      return data;
    } catch (e) {
      ultimo = e;
      if (i < intentos - 1) await new Promise((r) => setTimeout(r, esperaMs * (i + 1)));
    }
  }
  throw new Error(`No pude leer los servicios (${url}): ${ultimo?.message ?? ultimo}`);
}

// ── CLI ──────────────────────────────────────────────────────────────────
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const i = process.argv.indexOf('--comparar');
  const publicada = i > -1 ? process.argv[i + 1] : null;
  if (!publicada) {
    console.error('Uso: node scripts/servicios/servicios.mjs --comparar <url de /servicios/huella.txt>');
    process.exit(2);
  }
  try {
    const { services } = await leerServicios();
    // Sin servicios (404: página del taller sin publicar) el build de CI se
    // niega a compilar —un sitio sin servicios no se publica—, así que
    // republicar sólo produciría deploys fallidos cada media hora.
    if (services.length === 0) {
      console.error('::warning::BujíaOps no devuelve servicios (¿página del taller sin publicar?): no se republica.');
      console.log('cambio=false');
    } else {
      const viva = huellaDeServicios(services);
      const res = await fetch(publicada, { signal: AbortSignal.timeout(15000), cache: 'no-store' });
      // Sin huella publicada (primer deploy con servicios): hay que publicar.
      const actual = res.ok ? (await res.text()).trim() : '';
      const cambio = viva !== actual;
      console.error(cambio ? `Los servicios cambiaron (publicada ${actual.slice(0, 12) || '—'}, viva ${viva.slice(0, 12)}).` : 'Los servicios no cambiaron.');
      console.log(`cambio=${cambio}`);
    }
  } catch (e) {
    // BujíaOps o el sitio no contestaron: no se republica a ciegas.
    console.error(`::warning::${e.message}`);
    console.log('cambio=false');
  }
}
