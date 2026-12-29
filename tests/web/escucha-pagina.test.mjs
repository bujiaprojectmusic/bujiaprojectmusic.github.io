// La página /escucha sobre dist/ ya construido: arriba la misma sección que
// la home (con liga a «todas» escondida) y abajo todas las sesiones de
// tornamesa (sesiones.json) con su programa: hora en que empieza cada lado,
// carátula, artista y disco. Se simula sesiones.json con el fixture de la
// home (sus dos sesiones) más una cancelada. Corre: npm run test:web.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { servirDist } from '../../scripts/qa/lib/servidor.mjs';
import { ESCUCHA_URL, SESIONES_URL } from '../../scripts/escucha/escucha.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.join(RAIZ, 'dist');
const fixture = JSON.parse(fs.readFileSync(path.join(RAIZ, 'tests', 'fixtures', 'escucha.json'), 'utf8'));
const HOST = new URL(ESCUCHA_URL).hostname;
const HOY = new Date('2027-01-13T17:00:00Z');
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#c00"/></svg>';

const cancelada = { ...fixture.anterior, slug: '2026-12-19-cancelada', titulo: 'La que no fue', fecha: '2026-12-19', fechaTexto: 'sábado 19 de diciembre', estado: 'cancelada', reproduccion: null };
const sesiones = { version: 1, generado: fixture.generado, sesiones: [fixture.proxima, fixture.anterior, cancelada] };

let servidor, base, browser;
before(async () => {
  assert.ok(fs.existsSync(path.join(DIST, 'escucha', 'index.html')), 'falta dist/escucha/index.html: corré npm run build');
  servidor = await servirDist(DIST);
  base = servidor.base;
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); servidor?.cerrar(); });

async function abrir(lista = sesiones, escucha = fixture, ahora = HOY) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await ctx.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    if (url === SESIONES_URL) return lista ? route.fulfill({ json: lista, headers: { 'access-control-allow-origin': '*' } }) : route.abort();
    if (url === ESCUCHA_URL) return escucha ? route.fulfill({ json: escucha, headers: { 'access-control-allow-origin': '*' } }) : route.abort();
    if (new URL(url).hostname === HOST && url.includes('/caratulas/')) return route.fulfill({ body: SVG, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' } });
    return route.abort();
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(ahora);
  await page.goto(`${base}/escucha`, { waitUntil: 'networkidle' });
  return { ctx, page, lista: page.locator('[data-sesiones]') };
}

test('el HTML viene sin sesiones (nada se compila) y está en el menú', () => {
  const html = fs.readFileSync(path.join(DIST, 'escucha', 'index.html'), 'utf8');
  assert.ok(html.includes(`data-sesiones="${SESIONES_URL}"`));
  assert.ok(!html.includes('Dead Kennedys'));
  assert.match(html, /<title>[^<]*Sesión de escucha/);
  const home = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  assert.match(home, /href="\/escucha"[^>]*>Escucha</);
  assert.match(home, /href="\/escucha"[^>]*data-escucha-tira=/, 'la tira de la home liga a la página');
  assert.ok(!html.includes('Ver todas las sesiones'), 'en /escucha la liga a sí misma no va');
});

test('lista todas las sesiones con su programa: hora, carátula, artista, disco, lado', async () => {
  const { ctx, page, lista } = await abrir();
  const arts = lista.locator('.escucha-ses');
  assert.equal(await arts.count(), 3);
  // La próxima, primero: estado «Próxima», horario, título, 7 filas con hora de inicio.
  const prox = arts.nth(0);
  assert.equal(await prox.locator('[data-s="estado"]').textContent(), 'Próxima');
  assert.equal(await prox.locator('[data-s="fecha"]').textContent(), 'sábado 16 de enero');
  assert.equal(await prox.locator('[data-s="horario"]').textContent(), '5:00 – 8:00 p.m.');
  assert.equal(await prox.locator('[data-s="titulo"]').textContent(), fixture.proxima.titulo);
  assert.equal(await prox.locator('[data-s="dia"]').textContent(), '16');
  assert.equal(await prox.locator('[data-s="mes"]').textContent(), 'ene');
  assert.equal(await prox.locator('[data-s="semana"]').textContent(), 'sábado');
  assert.ok(await prox.evaluate((e) => e.classList.contains('escucha-ses--prox')));
  assert.ok(await prox.locator('[data-s="mas"]').evaluate((d) => d.open), 'la próxima nace con el programa abierto');
  assert.equal(await prox.locator('.escucha-ses__mosaico img').count(), 7, 'el mosaico de carátulas de fondo');
  assert.match(await prox.locator('.escucha-aviso').textContent(), /cambios o retrasos/);
  assert.equal(await prox.locator('[data-s="de"]').textContent(), 'Vinilos del taller y amigos', 'sin decir de quién es cada disco');
  const filas = prox.locator('.escucha-hito');
  assert.equal(await filas.count(), 7);
  assert.deepEqual(await filas.locator('[data-p="hora"]').allTextContents(), ['5:00', '5:17', '5:36', '6:00', '6:21', '6:39', '6:56']);
  assert.equal(await filas.nth(0).locator('[data-p="artista"]').textContent(), 'Ramones');
  assert.equal(await filas.nth(0).locator('[data-p="titulo"]').textContent(), 'Ramones');
  assert.equal(await filas.nth(0).locator('[data-p="lado"]').textContent(), 'A');
  assert.equal(await filas.nth(0).locator('[data-p="minutos"]').textContent(), '15 min');
  assert.equal(await filas.nth(1).locator('[data-p="minutos"]').textContent(), '≈ 17 min', 'aproximado lleva ≈');
  assert.equal(await filas.locator('img[src]').count(), 7, 'una carátula por lado');
  assert.equal(await prox.locator('.escucha-fin').textContent(), '7:12 p.m.termina (estimado)');
  assert.match(await prox.locator('[data-s="duracion"]').textContent(), /^≈ 1 h 59 min · 5 discos · 7 lados$/);
  assert.equal(await prox.locator('[data-s="ics"]').getAttribute('href'), fixture.proxima.ics);
  // «Descargar invitación»: baja el cartel con el QR al WhatsApp del taller.
  const inv = prox.locator('[data-s="invitacion"]');
  assert.ok(await inv.isVisible(), 'la próxima tiene invitación');
  const [descarga] = await Promise.all([page.waitForEvent('download'), inv.click()]);
  assert.equal(descarga.suggestedFilename(), `invitacion-${fixture.proxima.fecha}.png`);
  const { PNG } = await import('pngjs');
  const png = PNG.sync.read(fs.readFileSync(await descarga.path()));
  assert.equal(`${png.width}×${png.height}`, '1080×1350');
  const { default: jsQR } = await import('jsqr');
  const qr = jsQR(new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length), png.width, png.height);
  assert.ok(qr && /^https:\/\/wa\.me\//.test(qr.data), `el QR abre WhatsApp: ${qr?.data}`);
  // La anterior: «Ya sonó», sin liga al calendario ni invitación, y la cancelada marcada.
  assert.equal(await arts.nth(1).locator('[data-s="estado"]').textContent(), 'Ya sonó');
  assert.ok(!(await arts.nth(1).locator('[data-s="mas"]').evaluate((d) => d.open)), 'las pasadas nacen cerradas');
  assert.ok(await arts.nth(1).locator('.escucha-aviso').isHidden(), 'sin aviso de horarios en una que ya sonó');
  assert.equal(await arts.nth(1).locator('[data-s="ics"]').isHidden(), true);
  assert.equal(await arts.nth(1).locator('[data-s="invitacion"]').isHidden(), true);
  assert.equal(await arts.nth(2).locator('[data-s="estado"]').textContent(), 'Cancelada');
  assert.equal(await arts.nth(2).locator('[data-s="invitacion"]').isHidden(), true, 'una cancelada no se invita');
  assert.ok(await arts.nth(2).evaluate((e) => e.classList.contains('escucha-ses--pasada')));
  // Arriba, la sección de la home también se pintó.
  assert.equal(await page.locator('[data-escucha] [data-e-sesion="proxima"]').isVisible(), true);
  await ctx.close();
});

test('con reproducción en curso la fila que suena va marcada', async () => {
  const viva = JSON.parse(JSON.stringify(sesiones));
  viva.sesiones[0].reproduccion = { estado: 'en_curso', iniciadaEn: '2027-01-16T23:00:00.000Z', ladoOrden: 3, ladoDesde: '2027-01-16T23:36:00.000Z', terminadaEn: null, actualizadoEn: '2027-01-16T23:36:00.000Z' };
  const { ctx, lista } = await abrir(viva, fixture, new Date('2027-01-16T23:40:00Z'));
  const prox = lista.locator('.escucha-ses').nth(0);
  assert.equal(await prox.locator('[data-s="estado"]').textContent(), 'Reproducción en curso');
  assert.equal(await prox.locator('.escucha-hito--sonando [data-p="artista"]').textContent(), 'Black Sabbath');
  await ctx.close();
});

test('sin sesiones: aviso; tornamesa caído: aviso de error; lo ajeno no se pinta', async () => {
  const a = await abrir({ version: 1, generado: fixture.generado, sesiones: [] }, null);
  assert.equal(await a.lista.locator('[data-l="vacia"]').isVisible(), true);
  assert.equal(await a.lista.locator('.escucha-ses').count(), 0);
  await a.ctx.close();
  const b = await abrir(null, null);
  assert.equal(await b.lista.locator('[data-l="error"]').isVisible(), true);
  await b.ctx.close();
  const raro = JSON.parse(JSON.stringify(sesiones));
  raro.sesiones = [raro.sesiones[0]];
  raro.sesiones[0].titulo = '<img src=x onerror=alert(1)>';
  raro.sesiones[0].programa[0].disco.caratula = 'https://otro.example/x.jpg';
  raro.sesiones[0].ics = 'javascript:alert(1)';
  const c = await abrir(raro, null);
  const prox = c.lista.locator('.escucha-ses').nth(0);
  assert.equal(await prox.locator('[data-s="titulo"]').textContent(), '<img src=x onerror=alert(1)>');
  assert.equal(await prox.locator('[data-s="titulo"] img').count(), 0);
  assert.equal(await prox.locator('.escucha-hito').nth(0).locator('img[src]').count(), 0);
  assert.equal(await prox.locator('.escucha-hito').nth(0).locator('[data-p="inicial"]').textContent(), 'R');
  assert.equal(await prox.locator('[data-s="ics"]').isHidden(), true);
  await c.ctx.close();
});
