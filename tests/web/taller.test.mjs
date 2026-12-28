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
//  - en 390 y 1280 px «Dónde estamos» no se desborda;
//  - con el fixture, los días especiales (spec 105): lista en /nosotros, banda
//    y renglones del pie según la fecha del navegador (reloj congelado).
// Corre: npm run test:web  (Chromium de Playwright; PW_CHROMIUM=/ruta si hace falta).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { servirDist } from '../../scripts/qa/lib/servidor.mjs';
import { ESCUCHA_URL } from '../../scripts/escucha/escucha.mjs';

// El cinturón «Reproduciendo ahora» (Cinturon.astro) va en todas las páginas y
// habla con tornamesa: esas peticiones se abortan pero no cuentan como ajenas.
const TORNAMESA = new URL(ESCUCHA_URL).hostname;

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
    assert.ok(externas.every((u) => /google\.com\/maps|fonts\./.test(u) || u === '' || new URL(u).hostname === TORNAMESA), `sólo el mapa/tipografías/tornamesa: ${externas}`);
    await ctx.close();
  }
});

// ── Días especiales (spec 105) ───────────────────────────────────────────
// Sólo con el fixture: 25 dic, 31 dic (10–14 h), 1 ene y 12 ene.
const soloFixture = { skip: !conFixture && 'sólo con TALLER_JSON=tests/fixtures/taller.json' };

/** Abre una página con el «hoy» del navegador en `dia` (mediodía en Texcoco) y sin salir del sitio. */
async function abrirEn(dia, ruta, { ancho = 390, js = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, javaScriptEnabled: js, timezoneId: 'America/Mexico_City' });
  await ctx.route('**/*', (route) => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date(`${dia}T17:00:00Z`) });
  await page.clock.pauseAt(new Date(`${dia}T18:00:00Z`));
  await page.goto(`${base}${ruta}`, { waitUntil: 'load' });
  return { ctx, page };
}
const visibles = (page, sel) => page.locator(sel).evaluateAll((els) => els.filter((e) => e.checkVisibility()).map((e) => e.innerText.replace(/\s+/g, ' ').trim()));

test('días especiales en el HTML: lista completa en /nosotros y banda escondida de origen', soloFixture, () => {
  const nosotros = leer('nosotros', 'index.html');
  const plano = texto(nosotros);
  assert.match(plano, /Días que no estaremos/);
  for (const [fecha, motivo] of [['viernes 25 de diciembre', 'Navidad'], ['jueves 31 de diciembre', 'Víspera de Año Nuevo'], ['viernes 1 de enero', 'Año Nuevo'], ['martes 12 de enero', 'Inventario anual']]) {
    assert.ok(plano.includes(fecha) && plano.includes(motivo), `${fecha} · ${motivo}`);
  }
  assert.equal((nosotros.match(/id="dias-especiales"/g) ?? []).length, 1);
  assert.match(leer('index.html'), /<aside class="aviso-festivo"[^>]*\shidden/);
});

test('sin JavaScript: la lista se ve completa; la banda y el pie no', soloFixture, async () => {
  const { ctx, page } = await abrirEn('2026-12-22', '/nosotros', { js: false });
  assert.equal((await visibles(page, '.dias-esp__row')).length, 4);
  assert.deepEqual(await visibles(page, '.aviso-festivo'), []);
  assert.deepEqual(await visibles(page, '.taller-footer__festivos a'), []);
  await ctx.close();
});

test('banda y pie según la fecha: 7 días o menos en la banda, 14 en el pie, HOY el día mismo', soloFixture, async () => {
  // [hoy, días en la banda, renglones en el pie, renglones en la lista]
  for (const [dia, banda, pie, lista] of [['2026-12-10', 0, 0, 4], ['2026-12-17', 0, 2, 4], ['2026-12-18', 1, 3, 4], ['2026-12-25', 3, 3, 4], ['2026-12-26', 2, 2, 3], ['2027-01-20', 0, 0, 0]]) {
    const { ctx, page } = await abrirEn(dia, '/nosotros');
    assert.equal((await visibles(page, '.aviso-festivo li')).length, banda, `banda el ${dia}`);
    assert.equal((await visibles(page, '.taller-footer__festivos a')).length, pie, `pie el ${dia}`);
    assert.equal((await visibles(page, '.dias-esp__row')).length, lista, `lista el ${dia}`);
    if (!lista) assert.deepEqual(await visibles(page, '.dias-esp'), []);
    await ctx.close();
  }
  const { ctx, page } = await abrirEn('2026-12-22', '/');
  const [antes] = await visibles(page, '.aviso-festivo li');
  assert.equal(antes, 'No abrimos el viernes 25 de diciembre · Navidad');
  assert.equal(await page.locator('.aviso-festivo__liga').getAttribute('href'), '/nosotros#dias-especiales');
  await ctx.close();
  const mismo = await abrirEn('2026-12-25', '/');
  assert.match((await visibles(mismo.page, '.aviso-festivo li'))[0], /^HOY No abrimos el viernes 25 de diciembre/);
  await mismo.ctx.close();
});

test('la X cierra la banda para esos días; un día que entra después la vuelve a mostrar', soloFixture, async () => {
  const { ctx, page } = await abrirEn('2026-12-22', '/');
  await page.locator('[data-festivos-cerrar]').click();
  assert.deepEqual(await visibles(page, '.aviso-festivo'), []);
  await page.reload({ waitUntil: 'load' });
  assert.deepEqual(await visibles(page, '.aviso-festivo'), []);
  // El 24 entra el 31 a la ventana: hay un día que no había cerrado.
  await page.clock.setSystemTime(new Date('2026-12-24T18:00:00Z'));
  await page.reload({ waitUntil: 'load' });
  assert.equal((await visibles(page, '.aviso-festivo')).length, 1);
  await ctx.close();
});

test('sin localStorage la banda se ve y la X la cierra', soloFixture, async () => {
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('bloqueado'); } }));
  const page = await ctx.newPage();
  await ctx.route('**/*', (route) => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
  await page.clock.install({ time: new Date('2026-12-22T18:00:00Z') });
  await page.goto(base, { waitUntil: 'load' });
  await page.locator('[data-festivos-cerrar]').click();
  assert.deepEqual(await visibles(page, '.aviso-festivo'), []);
  await ctx.close();
});

test('con la banda puesta: sin desplazamiento horizontal en 390 y 1280, y contraste AA (axe)', soloFixture, async () => {
  for (const ancho of [390, 1280]) {
    for (const ruta of ['/', '/nosotros']) {
      const { ctx, page } = await abrirEn('2026-12-25', ruta, { ancho });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${ruta} cabe en ${ancho} px`);
      await page.clock.resume();
      const sel = ['.aviso-festivo', ...(ruta === '/nosotros' ? ['.dias-esp', '.taller-footer__festivos'] : [])];
      const axe = new AxeBuilder({ page }).withRules(['color-contrast']);
      sel.forEach((s) => axe.include(s));
      assert.deepEqual((await axe.analyze()).violations.flatMap((v) => v.nodes.map((n) => n.target.join(' '))), [], `${ruta} a ${ancho} px`);
      await ctx.close();
    }
  }
});
