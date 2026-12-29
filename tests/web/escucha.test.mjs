// «Sesión de escucha» sobre dist/ ya construido (npm run build). No depende
// de tornamesa: simula escucha.json con el fixture (tests/fixtures/
// escucha.json, copia de contrato/escucha.ejemplo.json del repo tornamesa).
// En la home va la tira (src/components/taller/EscuchaTira.astro): la banda
// corrida que avisa de la próxima sesión y lleva a /escucha; en /escucha, la
// sección completa (EscuchaSection.astro), que es lo que prueba casi todo:
//  - el HTML trae la tira y la sección ocultas y sin datos (nada se compila);
//  - la tira: cuándo, fecha, hora, título, cuántos vinilos y «Ver el
//    programa»; «En curso» mientras se reproduce; sin próxima no se enseña;
//  - con una sesión por venir: se enseña con fecha, horario, título,
//    carátulas por lado con la hora en que empieza y termina cada uno,
//    duración, cupo, WhatsApp con el mensaje ya escrito y liga al calendario;
//    la anterior sale compacta;
//  - «Hoy» / «Mañana» / «En N días» según el reloj del navegador;
//  - en curso: «Sonando ahora» con el disco que toca por el reloj, lo que
//    sigue, el cambio de disco entre lados, y se pone al día solo;
//  - con `reproduccion` (apretaron Reproducir en tornamesa): manda ella sobre
//    el reloj: «Reproducción en curso», el lado que dice, «En pausa», y el día
//    de la sesión vuelve a leer el JSON cada medio minuto;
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

/**
 * Abre /escucha (o la home, con `ruta`) con escucha.json simulado (`respuesta`:
 * objeto, o null = tornamesa caído) y el reloj en `ahora`. La lista de
 * /escucha (sesiones.json) no se simula aquí: la prueba escucha-pagina.
 */
async function abrir(respuesta, ahora = HOY, ruta = '/escucha/') {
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
  await page.goto(`${base}${ruta}`, { waitUntil: 'networkidle' });
  return { ctx, page, caratulas, seccion: page.locator('[data-escucha]'), tira: page.locator('[data-escucha-tira]') };
}

test('el fixture es del contrato que el sitio entiende', () => {
  assert.equal(fixture.version, ESCUCHA_VERSION);
  assert.ok(fixture.proxima && fixture.anterior, 'el fixture trae próxima y anterior');
  assert.ok(fixture.proxima.programa.every((p) => new URL(p.disco.caratula).hostname === HOST), 'las carátulas del fixture son de tornamesa');
});

test('home: la tira viene oculta y sin datos, debajo del hero, y lleva a /escucha; la sección va en /escucha', () => {
  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  const i = html.indexOf('data-escucha-tira=');
  assert.ok(i > -1, 'la tira está en el HTML de la home');
  assert.match(html.slice(i - 300, i + 400), /href="\/escucha"[^>]*data-escucha-tira="[^"]+"[^>]*\shidden/, 'es una liga a /escucha y nace con hidden');
  assert.ok(html.includes(`data-escucha-tira="${ESCUCHA_URL}"`), 'lee la dirección de scripts/escucha/escucha.mjs');
  assert.ok(!html.includes('data-escucha="'), 'la sección completa ya no va en la home');
  assert.ok(!html.includes('Ramones'), 'ningún dato de sesión se compila');
  assert.ok(html.indexOf('hero') < i, 'después del hero');
  const pagina = fs.readFileSync(path.join(DIST, 'escucha', 'index.html'), 'utf8');
  const j = pagina.indexOf('data-escucha=');
  assert.ok(j > -1, 'la sección está en /escucha');
  assert.match(pagina.slice(j - 200, j + 400), /data-escucha="[^"]+"[^>]*\shidden/, 'nace con hidden');
  assert.ok(!pagina.includes('data-escucha-tira='), 'en /escucha no va la tira');
});

test('la tira de la home: cuándo, fecha, hora, título, vinilos y la liga; corre y se detiene al pasar el cursor', async () => {
  const { ctx, page, tira } = await abrir(fixture, HOY, '/');
  await tira.waitFor({ state: 'visible' });
  assert.equal(await tira.getAttribute('href'), '/escucha');
  const g = tira.locator('[data-t="g"]');
  assert.equal(await g.locator('[data-t="cuando"]').textContent(), 'En 3 días · sáb 16 ene · 5:00 p.m.');
  assert.equal(await g.locator('[data-t="titulo"]').textContent(), fixture.proxima.titulo);
  assert.equal(await g.locator('[data-t="vinilos"]').textContent(), '5 vinilos del taller y amigos');
  assert.equal(await g.locator('[data-t="ver"]').textContent(), 'Ver el programa →');
  assert.ok(!(await g.textContent()).includes('Ramones'), 'la tira no lista los discos: para eso está /escucha');
  assert.equal(await tira.locator('[data-t="copia"]').count(), 2, 'el texto se repite para correr sin cortes');
  assert.equal(await tira.locator('[data-t="copia"]').first().getAttribute('aria-hidden'), 'true');
  const m = tira.locator('[data-t="m"]');
  assert.equal(await m.evaluate((e) => getComputedStyle(e).animationName), 'escucha-tira-corre');
  await tira.hover();
  assert.equal(await m.evaluate((e) => getComputedStyle(e).animationPlayState), 'paused');
  await tira.click();
  await page.waitForURL(/\/escucha\/?$/);
  await ctx.close();
});

test('la tira: «Hoy», «Mañana», «En curso» con reproducción, y sin próxima no se enseña', async () => {
  let r = await abrir(fixture, new Date('2027-01-15T17:00:00Z'), '/');
  await r.tira.waitFor({ state: 'visible' });
  assert.match(await r.tira.locator('[data-t="cuando"]').first().textContent(), /^Mañana · /);
  await r.ctx.close();
  const viva = structuredClone(fixture);
  viva.proxima.reproduccion = { estado: 'en_curso', ladoOrden: 2 };
  r = await abrir(viva, new Date('2027-01-16T23:30:00Z'), '/');
  await r.tira.waitFor({ state: 'visible' });
  assert.equal(await r.tira.locator('[data-t="cuando"]').first().textContent(), 'En curso · sonando ahora');
  assert.equal(await r.tira.locator('[data-t="ver"]').first().textContent(), 'Ver qué suena →');
  assert.ok(await r.tira.evaluate((e) => e.classList.contains('escucha-tira--encurso')));
  await r.ctx.close();
  for (const [caso, respuesta] of [['sólo anterior', { ...fixture, proxima: null }], ['caído', null], ['otra versión', { ...fixture, version: 2 }]]) {
    r = await abrir(respuesta, HOY, '/');
    assert.ok(await r.tira.isHidden(), `${caso}: la tira no se enseña`);
    await r.ctx.close();
  }
});

test('con una sesión por venir: se enseña completa', async () => {
  const { ctx, page, caratulas, seccion } = await abrir(fixture);
  await seccion.waitFor({ state: 'visible' });
  const prox = seccion.locator('[data-e-sesion="proxima"]');
  assert.equal(await prox.locator('[data-e="cuando"]').textContent(), 'En 3 días');
  assert.equal(await prox.locator('[data-e="fecha"]').textContent(), 'sábado 16 de enero');
  assert.equal(await prox.locator('[data-e="horario"]').textContent(), '5:00 – 8:00 p.m.');
  assert.equal(await prox.locator('[data-e="titulo"]').textContent(), fixture.proxima.titulo);
  assert.equal(await prox.locator('[data-e="nota"]').textContent(), fixture.proxima.nota);
  assert.equal(await prox.locator('[data-e="duracion"]').textContent(), '≈ 1 h 59 min · 5 discos · 7 lados');
  assert.equal(await prox.locator('[data-e="cupo"]').textContent(), 'Cupo para 8 personas');
  assert.ok(await prox.locator('[data-e="encurso"]').isHidden());

  const piezas = prox.locator('.escucha-hito');
  assert.equal(await piezas.count(), 7);
  assert.equal(await piezas.nth(0).locator('[data-p="artista"]').textContent(), 'Ramones');
  assert.equal(await piezas.nth(0).locator('[data-p="lado"]').textContent(), 'A');
  assert.equal(await piezas.nth(0).locator('[data-p="hora"]').textContent(), '5:00', 'la hora en que empieza, en la calcomanía');
  assert.equal(await piezas.nth(0).locator('[data-p="ampm"]').textContent(), 'p.m.');
  assert.equal(await piezas.nth(0).locator('[data-p="horas"]').textContent(), '5:00 – 5:15 p.m.', 'hora en que empieza y termina el lado');
  assert.equal(await piezas.nth(6).locator('[data-p="horas"]').textContent(), '6:56 – 7:12 p.m.');
  assert.equal(await prox.locator('.escucha-fin').textContent(), '7:12 p.m.termina (estimado)');
  assert.match(await prox.locator('.escucha-aviso').textContent(), /cambios o retrasos/, 'el aviso de que los horarios son calculados');
  assert.equal(await prox.locator('[data-e="de"]').textContent(), 'Vinilos del taller y amigos', 'hay discos prestados, pero no se dice de quién');
  assert.equal(await prox.locator('.escucha-hito__presta').count(), 0);
  assert.ok(await prox.locator('[data-e="ahora"]').isHidden(), 'todavía no suena nada');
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

test('«Hoy» y «Mañana» según el reloj', async () => {
  const manana = await abrir(fixture, new Date('2027-01-15T17:00:00Z'));
  assert.equal(await manana.seccion.locator('[data-e-sesion="proxima"] [data-e="cuando"]').textContent(), 'Mañana');
  await manana.ctx.close();

  const hoy = await abrir(fixture, new Date('2027-01-16T17:00:00Z'));
  assert.equal(await hoy.seccion.locator('[data-e-sesion="proxima"] [data-e="cuando"]').textContent(), 'Hoy');
  assert.ok(await hoy.seccion.locator('[data-e="ahora"]').isHidden(), 'a las 11 de la mañana todavía no suena nada');
  await hoy.ctx.close();
});

test('en curso: «Sonando ahora» con el disco que toca por el reloj, y lo que sigue', async () => {
  // 17:20 de México: Dead Kennedys lado A (17:17–17:34); sigue Black Sabbath a las 17:36.
  const { ctx, page, seccion } = await abrir(fixture, new Date('2027-01-16T23:20:00Z'));
  const prox = seccion.locator('[data-e-sesion="proxima"]');
  await prox.locator('[data-e="ahora"]').waitFor({ state: 'visible' });
  assert.ok(await prox.locator('[data-e="encurso"]').isVisible());
  assert.equal(await prox.locator('[data-e="cuando"]').textContent(), '');
  const ahora = prox.locator('[data-e="ahora"]');
  assert.equal(await ahora.locator('[data-a="label"]').textContent(), 'Sonando ahora');
  assert.equal(await ahora.locator('[data-a="artista"]').textContent(), 'Dead Kennedys');
  assert.equal(await ahora.locator('[data-a="titulo"]').textContent(), 'Fresh Fruit For Rotting Vegetables');
  assert.equal(await ahora.locator('[data-a="lado"]').textContent(), 'Lado A');
  assert.equal(await ahora.locator('[data-a="horas"]').textContent(), '5:17 – 5:34 p.m.');
  assert.equal(await ahora.locator('[data-a="caratula"]').getAttribute('src'), fixture.proxima.programa[1].disco.caratula);
  assert.equal(await ahora.locator('[data-a="sigue"]').textContent(), 'Sigue: Black Sabbath – Paranoid, lado A, a las 5:36 p.m.');
  const piezas = prox.locator('.escucha-hito');
  assert.ok(await piezas.nth(1).evaluate((li) => li.classList.contains('escucha-hito--sonando')), 'el lado que suena va marcado');
  assert.ok(await piezas.nth(0).evaluate((li) => li.classList.contains('escucha-hito--sono')), 'el que ya sonó, apagado');
  assert.ok(!(await piezas.nth(2).evaluate((li) => li.classList.contains('escucha-hito--sono'))));

  // Pasan 15 minutos en el reloj del navegador (17:35): cambio de disco, sigue Black Sabbath.
  await page.clock.setFixedTime(new Date('2027-01-16T23:35:00Z'));
  await page.clock.runFor(31_000);
  assert.equal(await ahora.locator('[data-a="label"]').textContent(), 'Cambio de disco · sigue');
  assert.equal(await ahora.locator('[data-a="artista"]').textContent(), 'Black Sabbath');
  assert.ok(await ahora.locator('[data-a="sigue"]').isHidden());

  // Y a las 19:20, terminado el programa pero dentro del horario: ya no hay «ahora»; sigue en curso.
  await page.clock.setFixedTime(new Date('2027-01-17T01:20:00Z'));
  await page.clock.runFor(31_000);
  assert.ok(await ahora.isHidden());
  assert.ok(await prox.locator('[data-e="encurso"]').isVisible());
  await ctx.close();
});

test('con reproducción real manda el botón, no el reloj; y se pone al día cada medio minuto', async () => {
  // Sábado 16 de enero, 17:40 de México: por reloj tocaría el lado 3 (Black Sabbath, 17:36–17:58),
  // pero en el taller empezaron 12 minutos tarde y van en el lado 2.
  const conRep = JSON.parse(JSON.stringify(fixture));
  const prox = conRep.proxima;
  prox.reproduccion = { estado: 'en_curso', iniciadaEn: '2027-01-16T23:12:00.000Z', ladoOrden: 2, ladoDesde: '2027-01-16T23:30:00.000Z', terminadaEn: null, actualizadoEn: '2027-01-16T23:30:00.000Z' };
  // Horario ya recalculado por tornamesa desde las horas reales (como lo hace programaDe).
  prox.programa[0].inicio = '17:12'; prox.programa[0].fin = '17:27';
  prox.programa[1].inicio = '17:30'; prox.programa[1].fin = '17:47';
  prox.programa[2].inicio = '17:49'; prox.programa[2].fin = '18:11';
  const { ctx, page, seccion } = await abrir(conRep, new Date('2027-01-16T23:40:00Z'));
  const ahora = seccion.locator('[data-e="ahora"]');
  assert.equal(await seccion.locator('[data-e="encurso"]').textContent(), 'Reproducción en curso');
  assert.equal(await ahora.locator('[data-a="label"]').textContent(), 'Sonando ahora');
  assert.equal(await ahora.locator('[data-a="artista"]').textContent(), 'Dead Kennedys', 'el lado 2 que dice tornamesa, no el 3 del reloj');
  assert.equal(await ahora.locator('[data-a="horas"]').textContent(), '5:30 – 5:47 p.m.');
  assert.equal(await seccion.locator('.escucha-hito--sonando [data-p="artista"]').textContent(), 'Dead Kennedys');
  assert.equal(await seccion.locator('.escucha-hito--sono').count(), 1);

  // En el taller aprietan «Pausa» y luego «Siguiente lado»: la página lo lee sola a los 30 s.
  let respuesta = conRep;
  await ctx.unroute('**/*');
  await ctx.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    if (url === ESCUCHA_URL) return route.fulfill({ json: respuesta, headers: { 'access-control-allow-origin': '*' } });
    return route.fulfill({ body: SVG, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' } });
  });
  respuesta = JSON.parse(JSON.stringify(conRep));
  respuesta.proxima.reproduccion.estado = 'pausada';
  // El reloj de la página está congelado (los timers de waitForFunction también lo
  // estarían): se espera la respuesta y luego se pregunta al DOM con tiempo real.
  const espera = async (fn) => {
    for (let i = 0; i < 50 && !(await page.evaluate(fn)); i++) await new Promise((r) => setTimeout(r, 100));
    assert.ok(await page.evaluate(fn), `no se puso al día: ${fn}`);
  };
  await page.clock.runFor(31_000);
  await espera(() => document.querySelector('[data-escucha] [data-e="encurso"]')?.textContent === 'En pausa');
  assert.equal(await ahora.locator('[data-a="label"]').textContent(), 'En pausa');
  respuesta = JSON.parse(JSON.stringify(conRep));
  respuesta.proxima.reproduccion.ladoOrden = 3;
  await page.clock.runFor(31_000);
  await espera(() => document.querySelector('[data-escucha] [data-e="ahora"] [data-a="artista"]')?.textContent === 'Black Sabbath');
  assert.equal(await seccion.locator('.escucha-hito--sono').count(), 2);
  // Terminada: deja de estar en curso.
  respuesta = JSON.parse(JSON.stringify(conRep));
  respuesta.proxima.reproduccion.estado = 'terminada';
  await page.clock.runFor(31_000);
  await espera(() => document.querySelector('[data-escucha] [data-e="encurso"]')?.hidden === true);
  assert.equal(await ahora.isHidden(), true);
  await ctx.close();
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
  assert.equal(await prox.locator('.escucha-hito img[src]').count(), 0, 'ninguna carátula ajena ni nula se pinta');
  assert.equal(await prox.locator('.escucha-hito [data-p="inicial"]').nth(0).textContent(), 'R', 'inicial en su lugar');
  assert.equal(await prox.locator('.escucha-hito [data-p="horas"]').nth(1).textContent(), '5:17 – 5:34 p.m.', 'las horas vienen del JSON aunque no haya duración');
  assert.ok(await prox.locator('[data-e="ics"]').isHidden(), 'liga rara al calendario: no sale');
  const href = await prox.locator('[data-e="whatsapp"]').getAttribute('href');
  assert.ok(!href.includes('otro.example.com'), 'una liga ajena no entra al mensaje de WhatsApp');
  assert.equal(page.url(), `${base}/escucha/`);
  await ctx.close();
});

test('«Descargar invitación»: baja un PNG de 1080 × 1350 cuyo QR lleva al «Aviso que voy»', async () => {
  const { ctx, page, seccion } = await abrir(fixture);
  await seccion.waitFor({ state: 'visible' });
  const prox = seccion.locator('[data-e-sesion="proxima"]');
  const inv = prox.locator('[data-e="invitacion"]');
  assert.ok(await inv.isVisible(), 'la liga se enseña con la próxima');
  assert.equal(await inv.textContent(), 'Descargar invitación');
  const waHref = await prox.locator('[data-e="whatsapp"]').getAttribute('href');

  const [descarga] = await Promise.all([page.waitForEvent('download'), inv.click()]);
  assert.equal(descarga.suggestedFilename(), `invitacion-${fixture.proxima.fecha}.png`);
  const ruta = await descarga.path();
  const { PNG } = await import('pngjs');
  const png = PNG.sync.read(fs.readFileSync(ruta));
  assert.equal(png.width, 1080);
  assert.equal(png.height, 1350);
  const { default: jsQR } = await import('jsqr');
  const qr = jsQR(new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length), png.width, png.height);
  assert.ok(qr, 'la imagen trae un QR legible');
  assert.match(qr.data, /^https:\/\/wa\.me\//, 'el QR abre el WhatsApp del taller');
  if (/wa\.me\/\d+\?text=/.test(waHref)) {
    const msj = decodeURIComponent(qr.data.split('text=')[1]);
    assert.ok(msj.includes('sábado 16 de enero') && msj.includes(fixture.proxima.titulo), `el «voy» con fecha y título: ${msj}`);
    assert.ok(!msj.includes('https://'), 'sin la liga de la sesión, para que el QR sea menos denso');
  }
  assert.equal(await inv.textContent(), 'Descargar invitación', 'la liga vuelve a su texto después de armar');
  assert.ok(!(await prox.locator('[data-e-sesion="anterior"] [data-e="invitacion"]').count()) || await seccion.locator('[data-e-sesion="anterior"] [data-e="invitacion"]').isHidden(), 'la anterior no tiene invitación');
  await ctx.close();
});
