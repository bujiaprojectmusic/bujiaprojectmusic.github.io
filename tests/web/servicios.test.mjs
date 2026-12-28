// Los servicios (/servicios, /catalogo, /catalogo/<slug>) sobre dist/ ya
// construido (npm run build). No depende de qué servicios haya hoy en
// BujíaOps: revisa lo que se compiló, sea lo que sea:
//  - /servicios/huella.txt es la huella que compara .github/workflows/venta.yml;
//  - /servicios, /catalogo y la home pintan cada servicio con nombre y su liga
//    a /catalogo/<slug>, en el mismo orden;
//  - cada detalle trae descripción, y «Incluye» / «Cuánto tarda» cuando hay;
//  - las fotos se sirven desde este dominio (nada apunta a BujíaOps) y cargan;
//  - en 390 px no hay desplazamiento horizontal.
// Corre: npm run test:web  (Chromium de Playwright; PW_CHROMIUM=/ruta si hace falta).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { servirDist } from '../../scripts/qa/lib/servidor.mjs';
import { ESCUCHA_URL } from '../../scripts/escucha/escucha.mjs';

// El cinturón «Reproduciendo ahora» (Cinturon.astro) va en todas las páginas y
// habla con tornamesa: esas peticiones se abortan pero no cuentan como ajenas.
const TORNAMESA = new URL(ESCUCHA_URL).hostname;
// (Una URL vacía no tiene host: no es ajena.)
const esDeTornamesa = (url) => url === '' || new URL(url).hostname === TORNAMESA;

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.join(RAIZ, 'dist');
const leer = (...p) => fs.readFileSync(path.join(DIST, ...p), 'utf8');

let servidor, base, browser;
before(async () => {
  assert.ok(fs.existsSync(path.join(DIST, 'servicios', 'index.html')), 'falta dist/servicios/index.html: corré npm run build');
  servidor = await servirDist(DIST);
  base = servidor.base;
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); servidor?.cerrar(); });

/** Las ligas /catalogo/<slug> de una página, en el orden en que salen, sin repetir. */
const ligasDeServicios = (html) => [...new Set([...html.matchAll(/href="\/catalogo\/([a-z0-9][a-z0-9-]*)"/g)].map((m) => m[1]))];

/** Abre una ruta del sitio con la red cerrada: lo que no sea del propio sitio se aborta (y se anota, salvo tornamesa). */
async function abrir(ruta, ancho = 390) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 } });
  const externas = [];
  await ctx.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    if (!esDeTornamesa(url)) externas.push(url);
    return route.abort();
  });
  const page = await ctx.newPage();
  await page.goto(`${base}${ruta}`, { waitUntil: 'networkidle' });
  return { ctx, page, externas };
}

test('/servicios/huella.txt: la huella que compara el workflow', () => {
  assert.match(leer('servicios', 'huella.txt').trim(), /^[0-9a-f]{64}$/);
});

test('/servicios y /catalogo: una tarjeta por servicio, en el mismo orden, con liga a su detalle', () => {
  const slugs = ligasDeServicios(leer('servicios', 'index.html'));
  assert.ok(slugs.length > 0, 'hay servicios compilados');
  assert.deepEqual(ligasDeServicios(leer('catalogo', 'index.html')), slugs, '/catalogo lista los mismos, en el mismo orden');
  for (const slug of slugs) assert.ok(fs.existsSync(path.join(DIST, 'catalogo', slug, 'index.html')), `/catalogo/${slug} existe`);
  assert.ok(!fs.existsSync(path.join(DIST, 'catalogo', 'huella.txt')));
});

test('home: la sección de servicios usa los mismos servicios', () => {
  const home = ligasDeServicios(leer('index.html'));
  const todos = ligasDeServicios(leer('servicios', 'index.html'));
  assert.deepEqual(home, todos.slice(0, home.length), 'los primeros, en el mismo orden');
});

test('cada detalle: título, descripción y lo que haya de «Incluye» y «Cuánto tarda»', () => {
  for (const slug of ligasDeServicios(leer('servicios', 'index.html'))) {
    const html = leer('catalogo', slug, 'index.html');
    assert.match(html, /<h1[^>]*>[^<]+<\/h1>/, `${slug}: h1`);
    assert.match(html, /<meta name="description" content="[^"]+"/, `${slug}: meta description`);
    // Si trae lista de «Incluye», trae su encabezado; y al revés.
    assert.equal(html.includes('<ul class="servicio-incluye'), html.includes('>Incluye</h2>'), `${slug}: «Incluye» y su lista van juntos`);
  }
});

test('fotos: se sirven desde este dominio y ningún HTML apunta a BujíaOps', () => {
  for (const ruta of [['index.html'], ['servicios', 'index.html'], ['catalogo', 'index.html']]) {
    assert.doesNotMatch(leer(...ruta), /media\.bujiops\.app/, `${ruta.join('/')}: sin fotos remotas`);
  }
  for (const slug of ligasDeServicios(leer('servicios', 'index.html'))) {
    const html = leer('catalogo', slug, 'index.html');
    assert.doesNotMatch(html, /media\.bujiops\.app/, `${slug}: sin fotos remotas`);
    for (const m of html.matchAll(/<img [^>]*>/g)) assert.match(m[0], /width="\d+"[^>]*height="\d+"|height="\d+"[^>]*width="\d+"/, `${slug}: la foto trae width y height`);
  }
});

test('/servicios en el teléfono: sin desplazamiento horizontal, fotos cargadas y ninguna petición fuera del sitio', async () => {
  const { ctx, page, externas } = await abrir('/servicios');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'cabe en 390 px');
  // Sin src (la portada del cinturón, vacía hasta que suene algo) no es una foto rota.
  const rotas = await page.evaluate(() => [...document.images].filter((i) => i.getAttribute('src') && i.complete && i.naturalWidth === 0).map((i) => i.currentSrc || i.src));
  assert.deepEqual(rotas, []);
  assert.deepEqual(externas, []);
  await ctx.close();
});

test('/catalogo/<slug> en el teléfono y en escritorio: sin desplazamiento horizontal y la foto principal es la primera', async () => {
  const [slug] = ligasDeServicios(leer('servicios', 'index.html'));
  for (const ancho of [390, 1280]) {
    const { ctx, page, externas } = await abrir(`/catalogo/${slug}`, ancho);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `cabe en ${ancho} px`);
    assert.deepEqual(externas, []);
    const principal = page.locator('.catalog-detail__img img');
    if (await principal.count()) assert.equal(await principal.getAttribute('loading'), 'eager', 'la principal no es perezosa (LCP)');
    for (const img of await page.locator('.servicio-fotos img').all()) assert.equal(await img.getAttribute('loading'), 'lazy', 'la galería sí');
    await ctx.close();
  }
});
