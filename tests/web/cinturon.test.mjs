// El cinturón «Reproduciendo ahora» (src/components/taller/Cinturon.astro)
// sobre dist/ ya construido: va en todas las páginas, oculto y sin datos;
// se enciende con lo que manda el canal en vivo de tornamesa (/eventos,
// Server-Sent Events) y se apaga en cuanto llega `ahora: null`; si el canal
// no se puede, relee ahora.json cada 15 s. Portada y álbum sin lados; todo
// entra como texto y la portada sólo si es del servidor de tornamesa.
// Corre: npm run test:web.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { servirDist } from '../../scripts/qa/lib/servidor.mjs';
import { AHORA_URL, ESCUCHA_URL, EVENTOS_URL } from '../../scripts/escucha/escucha.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.join(RAIZ, 'dist');
const HOST = new URL(ESCUCHA_URL).hostname;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#c00"/></svg>';
const PARANOID = {
  disco: { id: 2, artista: 'Black Sabbath', titulo: 'Paranoid', anio: 1970, caratula: `https://${HOST}/caratulas/black-sabbath-paranoid.svg`, discogs: null },
  lado: null, minutos: 41.9, aproximado: true, inicio: '16:00', fin: '16:42', inicioIso: '2027-01-19T22:00:00.000Z', finIso: '2027-01-19T22:42:00.000Z',
  nota: null, sesion: null, orden: null,
};
const evento = (ahora) => `id: 1\nevent: ahora\ndata: ${JSON.stringify({ ahora, generado: '2027-01-19T22:00:00.000Z' })}\n\n`;

let servidor, base, browser;
before(async () => {
  assert.ok(fs.existsSync(path.join(DIST, 'index.html')), 'falta dist/index.html: corré npm run build');
  servidor = await servirDist(DIST);
  base = servidor.base;
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); servidor?.cerrar(); });

/**
 * Abre `ruta` con tornamesa simulado. `canal`: función que recibe la ruta y
 * decide (null = el canal no se puede); `ahoraJson`: lo que contesta ahora.json.
 */
async function abrir(ruta, { canal = null, ahoraJson = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const llamadas = { eventos: 0, ahora: 0 };
  await ctx.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    if (url === EVENTOS_URL) {
      llamadas.eventos++;
      return canal ? canal(route) : route.abort();
    }
    if (url === AHORA_URL) {
      llamadas.ahora++;
      const r = typeof ahoraJson === 'function' ? ahoraJson() : ahoraJson;
      return r ? route.fulfill({ json: r, headers: { 'access-control-allow-origin': '*' } }) : route.abort();
    }
    if (url === ESCUCHA_URL) return route.abort();
    if (new URL(url).hostname === HOST && url.includes('/caratulas/')) return route.fulfill({ body: SVG, contentType: 'image/svg+xml' });
    return route.abort();
  });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date('2027-01-19T22:05:00Z') });
  await page.goto(`${base}${ruta}`, { waitUntil: 'networkidle' });
  return { ctx, page, llamadas, cinturon: page.locator('[data-cinturon]') };
}
const espera = async (page, fn, que = '') => {
  for (let i = 0; i < 60 && !(await page.evaluate(fn)); i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(await page.evaluate(fn), `no pasó: ${que || fn}`);
};
const sse = (cuerpo) => (route) => route.fulfill({ status: 200, body: cuerpo, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });

test('va en todas las páginas, oculto y sin datos; apunta al canal y a ahora.json', () => {
  for (const f of ['index.html', 'escucha/index.html', 'venta/index.html', 'nosotros/index.html']) {
    const html = fs.readFileSync(path.join(DIST, f), 'utf8');
    const m = html.match(/<div class="cinturon[^"]*"[^>]*>/);
    assert.ok(m, `${f}: falta el cinturón`);
    assert.ok(m[0].includes(` hidden`), `${f}: debe venir oculto`);
    assert.ok(m[0].includes(`data-cinturon="${EVENTOS_URL}"`) && m[0].includes(`data-ahora="${AHORA_URL}"`), `${f}: direcciones`);
    assert.ok(!html.includes('Paranoid'), `${f}: nada se compila`);
  }
  const home = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  assert.ok(home.indexOf('class="cinturon') > home.indexOf('</header>'), 'va debajo del header');
});

test('el canal en vivo lo enciende con portada, artista y álbum (sin lado) y lo apaga con null', async () => {
  const { ctx, page, cinturon, llamadas } = await abrir('/nosotros', { canal: sse(evento(PARANOID)) });
  await espera(page, () => !document.querySelector('[data-cinturon]').hidden, 'se enciende');
  assert.equal(await cinturon.locator('[data-c="artista"]').textContent(), 'Black Sabbath');
  assert.equal(await cinturon.locator('[data-c="album"]').textContent(), 'Paranoid');
  assert.match(await cinturon.textContent(), /en la consola del taller/);
  assert.equal(await cinturon.locator('a.cinturon__llegar').getAttribute('href'), '/nosotros#ubicacion-title');
  assert.equal(await cinturon.locator('svg.cinturon__consola').count(), 1, 'la consola');
  assert.equal(await cinturon.locator('img').getAttribute('src'), PARANOID.disco.caratula);
  assert.equal(await cinturon.locator('[data-c="inicial"]').isHidden(), true);
  assert.equal(await cinturon.textContent().then((t) => /lado/i.test(t)), false, 'sin lados');
  assert.equal(llamadas.eventos, 1);
  await ctx.close();
  // Un canal que ya trae null (lo quitaron o se cumplió la duración + margen): apagado.
  const b = await abrir('/', { canal: sse(evento(null)) });
  await b.page.waitForTimeout(300);
  assert.equal(await b.cinturon.isHidden(), true);
  await b.ctx.close();
});

test('con fuente spotify: «Sonando desde Spotify», la canción grande, el álbum chico y sin «Cáele al taller»', async () => {
  const SPOTIFY = {
    ...PARANOID,
    fuente: 'spotify',
    pista: 'Cumbia Is the New Punk',
    disco: { id: 0, artista: 'Son Rompe Pera', titulo: 'Chimborazo', anio: 2023, caratula: `https://${HOST}/caratulas/spotify-alb1.jpg`, discogs: null },
  };
  const { ctx, page, cinturon } = await abrir('/', { canal: sse(evento(SPOTIFY) + evento(PARANOID)) });
  await espera(page, () => !document.querySelector('[data-cinturon]').hidden, 'se enciende');
  // Llega Spotify y luego el vinilo: al final gana el vinilo (lo decide tornamesa), pero antes se pintó Spotify.
  await espera(page, () => document.querySelector('[data-c="album"]').textContent === 'Paranoid', 'el vinilo');
  assert.equal(await cinturon.locator('[data-c="pista"]').isHidden(), true, 'en vinilo no hay línea de álbum chico');
  assert.match(await cinturon.textContent(), /en la consola del taller/);
  await ctx.close();
  const s = await abrir('/', { canal: sse(evento(SPOTIFY)) });
  await espera(s.page, () => !document.querySelector('[data-cinturon]').hidden, 'se enciende');
  assert.equal(await s.cinturon.locator('[data-c="tag"]').textContent(), 'Sonando');
  assert.equal(await s.cinturon.locator('[data-c="tag-mas"]').textContent(), 'desde Spotify');
  assert.equal(await s.cinturon.locator('[data-c="artista"]').textContent(), 'Son Rompe Pera');
  assert.equal(await s.cinturon.locator('[data-c="album"]').textContent(), 'Cumbia Is the New Punk');
  assert.equal(await s.cinturon.locator('[data-c="pista"]').textContent(), 'Chimborazo · 2023');
  assert.equal(await s.cinturon.locator('img').getAttribute('src'), SPOTIFY.disco.caratula);
  assert.equal(await s.cinturon.locator('a.cinturon__llegar').isVisible(), false, 'sin «Cáele al taller»');
  assert.equal(await s.cinturon.textContent().then((t) => /Cáele al taller/.test(t)), true, 'el botón sigue en el DOM, sólo oculto');
  await s.ctx.close();
});

test('si el canal no se puede, relee ahora.json cada 15 s: enciende, y apaga cuando tornamesa lo quita', async () => {
  let respuesta = { version: 1, ahora: null, generado: '' };
  const { ctx, page, cinturon, llamadas } = await abrir('/', { canal: null, ahoraJson: () => respuesta });
  await espera(page, () => true);
  assert.ok(llamadas.ahora >= 1, 'al fallar el canal sondea de una vez');
  assert.equal(await cinturon.isHidden(), true);
  respuesta = { version: 1, ahora: PARANOID, generado: '' };
  await page.clock.runFor(15_500);
  await espera(page, () => !document.querySelector('[data-cinturon]').hidden, 'enciende al sondear');
  assert.equal(await cinturon.locator('[data-c="album"]').textContent(), 'Paranoid');
  respuesta = { version: 1, ahora: null, generado: '' };
  await page.clock.runFor(15_500);
  await espera(page, () => document.querySelector('[data-cinturon]').hidden, 'apaga al sondear');
  assert.ok(llamadas.ahora >= 3);
  await ctx.close();
});

test('lo ajeno no se pinta: portada de otro servidor fuera, texto como texto', async () => {
  const raro = { ...PARANOID, disco: { ...PARANOID.disco, artista: '<b>x</b>', titulo: '<img src=x onerror=alert(1)>', caratula: 'https://otro.example/x.svg' }, inicio: 'ya' };
  const { ctx, page, cinturon } = await abrir('/', { canal: sse(evento(raro)) });
  await espera(page, () => !document.querySelector('[data-cinturon]').hidden);
  assert.equal(await cinturon.locator('img[src]:not([src=""])').count(), 0);
  assert.equal(await cinturon.locator('[data-c="inicial"]').textContent(), '<');
  assert.equal(await cinturon.locator('[data-c="album"]').textContent(), '<img src=x onerror=alert(1)>');
  assert.equal(await cinturon.locator('[data-c="album"] img').count(), 0);
  assert.equal(await cinturon.locator('[data-c="hora"]').isHidden(), true);
  await ctx.close();
});
