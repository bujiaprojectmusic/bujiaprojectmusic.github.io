// Los datos del taller (horarios, ubicación, contacto) y la redirección
// /catalogo/servicio-express sobre dist/ ya construido (npm run build). Pensado
// para el build con fixtures (SERVICIOS_JSON=tests/fixtures/servicios.json
// TALLER_JSON=tests/fixtures/taller.json); con los datos reales de BujíaOps
// revisa lo mismo sin comparar contra el fixture:
//  - /taller/huella.txt es la huella que compara .github/workflows/venta.yml;
//  - el footer, «Dónde estamos» (/nosotros) y el JSON-LD traen dirección,
//    horario y contacto, y coinciden entre sí;
//  - con el fixture, esos datos son los de taller.json;
//  - /catalogo/servicio-express redirige a /catalogo/ajuste-express (meta
//    refresh + canonical) y no está en el sitemap;
//  - en 390 y 1280 px «Dónde estamos» no se desborda.
// Corre: npm run test:web  (Chromium de Playwright; PW_CHROMIUM=/ruta si hace falta).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { servirDist } from '../../scripts/qa/lib/servidor.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.join(RAIZ, 'dist');
const leer = (...p) => fs.readFileSync(path.join(DIST, ...p), 'utf8');
const conFixture = process.env.TALLER_JSON?.endsWith('fixtures/taller.json') ?? false;
const fixture = JSON.parse(fs.readFileSync(path.join(RAIZ, 'tests', 'fixtures', 'taller.json'), 'utf8'));

let servidor, base, browser;
before(async () => {
  assert.ok(fs.existsSync(path.join(DIST, 'nosotros', 'index.html')), 'falta dist/nosotros/index.html: corré npm run build');
  servidor = await servirDist(DIST);
  base = servidor.base;
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); servidor?.cerrar(); });

const jsonLd = (html) => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const texto = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ');

test('/taller/huella.txt: la huella que compara el workflow', () => {
  assert.match(leer('taller', 'huella.txt').trim(), /^[0-9a-f]{64}$/);
});

test('footer, /nosotros y JSON-LD: dirección, horario y WhatsApp salen completos y coinciden', () => {
  const nosotros = leer('nosotros', 'index.html');
  const ld = jsonLd(nosotros);
  assert.equal(ld['@type'], 'LocalBusiness');
  assert.ok(ld.address.streetAddress, 'dirección en el JSON-LD');
  assert.ok(ld.openingHoursSpecification.length > 0, 'horario en el JSON-LD');
  assert.match(ld.telephone, /^\+\d{10,15}$/);
  assert.match(ld.email, /@/);
  const plano = texto(nosotros);
  assert.match(plano, /Dónde estamos/);
  assert.match(plano, /Lunes a jueves/, 'horario en «Dónde estamos» y en el footer');
  assert.match(plano, /Domingo\s+CERRADO|Domingo\s+Cerrado/i);
  assert.ok((nosotros.match(/class="horario /g) ?? []).length >= 2, 'el horario sale en el footer y en «Dónde estamos»');
  // El WhatsApp del header, del footer y de «Dónde estamos» es el mismo.
  const was = new Set([...nosotros.matchAll(/href="(https:\/\/wa\.me\/[^"]+)"/g)].map((m) => m[1]));
  assert.equal(was.size, 1, `un solo WhatsApp en toda la página: ${[...was]}`);
});

test('con el fixture: lo que se ve es lo de taller.json', { skip: !conFixture && 'sólo con TALLER_JSON=tests/fixtures/taller.json' }, () => {
  const nosotros = leer('nosotros', 'index.html');
  const plano = texto(nosotros);
  assert.match(plano, /C\. Abasolo 105, El Carmen/);
  assert.match(plano, /56140 Texcoco de Mora, Méx\., México/);
  assert.match(plano, /Viernes\s+10:00 a\.m\. – 5:00 p\.m\./);
  assert.match(plano, /Sábado\s+10:00 a\.m\. – 3:30 p\.m\./);
  assert.match(plano, /55 5550 0142/);
  assert.match(nosotros, /href="mailto:taller@example\.com"/);
  assert.match(nosotros, /href="https:\/\/wa\.me\/525555500142"/);
  const ld = jsonLd(nosotros);
  assert.deepEqual(ld.geo, { '@type': 'GeoCoordinates', latitude: fixture.branches[0].location.latitude, longitude: fixture.branches[0].location.longitude });
  assert.equal(ld.telephone, '+525555500143');
  assert.deepEqual(ld.openingHoursSpecification.map((h) => [h.dayOfWeek.length, h.opens, h.closes]), [[4, '10:00', '18:00'], [1, '10:00', '17:00'], [1, '10:00', '15:30']]);
});

test('/catalogo/servicio-express redirige a /catalogo/ajuste-express (meta refresh + canonical) y no entra al sitemap', () => {
  const destino = path.join(DIST, 'catalogo', 'ajuste-express', 'index.html');
  const viejo = path.join(DIST, 'catalogo', 'servicio-express', 'index.html');
  if (!fs.existsSync(destino)) return assert.ok(!fs.existsSync(viejo), 'sin ajuste-express no hay redirección');
  const html = fs.readFileSync(viejo, 'utf8');
  assert.match(html, /<meta http-equiv="refresh" content="0;url=https:\/\/bujiaprojectmusic\.com\/catalogo\/ajuste-express"/);
  assert.match(html, /<link rel="canonical" href="https:\/\/bujiaprojectmusic\.com\/catalogo\/ajuste-express"/);
  assert.doesNotMatch(html, /<h1/, 'es sólo la redirección');
  for (const f of fs.readdirSync(DIST).filter((n) => /^sitemap-\d+\.xml$/.test(n))) assert.doesNotMatch(fs.readFileSync(path.join(DIST, f), 'utf8'), /catalogo\/servicio-express/);
  assert.ok(fs.readFileSync(destino, 'utf8').includes('<h1'), 'el destino sí es el servicio');
});

test('ningún enlace interno apunta a /catalogo/servicio-express', () => {
  const huerfanos = [];
  const recorrer = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (!p.includes(`${path.sep}catalogo${path.sep}servicio-express`)) recorrer(p); }
      else if (e.name.endsWith('.html') && /href="\/catalogo\/servicio-express/.test(fs.readFileSync(p, 'utf8'))) huerfanos.push(path.relative(DIST, p));
    }
  };
  recorrer(DIST);
  assert.deepEqual(huerfanos, []);
});

test('«Dónde estamos» en 390 y 1280 px: sin desplazamiento horizontal y ninguna petición fuera del sitio salvo el mapa', async () => {
  for (const ancho of [390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 } });
    const externas = [];
    await ctx.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith(base)) return route.continue();
      externas.push(url);
      return route.abort();
    });
    const page = await ctx.newPage();
    await page.goto(`${base}/nosotros`, { waitUntil: 'load' });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `cabe en ${ancho} px`);
    assert.equal(await page.locator('.ubicacion').count(), 1);
    assert.ok(externas.every((u) => /google\.com\/maps|fonts\./.test(u)), `sólo el mapa/tipografías: ${externas}`);
    await ctx.close();
  }
});
