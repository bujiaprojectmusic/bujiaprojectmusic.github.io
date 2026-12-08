#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────
// Los datos del taller (horarios, ubicación, contacto y equipo) vienen de
// BujíaOps: se capturan en Ajustes → Página del taller y salen por una
// dirección pública de sólo lectura (contrato `taller.json` v1, spec 097).
// Es el mismo servidor que la venta y los servicios, así que la dirección se
// deriva de VENTA_URL (scripts/venta/venta.mjs): un solo lugar sabe dónde
// vive BujíaOps.
//
// Este archivo es el ÚNICO lugar con esa dirección y con la "huella" de lo
// que el sitio usa del taller: lo usan el build (src/lib/taller.ts) y el
// workflow que revisa si hay que republicar (.github/workflows/venta.yml).
// Sin dependencias: corre con `node` a secas.
//
// Uso (workflow):
//   node scripts/taller/taller.mjs --comparar https://bujiaprojectmusic.com/taller/huella.txt
//   → imprime `cambio=true|false` (y el motivo por stderr).
// ─────────────────────────────────────────────────────────────────────────
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { VENTA_URL } from '../venta/venta.mjs';

/** La dirección de los datos del taller en BujíaOps: mismo origen que venta.json. */
export const TALLER_URL = new URL('/taller.json', VENTA_URL).href;

/** Versión del contrato que este sitio entiende. */
export const TALLER_VERSION = 1;

/**
 * Huella de lo que el sitio USA del taller: equipo, sucursales (dirección,
 * mapa y horario) y contacto. Quiénes somos, preguntas y galería no entran:
 * el sitio no las lee, y republicar por ellas sería ruido. Cambia si cambia
 * cualquiera de esos datos (o su orden). `null` y ausente dan la misma huella.
 */
export function huellaDeTaller(data) {
  const { team = null, branches = null, contact = null } = data ?? {};
  return createHash('sha256').update(JSON.stringify({ team, branches, contact })).digest('hex');
}

/**
 * Lee los datos del taller. `404` es una respuesta válida del contrato
 * (página del taller sin publicar, o BujíaOps todavía sin este endpoint):
 * devuelve `null` y el sitio se queda con lo que tiene escrito a mano.
 * Cualquier otra falla —red, 5xx, otra versión— lanza, para no confundir
 * "se cayó" con "no hay nada".
 */
export async function leerTaller(url = TALLER_URL, { intentos = 3, esperaMs = 1500 } = {}) {
  let ultimo;
  for (let i = 0; i < intentos; i++) {
    try {
      const res = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`respondió ${res.status}`);
      const data = await res.json();
      if (data?.version !== TALLER_VERSION) throw new Error(`versión ${data?.version}; este sitio entiende la ${TALLER_VERSION}`);
      return data;
    } catch (e) {
      ultimo = e;
      if (i < intentos - 1) await new Promise((r) => setTimeout(r, esperaMs * (i + 1)));
    }
  }
  throw new Error(`No pude leer los datos del taller (${url}): ${ultimo?.message ?? ultimo}`);
}

// ── CLI ──────────────────────────────────────────────────────────────────
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const i = process.argv.indexOf('--comparar');
  const publicada = i > -1 ? process.argv[i + 1] : null;
  if (!publicada) {
    console.error('Uso: node scripts/taller/taller.mjs --comparar <url de /taller/huella.txt>');
    process.exit(2);
  }
  try {
    const data = await leerTaller();
    if (data === null) {
      // 404: BujíaOps no publica datos del taller. El sitio ya se compiló con
      // lo escrito a mano; republicar no cambiaría nada.
      console.error('::warning::BujíaOps no devuelve datos del taller (¿página sin publicar?): no se republica.');
      console.log('cambio=false');
    } else {
      const viva = huellaDeTaller(data);
      const res = await fetch(publicada, { signal: AbortSignal.timeout(15000), cache: 'no-store' });
      // Sin huella publicada (primer deploy con taller.json): hay que publicar.
      const actual = res.ok ? (await res.text()).trim() : '';
      const cambio = viva !== actual;
      console.error(cambio ? `Los datos del taller cambiaron (publicada ${actual.slice(0, 12) || '—'}, viva ${viva.slice(0, 12)}).` : 'Los datos del taller no cambiaron.');
      console.log(`cambio=${cambio}`);
    }
  } catch (e) {
    // BujíaOps o el sitio no contestaron: no se republica a ciegas.
    console.error(`::warning::${e.message}`);
    console.log('cambio=false');
  }
}
