// Los servicios que vienen de BujíaOps (src/lib/servicios.ts,
// scripts/servicios/servicios.mjs): normalización del contrato
// servicios.json v1, texto del precio, avisos de slugs históricos y la
// huella que decide si hay que republicar. Sin red: lee
// tests/fixtures/servicios.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const FIXTURE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'servicios.json');
process.env.SERVICIOS_JSON = FIXTURE;
const { cargarServicios, precioDe, parrafosDe, normalizar, slugsHistoricosFaltantes, SLUGS_HISTORICOS } = await import('../../src/lib/servicios.ts');
const { redireccionesActivas, REDIRECCIONES_DE_SLUG } = await import('../../src/lib/redirecciones.ts');
const { huellaDeServicios, SERVICIOS_URL, leerServicios } = await import('../../scripts/servicios/servicios.mjs');
const { VENTA_URL } = await import('../../scripts/venta/venta.mjs');

const { servicios, huella } = await cargarServicios();
const [express, basico, completo, premium] = servicios;

test('la dirección es /servicios.json en el mismo origen que venta.json', () => {
  assert.equal(new URL(SERVICIOS_URL).origin, new URL(VENTA_URL).origin);
  assert.equal(new URL(SERVICIOS_URL).pathname, '/servicios.json');
});

test('normaliza: descarta slugs que no son de BujíaOps y servicios sin nombre; conserva el orden del JSON', () => {
  assert.deepEqual(servicios.map((s) => s.slug), ['ajuste-express', 'ajuste-basico', 'ajuste-completo', 'ajuste-premium']);
});

test('fotos: sólo las del servicio de medios de BujíaOps, https', () => {
  assert.equal(premium.images.length, 3, 'la de otro servidor se descarta');
  for (const f of premium.images) assert.match(f.web, /^https:\/\/media\.bujiops\.app\//);
  assert.equal(completo.images.length, 0);
  assert.equal(normalizar({ slug: 'x-1', name: 'X', images: [{ thumbnail: 'http://media.bujiops.app/a', web: 'http://media.bujiops.app/a' }] }).images.length, 0, 'http no pasa');
  assert.equal(normalizar({ slug: 'x-1', name: 'X', images: [{ thumbnail: 'https://media.bujiops.app/a' }] }).images.length, 0, 'sin versión web no pasa');
});

test('«Incluye» y «Cuánto tarda»: vienen del JSON; vacíos o ausentes no rompen', () => {
  assert.equal(express.includes.length, 7);
  assert.equal(express.duration, '20 a 30 minutos');
  const pelon = normalizar({ slug: 'solo-nombre', name: 'Solo nombre' });
  assert.deepEqual({ d: pelon.description, i: pelon.includes, t: pelon.duration, p: pelon.price, f: pelon.images }, { d: null, i: [], t: null, p: null, f: [] });
});

test('precio: «Desde $min»; «$X MXN» si min = max; nada si no hay precio', () => {
  assert.equal(precioDe(express), '$200 MXN');
  assert.equal(precioDe(premium), 'Desde $800');
  assert.equal(precioDe({ price: null }), null);
  assert.equal(precioDe(normalizar({ slug: 'a-1', name: 'A', price: { min: 1500, max: 1500, currency: 'MXN' } })), '$1,500 MXN');
  assert.equal(normalizar({ slug: 'a-1', name: 'A', price: { min: 500 } }).price.max, 500, 'sin max: es min');
  assert.equal(normalizar({ slug: 'a-1', name: 'A', price: { min: 500, max: 100 } }).price.max, 500, 'max menor que min: es min');
  assert.equal(normalizar({ slug: 'a-1', name: 'A', price: { min: 'x' } }).price, null, 'sin min válido: sin precio');
  // BujíaOps spec 098: «Desde» con precio variable (`from`) y «Se cotiza» (`quoted`).
  assert.equal(precioDe(normalizar({ slug: 'a-1', name: 'A', price: { min: 500, max: 500, currency: 'MXN', from: true } })), 'Desde $500');
  assert.equal(precioDe(normalizar({ slug: 'a-1', name: 'A', price: { min: 500, max: 500, currency: 'MXN', from: false } })), '$500 MXN');
  assert.equal(precioDe(normalizar({ slug: 'a-1', name: 'A', price: null, quoted: true })), 'Se cotiza al revisarlo');
  assert.equal(precioDe(normalizar({ slug: 'a-1', name: 'A', price: null, quoted: false })), null);
  assert.equal(normalizar({ slug: 'a-1', name: 'A', price: { min: 500, max: 500 }, quoted: true }).quoted, false, 'con precio no se cotiza');
});

test('descripción: párrafos sin líneas vacías', () => {
  assert.equal(parrafosDe(express.description).length, 2);
  assert.deepEqual(parrafosDe(null), []);
});

test('slugs históricos: avisa de los que falten (no falla); uno redirigido no cuenta como faltante', () => {
  assert.deepEqual(slugsHistoricosFaltantes(servicios), [], '/catalogo/servicio-express redirige a ajuste-express');
  assert.deepEqual(slugsHistoricosFaltantes(servicios.filter((s) => s.slug !== 'ajuste-premium')), ['ajuste-premium']);
  assert.deepEqual(slugsHistoricosFaltantes(servicios.filter((s) => s.slug !== 'ajuste-express')), ['servicio-express'], 'sin destino no hay redirección');
  assert.equal(SLUGS_HISTORICOS.length, 4);
});

test('redirecciones de slug: servicio-express → ajuste-express, sólo si el destino existe y la anterior no', () => {
  assert.deepEqual(REDIRECCIONES_DE_SLUG, { 'servicio-express': 'ajuste-express' });
  const slugs = servicios.map((s) => s.slug);
  assert.deepEqual(redireccionesActivas(slugs), [{ desde: 'servicio-express', hacia: 'ajuste-express' }]);
  assert.deepEqual(redireccionesActivas(slugs.filter((s) => s !== 'ajuste-express')), [], 'el destino no existe: sin redirección (sería a un 404)');
  assert.deepEqual(redireccionesActivas([...slugs, 'servicio-express']), [], 'si BujíaOps vuelve a publicar el slug anterior, manda el servicio');
  assert.deepEqual(redireccionesActivas(['a', 'b'], { x: 'a', y: 'b', z: 'c' }), [{ desde: 'x', hacia: 'a' }, { desde: 'y', hacia: 'b' }], 'el mapa es genérico');
});

test('huella: estable para lo mismo, distinta si cambia cualquier dato o el orden', () => {
  const crudo = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).services;
  assert.equal(huella, huellaDeServicios(crudo));
  assert.match(huella, /^[0-9a-f]{64}$/);
  assert.notEqual(huellaDeServicios([{ ...crudo[0], price: { min: 1, max: 1, currency: 'MXN' } }, ...crudo.slice(1)]), huella);
  assert.notEqual(huellaDeServicios(crudo.slice(1)), huella, 'un servicio menos cambia la huella');
  assert.notEqual(huellaDeServicios([...crudo].reverse()), huella, 'el orden también');
});

test('leerServicios: 404 es lista vacía; otras fallas lanzan; versión distinta lanza', async () => {
  const real = globalThis.fetch;
  const responder = (res) => { globalThis.fetch = async () => res; };
  try {
    responder(new Response('', { status: 404 }));
    assert.deepEqual((await leerServicios('https://x.test/s.json', { intentos: 1 })).services, []);
    responder(new Response('', { status: 503 }));
    await assert.rejects(leerServicios('https://x.test/s.json', { intentos: 1 }), /503/);
    responder(new Response(JSON.stringify({ version: 2, services: [] })));
    await assert.rejects(leerServicios('https://x.test/s.json', { intentos: 1 }), /versión 2/);
    responder(new Response(JSON.stringify({ version: 1, services: [{ slug: 'a-1' }] })));
    assert.equal((await leerServicios('https://x.test/s.json', { intentos: 1 })).services.length, 1);
  } finally {
    globalThis.fetch = real;
  }
});

// Cargar en un proceso aparte (cargarServicios guarda su resultado por build)
// con BujíaOps "caído": en CI tiene que lanzar; en local, avisar y seguir vacío.
function cargarConFetchCaido(env) {
  const programa = `
    globalThis.fetch = async () => { throw new Error('sin red'); };
    const { cargarServicios } = await import('./src/lib/servicios.ts');
    try { console.log(JSON.stringify({ ok: (await cargarServicios()).servicios.length })); }
    catch (e) { console.log(JSON.stringify({ error: e.message })); }`;
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const r = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', programa], {
    cwd: raiz,
    encoding: 'utf8',
    env: { ...process.env, SERVICIOS_JSON: '', CI: '', ...env },
  });
  return { salida: JSON.parse(r.stdout.trim().split('\n').pop()), stderr: r.stderr };
}

test('si BujíaOps no contesta: en CI el build falla; en local avisa y sigue sin servicios', () => {
  const ci = cargarConFetchCaido({ CI: 'true' });
  assert.match(ci.salida.error, /No pude leer los servicios/);
  const local = cargarConFetchCaido({});
  assert.equal(local.salida.ok, 0);
  assert.match(local.stderr, /\[servicios\].*sigo con la lista vacía/);
});
