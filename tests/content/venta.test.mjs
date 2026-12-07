// La venta que viene de BujíaOps (src/lib/venta.ts, scripts/venta/venta.mjs):
// normalización del contrato venta.json v1, textos de precio, liga de
// WhatsApp (al dueño si el artículo es de un tercero) y la huella que decide
// si hay que republicar. Sin red: lee tests/fixtures/venta.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'venta.json');
process.env.VENTA_JSON = FIXTURE;
const { cargarVenta, precioDe, ligaMeInteresa, resumenDe } = await import('../../src/lib/venta.ts');
const { huellaDeVenta } = await import('../../scripts/venta/venta.mjs');
const { whatsapp } = await import('../../src/data/taller.ts');

const { items, huella } = await cargarVenta();
const [bajo, pedal] = items;

test('normaliza: descarta slugs que no son de BujíaOps y artículos sin nombre', () => {
  assert.deepEqual(items.map((i) => i.slug), ['bajo-de-prueba-aaa111', 'pedal-de-prueba-bbb222']);
});

test('fotos: sólo las del servicio de medios de BujíaOps', () => {
  assert.equal(pedal.images.length, 1);
  assert.match(pedal.images[0].web, /^https:\/\/media\.bujiops\.app\//);
});

test('precio: con precio, a tratar y con el dueño', () => {
  assert.equal(precioDe(pedal), '$8,500 MXN');
  assert.equal(precioDe(bajo), 'Precio con el dueño');
  assert.equal(precioDe({ ...bajo, owner: null }), 'Precio a tratar');
});

test('WhatsApp: al dueño si es de un tercero, al taller si no; con el artículo y su liga', () => {
  const delDueno = ligaMeInteresa(bajo, 'https://bujiaprojectmusic.com/venta/bajo-de-prueba-aaa111');
  assert.ok(delDueno.startsWith('https://wa.me/525512345678?text='));
  assert.ok(decodeURIComponent(delDueno).includes('me interesa "Bajo de prueba" que vi en https://bujiaprojectmusic.com/venta/bajo-de-prueba-aaa111'));
  assert.ok(ligaMeInteresa(pedal, 'https://x').startsWith(`https://wa.me/${whatsapp.e164.replace('+', '')}?text=`));
  assert.equal(ligaMeInteresa({ ...bajo, owner: { name: 'Ana', phone: '123' } }, 'https://x'), null, 'teléfono inválido: sin botón roto');
});

test('resumen para compartir: precio, dueño y descripción en una línea', () => {
  assert.equal(resumenDe(bajo), 'Precio con el dueño · Lo vende Ana Ruiz · Primera línea. Segunda línea.');
  assert.ok(resumenDe({ ...pedal, description: 'x'.repeat(400) }).length <= 180);
});

test('huella: estable para lo mismo, distinta si cambia cualquier dato', () => {
  const crudo = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).items;
  assert.equal(huella, huellaDeVenta(crudo));
  assert.match(huella, /^[0-9a-f]{64}$/);
  assert.notEqual(huellaDeVenta([{ ...crudo[0], price: 100 }, ...crudo.slice(1)]), huella);
  assert.notEqual(huellaDeVenta(crudo.slice(1)), huella, 'un artículo vendido cambia la huella');
});
