// Huella de los servicios con los que se compiló este sitio. El workflow
// .github/workflows/venta.yml la compara con la de BujíaOps y, si difieren,
// vuelve a publicar (scripts/servicios/servicios.mjs --comparar).
import type { APIRoute } from 'astro';
import { cargarServicios } from '../../lib/servicios';

export const GET: APIRoute = async () => new Response(`${(await cargarServicios()).huella}\n`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
