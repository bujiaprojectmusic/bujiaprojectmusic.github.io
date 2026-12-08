// ─────────────────────────────────────────────────────────────────────────
// La venta del taller, leída de BujíaOps AL COMPILAR (scripts/venta/venta.mjs
// tiene la dirección). Las páginas /venta y /venta/<slug> salen estáticas:
// cargan rápido y traen su vista previa para WhatsApp y Facebook, que no
// ejecutan JavaScript. Lo que cambie entre un build y el siguiente lo cubre
// el script de src/components/taller/VentaAlDia.astro.
//
// `VENTA_JSON=<archivo.json>` usa un archivo local en vez de la red (tests y
// trabajo sin conexión).
// ─────────────────────────────────────────────────────────────────────────
import fs from 'node:fs';
import { leerVenta, huellaDeVenta, VENTA_URL, VENTA_VERSION } from '../../scripts/venta/venta.mjs';
import { whatsapp } from '../data/taller';

export interface VentaFoto {
  thumbnail: string;
  web: string;
}
export interface VentaItem {
  slug: string;
  name: string;
  description: string | null;
  /** `null` = precio a tratar (o con el dueño, si el artículo es de un tercero). */
  price: number | null;
  currency: string;
  /** La página del artículo en BujíaOps. */
  url: string;
  owner: { name: string; phone: string } | null;
  offSite: boolean;
  images: VentaFoto[];
}
export interface Venta {
  items: VentaItem[];
  huella: string;
}

export const A_TRATAR = 'Precio a tratar';
export const CON_EL_DUENO = 'Precio con el dueño';

/** Sólo fotos https del servicio de medios de BujíaOps (las mismas de astro.config → image.domains). */
export const HOSTS_DE_FOTOS = ['media.bujiops.app'];
const fotoValida = (u: unknown): u is string => {
  try {
    const url = new URL(String(u));
    return url.protocol === 'https:' && HOSTS_DE_FOTOS.includes(url.hostname);
  } catch {
    return false;
  }
};

function normalizar(crudo: any): VentaItem | null {
  // El slug va en la ruta del sitio: sólo lo que BujíaOps genera.
  if (!/^[a-z0-9][a-z0-9-]*$/.test(String(crudo?.slug ?? '')) || !String(crudo?.name ?? '').trim()) return null;
  const owner = crudo.owner && String(crudo.owner.name ?? '').trim() ? { name: String(crudo.owner.name).trim(), phone: String(crudo.owner.phone ?? '') } : null;
  return {
    slug: crudo.slug,
    name: String(crudo.name).trim(),
    description: crudo.description ? String(crudo.description).trim() : null,
    price: typeof crudo.price === 'number' ? crudo.price : null,
    currency: crudo.currency || 'MXN',
    url: String(crudo.url ?? ''),
    owner,
    offSite: crudo.offSite === true,
    images: (Array.isArray(crudo.images) ? crudo.images : []).filter((f: any) => fotoValida(f?.web) && fotoValida(f?.thumbnail)),
  };
}

let cache: Promise<Venta> | undefined;

/** La venta de este build (se lee una sola vez). */
export function cargarVenta(): Promise<Venta> {
  cache ??= (async () => {
    let data: { items: unknown[] };
    const archivo = process.env.VENTA_JSON;
    if (archivo) {
      data = JSON.parse(fs.readFileSync(archivo, 'utf8'));
      if ((data as any).version !== VENTA_VERSION) throw new Error(`${archivo}: versión de venta.json no soportada`);
    } else {
      try {
        data = await leerVenta(VENTA_URL);
      } catch (e) {
        // En CI no se publica un sitio sin la venta porque BujíaOps no contestó:
        // eso borraría páginas que la gente ya compartió. En local sólo avisa.
        if (process.env.CI) throw e;
        console.warn(`[venta] ${(e as Error).message} — sigo con la venta vacía (sólo en local).`);
        data = { items: [] };
      }
    }
    const items = data.items.map(normalizar).filter((i): i is VentaItem => i !== null);
    return { items, huella: huellaDeVenta(data.items) };
  })();
  return cache;
}

/** `8500` → "$8,500 MXN"; sin precio, «Precio a tratar» o «Precio con el dueño». */
export function precioDe(item: Pick<VentaItem, 'price' | 'currency' | 'owner'>): string {
  if (item.price === null) return item.owner ? CON_EL_DUENO : A_TRATAR;
  return `$${item.price.toLocaleString('es-MX')} ${item.currency}`;
}

/** Número para wa.me: sólo dígitos, con 52 al frente si vienen 10. `null` si no es un teléfono. */
function numeroWhatsapp(telefono: string): string | null {
  const d = telefono.replace(/\D/g, '');
  if (d.length < 10 || d.length > 15) return null;
  return d.length === 10 ? `52${d}` : d;
}

/**
 * «Me interesa por WhatsApp», con el artículo y su liga ya escritos. Si el
 * artículo es de un tercero, el mensaje le llega al dueño y no al taller
 * (misma regla que la página del taller en BujíaOps).
 */
export function ligaMeInteresa(item: VentaItem, urlDelArticulo: string, telefonoDelTaller: string = whatsapp.e164): string | null {
  // `telefonoDelTaller`: el WhatsApp que BujíaOps publica (src/lib/taller.ts); sin él, el escrito a mano.
  const numero = numeroWhatsapp(item.owner ? item.owner.phone : telefonoDelTaller);
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(`Hola, me interesa "${item.name}" que vi en ${urlDelArticulo}`)}`;
}

/** Resumen de una línea para <meta description> y la vista previa al compartir. */
export function resumenDe(item: VentaItem): string {
  const partes = [precioDe(item), item.owner ? `Lo vende ${item.owner.name}` : null, item.description?.replace(/\s+/g, ' ')].filter(Boolean);
  const texto = partes.join(' · ');
  return texto.length > 180 ? `${texto.slice(0, 177).trimEnd()}…` : texto;
}
