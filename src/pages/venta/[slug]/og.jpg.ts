// Tarjeta para compartir de cada artículo (og:image): ver src/lib/ventaOg.ts.
import type { APIRoute, GetStaticPaths } from 'astro';
import { cargarVenta, precioDe, type VentaItem } from '../../../lib/venta';
import { tarjetaOg } from '../../../lib/ventaOg';

export const getStaticPaths: GetStaticPaths = async () =>
  (await cargarVenta()).items.map((item) => ({ params: { slug: item.slug }, props: { item } }));

export const GET: APIRoute = async ({ props }) => {
  const item = props.item as VentaItem;
  const jpg = await tarjetaOg({ foto: item.images[0]?.web, titulo: item.name, precio: precioDe(item) });
  return new Response(jpg, { headers: { 'content-type': 'image/jpeg' } });
};
