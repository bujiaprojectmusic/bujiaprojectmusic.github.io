// La venta (/venta) sobre dist/ ya construido (npm run build). No depende de
// qué artículos haya hoy en BujíaOps: revisa lo que se compiló, sea lo que
// sea, y simula la respuesta de venta.json para probar el script que pone la
// página al día (src/components/taller/VentaAlDia.astro).
//  - /venta y cada /venta/<slug> traen su vista previa para compartir:
//    og:image absoluta, JPG de 1200×630 que existe en dist/;
//  - /venta/huella.txt es la huella que compara .github/workflows/venta.yml;
//  - lo vendido se quita y lo nuevo se agrega sin recompilar;
//  - si BujíaOps no contesta, la página queda como se compiló.
// Corre: npm run test:web  (Chromium de Playwright; PW_CHROMIUM=/ruta si hace falta).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { servirDist } from '../../scripts/qa/lib/servidor.mjs';
import { VENTA_URL } from '../../scripts/venta/venta.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.join(RAIZ, 'dist');
const SITIO = 'https://bujiaprojectmusic.com';

const slugs = () =>
  fs
    .readdirSync(path.join(DIST, 'venta'), { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(DIST, 'venta', e.name, 'index.html')))
    .map((e) => e.name);
const meta = (html, prop) => html.match(new RegExp(`<meta property="${prop}" content="([^"]*)"`))?.[1];

let servidor, base, browser;
before(async () => {
  assert.ok(fs.existsSync(path.join(DIST, 'venta', 'index.html')), 'falta dist/venta/index.html: corré npm run build');
  servidor = await servirDist(DIST);
  base = servidor.base;
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); servidor?.cerrar(); });

/** Abre una ruta del sitio con venta.json simulado (`respuesta`: objeto, o null = BujíaOps caído). Nada sale a la red. */
async function abrir(ruta, respuesta) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    if (url === VENTA_URL && respuesta) return route.fulfill({ json: respuesta, headers: { 'access-control-allow-origin': '*' } });
    return route.abort();
  });
  const page = await ctx.newPage();
  await page.goto(`${base}${ruta}`, { waitUntil: 'networkidle' });
  return { ctx, page };
}

async function revisarTarjeta(html, ruta) {
  const og = meta(html, 'og:image');
  assert.ok(og?.startsWith(`${SITIO}/venta/`) && og.endsWith('/og.jpg'), `${ruta}: og:image absoluta (${og})`);
  const { format, width, height } = await sharp(path.join(DIST, new URL(og).pathname)).metadata();
  assert.deepEqual({ format, width, height }, { format: 'jpeg', width: 1200, height: 630 }, `${ruta}: tarjeta JPG de 1200×630`);
  assert.equal(meta(html, 'og:image:width'), '1200');
  assert.equal(meta(html, 'og:url'), `${SITIO}${ruta}`);
  assert.ok(meta(html, 'og:title') && meta(html, 'og:description'), `${ruta}: og:title y og:description`);
}

test('/venta: vista previa para compartir y huella publicada', async () => {
  await revisarTarjeta(fs.readFileSync(path.join(DIST, 'venta', 'index.html'), 'utf8'), '/venta');
  assert.match(fs.readFileSync(path.join(DIST, 'venta', 'huella.txt'), 'utf8').trim(), /^[0-9a-f]{64}$/);
});

test('cada artículo: tarjeta propia, datos estructurados y WhatsApp con su liga', async () => {
  for (const slug of slugs()) {
    const ruta = `/venta/${slug}`;
    const html = fs.readFileSync(path.join(DIST, 'venta', slug, 'index.html'), 'utf8');
    await revisarTarjeta(html, ruta);
    assert.equal(meta(html, 'og:type'), 'product');
    const ld = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1])).find((d) => d['@type'] === 'Product');
    assert.equal(ld?.url, `${SITIO}${ruta}`, `${ruta}: JSON-LD Product`);
    const wa = html.match(/href="(https:\/\/wa\.me\/\d{12,15}\?text=[^"]+)"/)?.[1];
    if (wa) assert.ok(decodeURIComponent(wa).includes(`${SITIO}${ruta}`), `${ruta}: el mensaje de WhatsApp lleva la liga del artículo`);
  }
});

test('/venta: sin artículos vivos se quitan las tarjetas y sale el aviso', async () => {
  const { ctx, page } = await abrir('/venta', { version: 1, items: [] });
  assert.equal(await page.locator('[data-venta] [data-slug]').count(), 0);
  assert.ok(await page.locator('[data-venta-vacia]').isVisible());
  await ctx.close();
});

test('/venta: un artículo nuevo aparece con liga a su página en BujíaOps', async () => {
  const nuevo = { slug: 'nuevo-zzz999', name: 'Artículo <b>nuevo</b>', price: 1500, currency: 'MXN', url: 'https://bujiapm.bujiops.app/venta/nuevo-zzz999', owner: null, images: [] };
  const malo = { ...nuevo, slug: 'malo-yyy888', url: 'javascript:alert(1)' };
  const { ctx, page } = await abrir('/venta', { version: 1, items: [nuevo, malo] });
  const tarjetas = page.locator('[data-venta] > li');
  assert.equal(await tarjetas.count(), 1, 'sólo el nuevo: lo compilado que ya no está se quita, y una liga rara no se pinta');
  const liga = tarjetas.locator('a');
  assert.equal(await liga.getAttribute('href'), nuevo.url);
  assert.equal(await liga.getAttribute('target'), '_blank');
  assert.equal(await tarjetas.locator('[data-v="nombre"]').textContent(), nuevo.name, 'el nombre entra como texto, no como HTML');
  assert.equal(await tarjetas.locator('[data-v="precio"]').textContent(), '$1,500 MXN');
  assert.ok(await page.locator('[data-venta-vacia]').isHidden());
  await ctx.close();
});

test('/venta: si BujíaOps no contesta, queda lo que se compiló', async () => {
  const { ctx, page } = await abrir('/venta', null);
  assert.equal(await page.locator('[data-venta] [data-slug]').count(), slugs().length);
  await ctx.close();
});

test('/venta/<slug>: lo vendido se marca y pierde el botón; lo vigente no cambia', async (t) => {
  const [slug] = slugs();
  if (!slug) return t.skip('hoy no hay artículos compilados');
  const vendido = await abrir(`/venta/${slug}`, { version: 1, items: [] });
  assert.ok(await vendido.page.locator('.venta-detalle__vendido').isVisible());
  assert.equal(await vendido.page.locator('.venta-detalle__cta:visible').count(), 0);
  await vendido.ctx.close();

  const vigente = await abrir(`/venta/${slug}`, { version: 1, items: [{ slug }] });
  assert.ok(await vigente.page.locator('.venta-detalle__vendido').isHidden());
  await vigente.ctx.close();
});

test('home: la sección «En venta» va después de los servicios y se esconde entera al venderse lo último', async (t) => {
  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  if (!html.includes('data-venta-seccion')) return t.skip('hoy no hay artículos compilados');
  assert.ok(html.indexOf('catalog-section') < html.indexOf('data-venta-seccion'), 'debajo de «Nuestros servicios»');

  const vacia = await abrir('/', { version: 1, items: [] });
  assert.ok(await vacia.page.locator('[data-venta-seccion]').isHidden(), 'sin artículos: ni título ni botón');
  await vacia.ctx.close();

  const [slug] = slugs();
  const viva = await abrir('/', { version: 1, items: [{ slug }, { slug: 'otro-xxx777' }] });
  assert.ok(await viva.page.locator('[data-venta-seccion]').isVisible());
  assert.equal(await viva.page.locator('[data-venta-total]').textContent(), '2', 'el botón cuenta lo que hay ahora');
  await viva.ctx.close();
});
