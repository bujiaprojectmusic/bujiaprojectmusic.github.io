import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { listFanzineRedirects, listFanzinePrueba, listVolumenesOcultos } from './scripts/fanzine-redirects.mjs';
import { fanzine } from './src/config/site.ts';
import { remarkPoema } from './src/utils/poema.ts';
import { REDIRECCIONES_DE_SLUG } from './src/lib/redirecciones.ts';

// Fuera del sitemap: las URLs viejas del fanzine que sólo existen para
// redirigir a /fanzine/vol-NN (meta refresh + canonical) y los volúmenes de
// prueba (`prueba: true`, noindex) y los volúmenes yml con sin_listar o prueba.
// También /fanzine/muestra (página de muestra de componentes, noindex; issue #7),
// /fanzine/kit y /fanzine/kit/fachadas (catálogo de componentes y fixture de fachadas, noindex; issue #17).
// También las direcciones anteriores de /catalogo/<slug> que sólo redirigen (src/lib/redirecciones.ts).
// Y /fanzine/colabora/enviar mientras fanzine.colabora.publicada sea false (issue #12).
const fanzineRedirects = new Set([...listFanzineRedirects(), ...listFanzinePrueba(), ...listVolumenesOcultos(), '/fanzine/muestra', '/fanzine/kit', '/fanzine/kit/fachadas', '/fanzine/kit/poema', ...(fanzine.colabora.publicada ? [] : [fanzine.colabora.ruta]), ...Object.keys(REDIRECCIONES_DE_SLUG).map((s) => `/catalogo/${s}`)]);

export default defineConfig({
  // Dominio real del sitio (GitHub Pages con dominio propio). De acá salen
  // el sitemap y las URLs canónicas; antes se armaba a partir de
  // GITHUB_REPOSITORY y apuntaba a *.github.io.
  site: 'https://bujiaprojectmusic.com',
  base: '/',
  trailingSlash: 'never',
  // Caché de imágenes optimizadas (astro:assets). Por default Astro la
  // guarda en node_modules/.astro, que `npm ci` borra en cada build de
  // CI; la movemos afuera para poder cachearla con actions/cache (ver
  // .github/workflows/deploy.yml) y no reprocesar las fotos que no
  // cambiaron. Está en .gitignore.
  cacheDir: './.astro-cache',
  // Fotos de la venta (/venta): vienen del servicio de medios de BujíaOps y
  // se bajan y optimizan al compilar, igual que las del repo (src/lib/venta.ts).
  image: {
    domains: ['media.bujiops.app'],
  },
  integrations: [
    mdx(),
    sitemap({
      filter: (page) => !fanzineRedirects.has(new URL(page).pathname.replace(/\/$/, '')),
    }),
  ],
  markdown: {
    remarkPlugins: [remarkPoema],
    shikiConfig: {
      theme: 'monokai',
    },
  },
});
