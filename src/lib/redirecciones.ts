// ─────────────────────────────────────────────────────────────────────────
// Direcciones /catalogo/<slug> que ya existían y cambiaron de slug en
// BujíaOps. GitHub Pages no tiene redirecciones de servidor: cada una sale
// como una página estática con <meta http-equiv="refresh"> + <link
// rel="canonical"> (lo que genera Astro.redirect en un build estático, igual
// que las URLs viejas del fanzine). Sin dependencias: lo importa también
// astro.config.mjs para sacarlas del sitemap.
// ─────────────────────────────────────────────────────────────────────────

/** dirección anterior → slug actual. Para agregar otra, una línea. */
export const REDIRECCIONES_DE_SLUG: Record<string, string> = {
  // En BujíaOps de producción el servicio express se llama `ajuste-express`;
  // el sitio publicado tenía /catalogo/servicio-express.
  'servicio-express': 'ajuste-express',
};

export interface Redireccion {
  desde: string;
  hacia: string;
}

/**
 * Las redirecciones que SÍ aplican con estos slugs: el destino existe, y la
 * dirección anterior no es hoy un slug real (si BujíaOps volviera a publicar
 * `servicio-express`, manda el servicio, no la redirección).
 */
export function redireccionesActivas(slugs: Iterable<string>, mapa: Record<string, string> = REDIRECCIONES_DE_SLUG): Redireccion[] {
  const hay = new Set(slugs);
  return Object.entries(mapa)
    .filter(([desde, hacia]) => hay.has(hacia) && !hay.has(desde))
    .map(([desde, hacia]) => ({ desde, hacia }));
}
