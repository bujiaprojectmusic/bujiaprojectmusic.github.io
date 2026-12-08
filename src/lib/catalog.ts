import { getCollection, type CollectionEntry } from 'astro:content';
import type { ImageSource } from '../utils/resolveImage';
import { cargarServicios, precioDe, type Servicio } from './servicios';

// El catálogo junta dos fuentes:
//   - SERVICIOS: vienen de BujíaOps al compilar (src/lib/servicios.ts). Ya no
//     hay .mdx de `category: 'servicio'` en src/content/catalog/.
//   - PRODUCTOS: siguen siendo archivos de src/content/catalog/ con
//     `category: 'producto'` (hoy no hay ninguno).
// Las páginas y tarjetas trabajan con `CatalogoItem`, que no sabe de dónde vino.
export type CatalogoCategoria = 'producto' | 'servicio';

export interface CatalogoItem {
  slug: string;
  name: string;
  category: CatalogoCategoria;
  /** Precio ya formateado para mostrar; sin él no se pinta precio. */
  priceLabel?: string;
  /** Texto corto de la tarjeta (sólo servicios: los productos nunca lo han enseñado). */
  resumen?: string;
  soldOut: boolean;
  /** Foto del repo (productos). */
  image?: ImageSource;
  /** Foto principal de BujíaOps (servicios): URL que se baja y optimiza al compilar. */
  foto?: string;
  servicio?: Servicio;
  producto?: CollectionEntry<'catalog'>;
}

// Categorías del catálogo agrupadas para mostrar como secciones separadas
// por tag, en vez de una sola grilla mezclada.
const CATEGORY_LABELS: Record<CatalogoCategoria, string> = {
  producto: 'Productos',
  servicio: 'Servicios',
};

const resumenDe = (texto: string | null) => (texto ? texto.replace(/\s+/g, ' ').trim() : undefined);

/** Servicios de BujíaOps, en el orden del JSON. */
export async function itemsDeServicios(): Promise<CatalogoItem[]> {
  const { servicios } = await cargarServicios();
  return servicios.map((s) => ({
    slug: s.slug,
    name: s.name,
    category: 'servicio',
    priceLabel: precioDe(s) ?? undefined,
    resumen: resumenDe(s.description),
    soldOut: false,
    foto: s.images[0]?.web,
    servicio: s,
  }));
}

// Con la carpeta sin archivos Astro avisa "collection catalog does not exist
// or is empty" en cada build: se mira antes para no llamarlo en balde.
const hayProductos = Object.keys(import.meta.glob('/src/content/catalog/*.{md,mdx}')).length > 0;

/** Productos del repo (`category: 'producto'`), por `order`. */
export async function itemsDeProductos(): Promise<CatalogoItem[]> {
  if (!hayProductos) return [];
  const entradas = await getCollection('catalog', ({ data }) => data.enabled && data.category === 'producto');
  return entradas
    .sort((a, b) => a.data.order - b.data.order)
    .map((e) => ({
      slug: e.slug,
      name: e.data.name,
      category: 'producto',
      priceLabel: e.data.price != null ? `$${e.data.price.toLocaleString('es-MX')} ${e.data.currency}` : undefined,
      soldOut: e.data.soldOut,
      image: e.data.image,
      producto: e,
    }));
}

/**
 * Todo el catálogo: productos primero y servicios después (como las secciones
 * de la página). Si un producto repite el slug de un servicio gana el servicio,
 * que es el que ya tenía esa dirección.
 */
export async function cargarCatalogo(): Promise<CatalogoItem[]> {
  const servicios = await itemsDeServicios();
  const slugs = new Set(servicios.map((s) => s.slug));
  const productos = (await itemsDeProductos()).filter((p) => {
    if (!slugs.has(p.slug)) return true;
    console.warn(`[catalogo] el producto "${p.slug}" repite el slug de un servicio de BujíaOps: se ignora el producto.`);
    return false;
  });
  return [...productos, ...servicios];
}

export function groupCatalogItems(items: CatalogoItem[]) {
  return (Object.keys(CATEGORY_LABELS) as CatalogoCategoria[])
    .map((key) => ({
      key,
      label: CATEGORY_LABELS[key],
      items: items.filter((item) => item.category === key),
    }))
    .filter((group) => group.items.length > 0);
}
