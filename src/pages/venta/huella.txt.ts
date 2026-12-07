// Huella de la venta con la que se compiló este sitio. El workflow
// .github/workflows/venta.yml la compara con la de BujíaOps y, si difieren,
// vuelve a publicar (scripts/venta/venta.mjs --comparar).
import type { APIRoute } from 'astro';
import { cargarVenta } from '../../lib/venta';

export const GET: APIRoute = async () => new Response(`${(await cargarVenta()).huella}\n`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
