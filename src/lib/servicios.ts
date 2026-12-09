// ─────────────────────────────────────────────────────────────────────────
// Los servicios del taller, leídos de BujíaOps AL COMPILAR
// (scripts/servicios/servicios.mjs tiene la dirección). Reemplazan a los
// .mdx de `category: 'servicio'` que antes vivían en src/content/catalog/:
// ahora se capturan en BujíaOps (Ajustes → Página del taller → Servicios) y
// las páginas /servicios, /catalogo y /catalogo/<slug> salen estáticas, con
// las fotos bajadas y optimizadas (no dependen de BujíaOps al visitarlas).
//
// A diferencia de la venta no hay puesta al día en el navegador: lo que
// cambie entre un build y el siguiente lo cubre .github/workflows/venta.yml
// (compara /servicios/huella.txt y republica).
//
// `SERVICIOS_JSON=<archivo.json>` usa un archivo local en vez de la red
// (tests y trabajo sin conexión).
// ─────────────────────────────────────────────────────────────────────────
import fs from 'node:fs';
import { leerServicios, huellaDeServicios, SERVICIOS_URL, SERVICIOS_VERSION } from '../../scripts/servicios/servicios.mjs';
import { HOSTS_DE_FOTOS } from './venta';
import { redireccionesActivas } from './redirecciones';

export interface ServicioFoto {
  thumbnail: string;
  web: string;
}
export interface ServicioPrecio {
  min: number;
  max: number;
  currency: string;
  /** BujíaOps spec 098: `true` = «Desde $min» (precio variable). */
  from: boolean;
}
export interface Servicio {
  slug: string;
  name: string;
  description: string | null;
  includes: string[];
  /** Texto libre: «2 a 3 días». */
  duration: string | null;
  /** `null` = sin precio publicado: no se enseña ninguno. */
  price: ServicioPrecio | null;
  /** BujíaOps spec 098: `true` = «Se cotiza al revisarlo» (y `price` es `null`). */
  quoted: boolean;
  images: ServicioFoto[];
}
export interface Servicios {
  servicios: Servicio[];
  huella: string;
}

/** Las cuatro direcciones /catalogo/<slug> que ya existían: no deben romperse. */
export const SLUGS_HISTORICOS = ['servicio-express', 'ajuste-basico', 'ajuste-completo', 'ajuste-premium'];

/** Sólo fotos https del servicio de medios de BujíaOps (las mismas de astro.config → image.domains). */
const fotoValida = (u: unknown): u is string => {
  try {
    const url = new URL(String(u));
    return url.protocol === 'https:' && HOSTS_DE_FOTOS.includes(url.hostname);
  } catch {
    return false;
  }
};

const numero = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

function normalizarPrecio(crudo: any): ServicioPrecio | null {
  if (!numero(crudo?.min)) return null;
  // Un `max` ausente o menor que `min` no tiene sentido: el precio es `min`.
  const max = numero(crudo.max) && crudo.max >= crudo.min ? crudo.max : crudo.min;
  return { min: crudo.min, max, currency: String(crudo.currency || 'MXN'), from: crudo.from === true };
}

export function normalizar(crudo: any): Servicio | null {
  // El slug va en la ruta del sitio (/catalogo/<slug>): sólo lo que BujíaOps genera.
  if (!/^[a-z0-9][a-z0-9-]*$/.test(String(crudo?.slug ?? '')) || !String(crudo?.name ?? '').trim()) return null;
  return {
    slug: crudo.slug,
    name: String(crudo.name).trim(),
    description: crudo.description ? String(crudo.description).trim() || null : null,
    includes: (Array.isArray(crudo.includes) ? crudo.includes : []).map((t: unknown) => String(t ?? '').trim()).filter(Boolean),
    duration: crudo.duration ? String(crudo.duration).trim() || null : null,
    price: normalizarPrecio(crudo.price),
    quoted: crudo.quoted === true && !numero(crudo.price?.min),
    images: (Array.isArray(crudo.images) ? crudo.images : []).filter((f: any) => fotoValida(f?.web) && fotoValida(f?.thumbnail)),
  };
}

/**
 * Avisa (sin fallar) de las URLs históricas que quedarían en 404: BujíaOps ya
 * no trae su slug y tampoco hay una redirección activa (src/lib/redirecciones.ts).
 */
export function slugsHistoricosFaltantes(servicios: Pick<Servicio, 'slug'>[]): string[] {
  const slugs = servicios.map((s) => s.slug);
  const hay = new Set(slugs);
  const redirigidas = new Set(redireccionesActivas(slugs).map((r) => r.desde));
  return SLUGS_HISTORICOS.filter((s) => !hay.has(s) && !redirigidas.has(s));
}

let cache: Promise<Servicios> | undefined;

/** Los servicios de este build (se leen una sola vez). */
export function cargarServicios(): Promise<Servicios> {
  cache ??= (async () => {
    let data: { services: unknown[] };
    const archivo = process.env.SERVICIOS_JSON;
    if (archivo) {
      data = JSON.parse(fs.readFileSync(archivo, 'utf8'));
      if ((data as any).version !== SERVICIOS_VERSION) throw new Error(`${archivo}: versión de servicios.json no soportada`);
      if (!Array.isArray(data.services)) throw new Error(`${archivo}: no trae \`services\``);
    } else {
      try {
        data = await leerServicios(SERVICIOS_URL);
      } catch (e) {
        // En CI no se publica un sitio sin servicios porque BujíaOps no contestó:
        // borraría páginas que la gente ya compartió. En local sólo avisa.
        if (process.env.CI) throw e;
        console.warn(`[servicios] ${(e as Error).message} — sigo con la lista vacía (sólo en local).`);
        data = { services: [] };
      }
    }
    const servicios = data.services.map(normalizar).filter((s): s is Servicio => s !== null);
    // Tampoco se publica sin servicios aunque BujíaOps conteste (404 = página
    // del taller sin publicar, o endpoint aún sin desplegar). Para vaciarlos a
    // propósito: SERVICIOS_PERMITIR_VACIO=1.
    if (servicios.length === 0 && process.env.CI && !archivo && process.env.SERVICIOS_PERMITIR_VACIO !== '1') {
      throw new Error(`BujíaOps no devolvió ningún servicio (${SERVICIOS_URL}): no se publica un sitio sin servicios. Si es a propósito, SERVICIOS_PERMITIR_VACIO=1.`);
    }
    const faltan = slugsHistoricosFaltantes(servicios);
    if (servicios.length && faltan.length) {
      console.warn(`[servicios] AVISO: estas direcciones que ya existían quedarán en 404 porque BujíaOps no trae su slug: ${faltan.map((s) => `/catalogo/${s}`).join(', ')}`);
    }
    return { servicios, huella: huellaDeServicios(data.services) };
  })();
  return cache;
}

const peso = (n: number) => `$${n.toLocaleString('es-MX')}`;

/**
 * Precio para mostrar (BujíaOps spec 098): «Desde $500» si el servicio es de
 * precio variable (`from`) o trae un rango, «$500 MXN» si es fijo, «Se cotiza
 * al revisarlo» si BujíaOps lo marca (`quoted`), y `null` (nada) si no enseña
 * precio. Un JSON anterior al spec 098 (sin `from` ni `quoted`) se lee igual
 * que antes.
 */
export function precioDe(servicio: Pick<Servicio, 'price'> & { quoted?: boolean }): string | null {
  const p = servicio.price;
  if (!p) return servicio.quoted ? 'Se cotiza al revisarlo' : null;
  return p.from || p.min !== p.max ? `Desde ${peso(p.min)}` : `${peso(p.min)} ${p.currency}`;
}

/** Párrafos de un texto libre (la descripción), sin líneas vacías. */
export const parrafosDe = (texto: string | null): string[] => (texto ?? '').split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean);
