// La sección «Sesión de escucha» de la home sobre dist/ ya construido
// (npm run build). No depende de tornamesa: simula escucha.json con el
// fixture (tests/fixtures/escucha.json, copia de contrato/escucha.ejemplo.json
// del repo tornamesa) y prueba el script de src/components/taller/
// EscuchaSection.astro:
//  - el HTML trae la sección oculta y sin datos (nada se compila);
//  - con una sesión por venir: se enseña con fecha, horario, título,
//    carátulas por lado, duración, cupo, WhatsApp con el mensaje ya escrito
//    y liga al calendario; la anterior sale compacta;
//  - «Hoy» / «Mañana» / «En N días» según el reloj del navegador;
//  - en curso: la etiqueta «Está sonando ahora»;
//  - sin próxima (o sin nada, o tornamesa caído, u otra versión): oculta;
//  - una carátula o liga de otro servidor no se pinta; el texto entra como texto.
// Corre: npm run test:web  (Chromium de Playwright; PW_CHROMIUM=/ruta si hace falta).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { servirDist } from '../../scripts/qa/lib/servidor.mjs';
import { ESCUCHA_URL, ESCUCHA_VERSION } from '../../scripts/escucha/escucha.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.join(RAIZ, 'dist');
const fixture = JSON.parse(fs.readFileSync(path.join(RAIZ, 'tests', 'fixtures', 'escucha.json'), 'utf8'));
const HOST = new URL(ESCUCHA_URL).hostname;
// El fixture está generado con «hoy» = miércoles 13 de enero de 2027, 11:00 de México.
const HOY = new Date('2027-01-13T17:00:00Z');
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#c00"/></svg>';

let servidor, base, browser;
before(async () => {
  assert.ok(fs.existsSync(path.join(DIST, 'index.html')), 'falta dist/index.html: corré npm run build');
  servidor = await servirDist(DIST);
  base = servidor.base;
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); servidor?.cerrar(); });

/** Abre la home con escucha.json simulado (`respuesta`: objeto, o null = tornamesa caído) y el reloj en `ahora`. */
async function abrir(respuesta, ahora = HOY) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const caratulas = [];
  await ctx.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    if (url === ESCUCHA_URL) return respuesta ? route.fulfill({ json: respuesta, headers: { 'access-control-allow-origin': '*' } }) : route.abort();
    if (new URL(url).hostname === HOST && url.includes('/caratulas/')) {
      caratulas.push(url);
      return route.fulfill({ body: SVG, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' } });
    }
    return route.abort();
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(ahora);
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  return { ctx, page, caratulas, seccion: page.locator('[data-escucha]') };
}

test('el fixture es del contrato que el sitio entiende', () => {
  assert.equal(fixture.version, ESCUCHA_VERSION);
  assert.ok(fixture.proxima && fixture.anterior, 'el fixture trae próxima y anterior');
  assert.ok(fixture.proxima.programa.every((p) => new URL(p.disco.caratula).hostname === HOST), 'las carátulas del fixture son de tornamesa');
});

test('home: la sección viene oculta y sin datos; va debajo del hero', () => {
  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  const i = html.indexOf('data-escucha=');
  assert.ok(i > -1, 'la sección está en el HTML');
  assert.match(html.slice(i - 200, i + 400), /data-escucha="[^"]+"[^>]*\shidden/, 'nace con hidden');
  assert.ok(html.includes(`data-escucha="${ESCUCHA_URL}"`), 'lee la dirección de scripts/escucha/escucha.mjs');
  assert.ok(!html.includes('Ramones'), 'ningún dato de sesión se compila');
  assert.ok(html.indexOf('hero') < i, 'después del hero');
});

test('con una sesión por venir: se enseña completa', async () => {
  const { ctx, page, caratulas, seccion } = await abrir(fixture);
  await seccion.waitFor({ state: 'visible' });
  const prox = seccion.locator('[data-e-sesion="proxima"]');
  assert.equal(await prox.locator('[data-e="cuando"]').textContent(), 'En 3 días');
  assert.equal(await prox.locator('[data-e="fecha"]').textContent(), 'sábado 16 de enero');
  assert.equal(await prox.locator('[data-e="horario"]').textContent(), '5:00 p.m. – 8:00 p.m.');
  assert.equal(await prox.locator('[data-e="titulo"]').textContent(), fixture.proxima.titulo);
  assert.equal(await prox.locator('[data-e="nota"]').textContent(), fixture.proxima.nota);
  assert.equal(await prox.locator('[data-e="duracion"]').textContent(), '≈ 1 h 59 min · 5 discos · 7 lados');
  assert.equal(await prox.locator('[data-e="cupo"]').textContent(), 'Cupo para 8 personas');
  assert.ok(await prox.locator('[data-e="encurso"]').isHidden());

  const piezas = prox.locator('.escucha-pieza');
  assert.equal(await piezas.count(), 7);
  assert.equal(await piezas.nth(0).locator('[data-p="artista"]').textContent(), 'Ramones');
  assert.equal(await piezas.nth(0).locator('[data-p="lado"]').textContent(), 'A');
  assert.equal(await piezas.nth(0).locator('[data-p="minutos"]').textContent(), '15 min');
  assert.equal(await piezas.nth(4).locator('[data-p="minutos"]').textContent(), '≈ 16 min', 'duración estimada lleva ≈');
  assert.equal(await piezas.nth(0).locator('img').getAttribute('src'), fixture.proxima.programa[0].disco.caratula);
  assert.ok(caratulas.length >= 7, `se piden las carátulas a tornamesa (${caratulas.length})`);

  const wa = prox.locator('[data-e="whatsapp"]');
  assert.ok(await wa.isVisible());
  const href = await wa.getAttribute('href');
  assert.match(href, /^https:\/\/wa\.me\//);
  if (/wa\.me\/\d+\?text=/.test(href)) {
    const msj = decodeURIComponent(href.split('text=')[1]);
    assert.ok(msj.includes('sábado 16 de enero') && msj.includes(fixture.proxima.url), `el mensaje lleva fecha y liga: ${msj}`);
  }
  assert.equal(await prox.locator('[data-e="ics"]').getAttribute('href'), fixture.proxima.ics);

  const ant = seccion.locator('[data-e-sesion="anterior"]');
  assert.ok(await ant.isVisible());
  assert.equal(await ant.locator('[data-e="fecha"]').textContent(), 'sábado 2 de enero');
  assert.equal(await ant.locator('[data-e="titulo"]').textContent(), fixture.anterior.titulo);
  assert.equal(await ant.locator('.escucha-pieza').count(), 5);
  await ctx.close();
});

test('«Hoy», «Mañana» y «Está sonando ahora» según el reloj', async () => {
  const manana = await abrir(fixture, new Date('2027-01-15T17:00:00Z'));
  assert.equal(await manana.seccion.locator('[data-e-sesion="proxima"] [data-e="cuando"]').textContent(), 'Mañana');
  await manana.ctx.close();

  const hoy = await abrir(fixture, new Date('2027-01-16T17:00:00Z'));
  assert.equal(await hoy.seccion.locator('[data-e-sesion="proxima"] [data-e="cuando"]').textContent(), 'Hoy');
  await hoy.ctx.close();

  const sonando = await abrir({ ...fixture, proxima: { ...fixture.proxima, enCurso: true } }, new Date('2027-01-17T00:30:00Z'));
  const prox = sonando.seccion.locator('[data-e-sesion="proxima"]');
  assert.ok(await prox.locator('[data-e="encurso"]').isVisible());
  assert.equal(await prox.locator('[data-e="cuando"]').textContent(), '');
  await sonando.ctx.close();
});

test('sin próxima, sin nada, caído u otra versión: la sección no se enseña', async () => {
  for (const [caso, respuesta] of [
    ['sólo anterior', { ...fixture, proxima: null }],
    ['sin sesiones', { ...fixture, proxima: null, anterior: null }],
    ['tornamesa caído', null],
    ['otra versión', { ...fixture, version: 2 }],
  ]) {
    const { ctx, seccion } = await abrir(respuesta);
    assert.ok(await seccion.isHidden(), `${caso}: oculta`);
    await ctx.close();
  }
});

test('lo que no es de tornamesa no se pinta y el texto entra como texto', async () => {
  const rara = structuredClone(fixture);
  rara.proxima.titulo = 'Sesión <b>rara</b>';
  rara.proxima.programa = [
    { ...rara.proxima.programa[0], disco: { ...rara.proxima.programa[0].disco, caratula: 'https://otro.example.com/x.jpg' } },
    { ...rara.proxima.programa[1], disco: { ...rara.proxima.programa[1].disco, caratula: null }, minutos: null },
  ];
  rara.proxima.ics = 'javascript:alert(1)';
  rara.proxima.url = 'https://otro.example.com/';
  const { ctx, page, seccion } = await abrir(rara);
  const prox = seccion.locator('[data-e-sesion="proxima"]');
  await prox.waitFor({ state: 'visible' });
  assert.equal(await prox.locator('[data-e="titulo"]').textContent(), 'Sesión <b>rara</b>', 'el título es texto, no HTML');
  assert.equal(await prox.locator('.escucha-pieza img').count(), 0, 'ninguna carátula ajena ni nula se pinta');
  assert.equal(await prox.locator('.escucha-pieza [data-p="inicial"]').nth(0).textContent(), 'R', 'inicial en su lugar');
  assert.equal(await prox.locator('.escucha-pieza [data-p="minutos"]').nth(1).textContent(), '', 'sin duración, sin texto');
  assert.ok(await prox.locator('[data-e="ics"]').isHidden(), 'liga rara al calendario: no sale');
  const href = await prox.locator('[data-e="whatsapp"]').getAttribute('href');
  assert.ok(!href.includes('otro.example.com'), 'una liga ajena no entra al mensaje de WhatsApp');
  assert.equal(page.url(), `${base}/`);
  await ctx.close();
});
