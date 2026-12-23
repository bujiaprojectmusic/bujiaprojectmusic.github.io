// Los datos del taller que vienen de BujíaOps (src/lib/taller.ts,
// src/lib/tallerDatos.ts, scripts/taller/taller.mjs): normalización del
// contrato taller.json v1, horario agrupado, mapa, WhatsApp, REGLA DE
// RESPALDO (lo que no trae BujíaOps se queda como está a mano), huella y
// falla en CI. Sin red: lee tests/fixtures/taller.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIXTURE = path.join(RAIZ, 'tests', 'fixtures', 'taller.json');
process.env.TALLER_JSON = FIXTURE;
const { cargarTaller, normalizar } = await import('../../src/lib/taller.ts');
const { construirDatos, diasEspecialesVista, bloquesDeHorario, lineasDeDireccion, telefonoMx, reloj } = await import('../../src/lib/tallerDatos.ts');
const { huellaDeTaller, TALLER_URL, leerTaller } = await import('../../scripts/taller/taller.mjs');
const { VENTA_URL } = await import('../../scripts/venta/venta.mjs');
const respaldo = await import('../../src/data/taller.ts');

const crudo = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const { datos, huella } = await cargarTaller();
const sinNada = construirDatos(normalizar(null));

test('la dirección es /taller.json en el mismo origen que venta.json', () => {
  assert.equal(new URL(TALLER_URL).origin, new URL(VENTA_URL).origin);
  assert.equal(new URL(TALLER_URL).pathname, '/taller.json');
});

test('del fixture: dirección, horario agrupado, WhatsApp, correo y equipo salen de BujíaOps', () => {
  assert.deepEqual(datos.origen, { direccion: 'bujiaops', mapa: 'bujiaops', horario: 'bujiaops', whatsapp: 'bujiaops', email: 'bujiaops', equipo: 'bujiaops' });
  assert.equal(datos.direccion.texto, 'C. Abasolo 105, El Carmen, 56140 Texcoco de Mora, Méx., México');
  assert.deepEqual(datos.direccion.lineas, ['C. Abasolo 105, El Carmen', '56140 Texcoco de Mora, Méx., México']);
  assert.deepEqual(datos.horario.map((b) => [b.dias, b.texto]), [
    ['Lunes a jueves', '10:00 a.m. – 6:00 p.m.'],
    ['Viernes', '10:00 a.m. – 5:00 p.m.'],
    ['Sábado', '10:00 a.m. – 3:30 p.m.'],
    ['Domingo', 'Cerrado'],
  ]);
  assert.equal(datos.horarioTexto, 'Lun a jue 10:00 a.m. – 6:00 p.m. · Vie 10:00 a.m. – 5:00 p.m. · Sáb 10:00 a.m. – 3:30 p.m. · Dom cerrado');
  assert.deepEqual(datos.whatsapp, { numeroTexto: '55 5550 0142', e164: '+525555500142', url: 'https://wa.me/525555500142' });
  assert.equal(datos.telefono, '+525555500143', 'schema.org usa el teléfono de llamadas');
  assert.equal(datos.email, 'taller@example.com');
  assert.deepEqual(datos.equipo.map((m) => [m.name, m.role]), [
    ['Ricardo Pérez', 'Fundador, luthier y guitar tech.'],
    ['Ale', 'Guitar tech, ajustes y mantenimiento de instrumentos.'],
  ]);
});

test('el horario del fixture es el mismo que está escrito a mano (mismos bloques y schema.org)', () => {
  assert.deepEqual(datos.horario, respaldo.horario);
  assert.equal(datos.horarioTexto, respaldo.horarioTexto);
});

test('equipo: la foto sólo si es https del servicio de medios de BujíaOps; sin nombre no entra', () => {
  assert.match(datos.equipo[0].photo.web, /^https:\/\/media\.bujiops\.app\//);
  assert.equal(datos.equipo[1].photo, null);
  const t = normalizar({ team: [
    { name: 'A', role: ' ', photo: { thumbnail: 'http://media.bujiops.app/a', web: 'http://media.bujiops.app/a' } },
    { name: 'B', photo: { thumbnail: 'https://otro.example/a', web: 'https://otro.example/a' } },
    { name: '  ', role: 'x' },
    null,
  ] });
  assert.deepEqual(t.equipo.map((m) => [m.name, m.role, m.photo]), [['A', null, null], ['B', null, null]]);
});

test('mapa: con coordenadas busca por ellas y entrega geo; sin ubicación busca por la dirección', () => {
  assert.equal(datos.mapa.url, 'https://www.google.com/maps/search/?api=1&query=19.5%2C-98.88');
  assert.equal(datos.mapa.embedUrl, 'https://www.google.com/maps?q=19.5%2C-98.88&output=embed');
  assert.deepEqual(datos.geo, { latitude: 19.5, longitude: -98.88 });
  const sinLoc = construirDatos(normalizar({ branches: [{ ...crudo.branches[0], location: null }] }));
  assert.match(sinLoc.mapa.url, /query=C\.%20Abasolo%20105/);
  assert.equal(sinLoc.geo, null);
  const conPlace = construirDatos(normalizar({ branches: [{ ...crudo.branches[0], location: { latitude: null, longitude: null, placeId: 'ChIJprueba' } }] }));
  assert.match(conPlace.mapa.url, /query_place_id=ChIJprueba/);
});

// ── La regla de respaldo ─────────────────────────────────────────────────
test('respaldo: sin datos de BujíaOps (404 / null) todo es lo escrito a mano', () => {
  assert.deepEqual(sinNada.origen, { direccion: 'respaldo', mapa: 'respaldo', horario: 'respaldo', whatsapp: 'respaldo', email: 'respaldo', equipo: 'respaldo' });
  assert.equal(sinNada.direccion.texto, respaldo.direccionTexto);
  assert.deepEqual(sinNada.direccion.lineas, ['Abasolo 105, Col. del Carmen', 'Texcoco, Estado de México']);
  assert.deepEqual(sinNada.mapa, respaldo.mapa);
  assert.equal(sinNada.geo, null);
  assert.deepEqual(sinNada.horario, respaldo.horario);
  assert.equal(sinNada.horarioTexto, respaldo.horarioTexto);
  assert.deepEqual(sinNada.whatsapp, { numeroTexto: respaldo.whatsapp.numeroTexto, e164: respaldo.whatsapp.e164, url: respaldo.whatsapp.url });
  assert.equal(sinNada.telefono, respaldo.whatsapp.e164);
  assert.equal(sinNada.email, respaldo.contacto.email);
  assert.deepEqual(sinNada.equipo, [], 'no hay equipo escrito a mano: no se inventa');
});

test('respaldo: sección null (oculta) o vacía → se queda lo de a mano, sección por sección', () => {
  const sinSucursales = construirDatos(normalizar({ ...crudo, branches: null }));
  assert.deepEqual([sinSucursales.origen.direccion, sinSucursales.origen.mapa, sinSucursales.origen.horario], ['respaldo', 'respaldo', 'respaldo']);
  assert.equal(sinSucursales.whatsapp.url, datos.whatsapp.url, 'el contacto sigue de BujíaOps');
  const sinContacto = construirDatos(normalizar({ ...crudo, contact: null }));
  assert.deepEqual([sinContacto.origen.whatsapp, sinContacto.origen.email, sinContacto.origen.horario], ['respaldo', 'respaldo', 'bujiaops']);
  assert.equal(sinContacto.whatsapp.numeroTexto, respaldo.whatsapp.numeroTexto);
  const contactoVacio = construirDatos(normalizar({ ...crudo, contact: { whatsappPhone: null, callPhone: '', email: ' ' } }));
  assert.equal(contactoVacio.origen.whatsapp, 'respaldo');
  const sinEquipo = construirDatos(normalizar({ ...crudo, team: null }));
  assert.deepEqual(sinEquipo.equipo, []);
  assert.deepEqual(construirDatos(normalizar({ ...crudo, team: [] })).equipo, []);
  const sinHorario = construirDatos(normalizar({ ...crudo, branches: [{ ...crudo.branches[0], hours: null }] }));
  assert.equal(sinHorario.origen.horario, 'respaldo');
  assert.equal(sinHorario.origen.direccion, 'bujiaops', 'sin horario no se pierde la dirección de BujíaOps');
});

test('respaldo por dato: un teléfono o correo ilegible no rompe nada', () => {
  const malo = construirDatos(normalizar({ ...crudo, contact: { whatsappPhone: '123', callPhone: null, email: 'no-es-correo' } }));
  assert.deepEqual([malo.origen.whatsapp, malo.origen.email], ['respaldo', 'respaldo']);
  assert.equal(malo.email, respaldo.contacto.email);
});

test('horario ilegible (día abierto sin horas, día fuera de rango) → todo el horario cae al respaldo', () => {
  const dia = (o) => ({ weekday: 1, isClosed: false, opensAt: '10:00', closesAt: '18:00', ...o });
  for (const malo of [dia({ opensAt: null }), dia({ opensAt: '25:00' }), dia({ weekday: 9 })]) {
    const t = construirDatos(normalizar({ branches: [{ name: 'X', address: 'Calle 1', hours: { week: [dia({ weekday: 2 }), malo] } }] }));
    assert.equal(t.origen.horario, 'respaldo');
  }
  assert.equal(construirDatos(normalizar({ branches: [{ name: 'X', hours: { week: [] } }] })).origen.horario, 'respaldo');
});

// ── Días especiales (spec 105) ───────────────────────────────────────────
const especial = (o) => ({ date: '2026-12-25', label: 'Navidad', isClosed: true, opensAt: null, closesAt: null, ...o });
const conDias = (upcoming) => normalizar({ branches: [{ ...crudo.branches[0], hours: { ...crudo.branches[0].hours, upcoming } }] });

test('días especiales: uno cerrado y uno con otro horario se normalizan', () => {
  const recortado = especial({ date: '2026-12-31', label: ' ', isClosed: false, opensAt: '10:00', closesAt: '14:00' });
  assert.deepEqual(conDias([especial({ opensAt: '10:00', closesAt: '14:00' }), recortado]).sucursales[0].upcoming, [
    especial({}),
    { ...recortado, label: null },
  ]);
});

test('días especiales: uno ilegible se descarta solo, sin tirar los demás ni la semana', () => {
  const malos = [
    especial({ date: '25/12/2026' }),
    especial({ date: '2026-02-30' }),
    especial({ date: '2026-13-01' }),
    especial({ date: null }),
    especial({ isClosed: false }),
    especial({ isClosed: false, opensAt: '10:00', closesAt: '25:00' }),
    null,
  ];
  const t = conDias([...malos, especial({})]);
  assert.deepEqual(t.sucursales[0].upcoming, [especial({})]);
  assert.equal(construirDatos(t).origen.horario, 'bujiaops');
  assert.deepEqual(conDias('no es una lista').sucursales[0].upcoming, []);
  assert.deepEqual(sinNada.diasEspeciales, [], 'sin dato no hay aviso: no hay respaldo a mano');
});

test('días especiales: ordenados por fecha, con fecha en palabras, estado y motivo', () => {
  const vista = diasEspecialesVista([
    especial({ date: '2026-12-31', label: null, isClosed: false, opensAt: '10:00', closesAt: '14:00' }),
    especial({}),
  ]);
  assert.deepEqual(vista, [
    { fecha: '2026-12-25', fechaTexto: 'viernes 25 de diciembre', fechaCorta: '25 dic', motivo: 'Navidad', cerrado: true, texto: 'Cerrado' },
    { fecha: '2026-12-31', fechaTexto: 'jueves 31 de diciembre', fechaCorta: '31 dic', motivo: '', cerrado: false, texto: '10:00 a.m. – 2:00 p.m.' },
  ]);
  assert.deepEqual(datos.diasEspeciales.map((d) => d.fecha), ['2026-12-25', '2026-12-31', '2027-01-01', '2027-01-12']);
});

// ── Piezas ───────────────────────────────────────────────────────────────
test('horario: sólo se juntan días CONSECUTIVOS iguales; domingo (0) va al final', () => {
  const d = (weekday, abre, cierra) => ({ weekday, isClosed: !abre, opensAt: abre ?? null, closesAt: cierra ?? null });
  const { bloques } = bloquesDeHorario([d(0), d(1, '09:00', '14:00'), d(2, '09:00', '14:00'), d(3, '16:00', '20:00'), d(4, '09:00', '14:00'), d(6, '09:00', '14:00')]);
  assert.deepEqual(bloques.map((b) => b.dias), ['Lunes y martes', 'Miércoles', 'Jueves', 'Sábado', 'Domingo']);
  assert.deepEqual(bloques[0].diasSchema, ['Monday', 'Tuesday']);
  assert.equal(bloques[4].abre, undefined);
  assert.equal(reloj('00:00'), '12:00 a.m.');
  assert.equal(reloj('12:05'), '12:05 p.m.');
});

test('dirección en renglones y teléfonos', () => {
  assert.deepEqual(lineasDeDireccion('Calle 1'), ['Calle 1']);
  assert.deepEqual(lineasDeDireccion('A, B, C'), ['A, B', 'C']);
  assert.deepEqual(telefonoMx('55 5550 0142'), { digitos: '525555500142', e164: '+525555500142' });
  assert.deepEqual(telefonoMx('+52 1 55 5550 0142'), { digitos: '5215555500142', e164: '+5215555500142' });
  assert.equal(telefonoMx('12345'), null);
  assert.equal(telefonoMx(null), null);
});

// ── Huella ───────────────────────────────────────────────────────────────
test('huella: estable, cambia con cualquier dato que el sitio usa, no con lo que no usa', () => {
  assert.equal(huella, huellaDeTaller(crudo));
  assert.match(huella, /^[0-9a-f]{64}$/);
  const horario = structuredClone(crudo);
  horario.branches[0].hours.week[0].closesAt = '19:00';
  assert.notEqual(huellaDeTaller(horario), huella, 'horario');
  const festivo = structuredClone(crudo);
  festivo.branches[0].hours.upcoming[0].label = 'Otro motivo';
  assert.notEqual(huellaDeTaller(festivo), huella, 'días especiales');
  assert.notEqual(huellaDeTaller({ ...crudo, contact: { ...crudo.contact, email: 'otro@example.com' } }), huella, 'contacto');
  assert.notEqual(huellaDeTaller({ ...crudo, team: crudo.team.slice(1) }), huella, 'equipo');
  assert.notEqual(huellaDeTaller({ ...crudo, team: [...crudo.team].reverse() }), huella, 'orden del equipo');
  assert.equal(huellaDeTaller({ ...crudo, about: { title: 'otro', text: 'otro', image: null }, faqs: [{ question: 'a', answer: 'b' }], gallery: [] }), huella, 'quiénes somos, preguntas y galería no cuentan');
  assert.equal(huellaDeTaller(null), huellaDeTaller({ team: null, branches: null, contact: null }));
});

// ── Lectura ──────────────────────────────────────────────────────────────
test('leerTaller: 404 es «sin datos» (null); otras fallas lanzan; versión distinta lanza', async () => {
  const real = globalThis.fetch;
  const responder = (res) => { globalThis.fetch = async () => res; };
  try {
    responder(new Response('', { status: 404 }));
    assert.equal(await leerTaller('https://x.test/t.json', { intentos: 1 }), null);
    responder(new Response('', { status: 503 }));
    await assert.rejects(leerTaller('https://x.test/t.json', { intentos: 1 }), /503/);
    responder(new Response(JSON.stringify({ version: 2 })));
    await assert.rejects(leerTaller('https://x.test/t.json', { intentos: 1 }), /versión 2/);
    responder(new Response(JSON.stringify({ team: [] })));
    await assert.rejects(leerTaller('https://x.test/t.json', { intentos: 1 }), /versión undefined/);
    responder(new Response(JSON.stringify(crudo)));
    assert.equal((await leerTaller('https://x.test/t.json', { intentos: 1 })).branches.length, 1);
  } finally {
    globalThis.fetch = real;
  }
});

// Cada caso en un proceso aparte (cargarTaller guarda su resultado por build).
function cargarEnProceso(env, fetchPrograma) {
  const programa = `
    ${fetchPrograma}
    const { cargarTaller } = await import('./src/lib/taller.ts');
    try { const t = await cargarTaller(); console.log(JSON.stringify({ origen: t.datos.origen, huella: t.huella })); }
    catch (e) { console.log(JSON.stringify({ error: e.message })); }`;
  const r = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', programa], {
    cwd: RAIZ, encoding: 'utf8', env: { ...process.env, TALLER_JSON: '', CI: '', ...env },
  });
  return { salida: JSON.parse(r.stdout.trim().split('\n').pop()), stderr: r.stderr };
}
const SIN_RED = "globalThis.fetch = async () => { throw new Error('sin red'); };";

test('si BujíaOps no contesta: en CI el build falla; en local avisa y sigue con lo escrito a mano', () => {
  const ci = cargarEnProceso({ CI: 'true' }, SIN_RED);
  assert.match(ci.salida.error, /No pude leer los datos del taller/);
  const local = cargarEnProceso({}, SIN_RED);
  assert.ok(Object.values(local.salida.origen).every((o) => o === 'respaldo'));
  assert.match(local.stderr, /\[taller\].*sigo con lo escrito a mano/);
});

test('BujíaOps contesta 404 (sin publicar): ni en CI falla; todo cae al respaldo', () => {
  const r = cargarEnProceso({ CI: 'true' }, "globalThis.fetch = async () => new Response('', { status: 404 });");
  assert.ok(Object.values(r.salida.origen).every((o) => o === 'respaldo'));
});

test('BujíaOps contesta otra versión: en CI el build falla; en local avisa y sigue con lo escrito a mano', () => {
  const v2 = "globalThis.fetch = async () => new Response(JSON.stringify({ version: 2 }));";
  assert.match(cargarEnProceso({ CI: 'true' }, v2).salida.error, /versión 2/);
  const local = cargarEnProceso({}, v2);
  assert.ok(Object.values(local.salida.origen).every((o) => o === 'respaldo'));
  assert.match(local.stderr, /versión 2/);
});

test('TALLER_JSON con otra versión: falla', () => {
  const tmp = path.join(RAIZ, 'node_modules', '.taller-v2.json');
  fs.writeFileSync(tmp, JSON.stringify({ version: 2 }));
  try {
    assert.match(cargarEnProceso({ TALLER_JSON: tmp }, '').salida.error, /versión de taller\.json no soportada/);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
});
