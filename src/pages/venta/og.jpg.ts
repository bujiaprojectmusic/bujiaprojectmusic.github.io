// Tarjeta para compartir /venta: la foto del primer artículo y el título de
// la sección. Sin artículos queda la tarjeta sólo con texto.
import type { APIRoute } from 'astro';
import { cargarVenta } from '../../lib/venta';
import { tarjetaOg } from '../../lib/ventaOg';
import { site, taller } from '../../config/site';

export const GET: APIRoute = async () => {
  const { items } = await cargarVenta();
  const jpg = await tarjetaOg({
    foto: items.find((i) => i.images.length)?.images[0].web,
    titulo: site.title,
    precio: items.length === 1 ? '1 artículo' : items.length ? `${items.length} artículos` : taller.venta.title,
  });
  return new Response(jpg, { headers: { 'content-type': 'image/jpeg' } });
};
