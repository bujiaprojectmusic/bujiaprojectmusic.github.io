// Huella de los datos del taller (horarios, ubicación, contacto, equipo) con
// los que se compiló este sitio. El workflow .github/workflows/venta.yml la
// compara con la de BujíaOps y, si difieren, vuelve a publicar
// (scripts/taller/taller.mjs --comparar).
import type { APIRoute } from 'astro';
import { cargarTaller } from '../../lib/taller';

export const GET: APIRoute = async () => new Response(`${(await cargarTaller()).huella}\n`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
