// ─────────────────────────────────────────────────────────────────────────
// De lo que trae BujíaOps (src/lib/taller.ts) a lo que pintan los
// componentes: la misma forma que tenía src/data/taller.ts, para que el HTML
// y el CSS no cambien; sólo cambia de dónde sale el dato.
//
// REGLA DE RESPALDO (por dato, no sólo por sección): lo que BujíaOps no trae
// o trae inválido se queda con lo escrito a mano en src/data/taller.ts.
// `origen` dice, dato por dato, de dónde salió (para el log del build).
// Funciones puras: no leen red ni archivos.
// ─────────────────────────────────────────────────────────────────────────
import * as respaldo from '../data/taller';
import type { BloqueHorario } from '../data/taller';
import type { DiaEspecial, DiaHorario, Integrante, Sucursal, TallerNormalizado } from './taller';

type Origen = 'bujiaops' | 'respaldo';

export interface DatosDelTaller {
  /** Dirección en una línea y partida en dos renglones (como se pinta en «Dónde estamos»). */
  direccion: { texto: string; lineas: string[] };
  mapa: { url: string; embedUrl: string };
  /** Coordenadas para schema.org; `null` si BujíaOps no las trae (el respaldo no las tiene). */
  geo: { latitude: number; longitude: number } | null;
  horario: BloqueHorario[];
  /** Horario en una línea: «Lun a jue 10:00 a.m. – 6:00 p.m. · Vie … · Dom cerrado». */
  horarioTexto: string;
  whatsapp: { numeroTexto: string; e164: string; url: string };
  /** Teléfono para schema.org (E.164): el de llamadas, si hay; si no, el de la sucursal; si no, el WhatsApp. */
  telefono: string;
  email: string;
  /** Vacío si BujíaOps no trae equipo: no hay equipo escrito a mano. */
  equipo: Integrante[];
  /** Días especiales próximos, listos para pintar. Vacío si no hay (no hay respaldo a mano: sin dato no hay aviso). */
  diasEspeciales: DiaEspecialVista[];
  /** De dónde salió cada dato. */
  origen: Record<'direccion' | 'mapa' | 'horario' | 'whatsapp' | 'email' | 'equipo', Origen>;
}

export interface DiaEspecialVista {
  /** «2026-12-25»: lo compara el navegador con la fecha de hoy. */
  fecha: string;
  /** «viernes 25 de diciembre». */
  fechaTexto: string;
  /** «25 dic». */
  fechaCorta: string;
  /** «Navidad» o vacío. */
  motivo: string;
  cerrado: boolean;
  /** «Cerrado» o «10:00 a.m. – 2:00 p.m.». */
  texto: string;
}

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const ABREV = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const SCHEMA = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** Lunes primero: así se lee una semana en México. */
const orden = (d: number) => (d + 6) % 7;

/** «18:00» → «6:00 p.m.» (el formato del sitio). */
export function reloj(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`;
}

/** «2026-12-25» → «viernes 25 de diciembre» y «25 dic» (sin año: siempre es cercano). Se lee en UTC para que el huso del build no corra el día. */
function fechaEnPalabras(ymd: string): { larga: string; corta: string } {
  const [y, m, d] = ymd.split('-').map(Number);
  const dia = DIAS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()].toLowerCase();
  return { larga: `${dia} ${d} de ${MESES[m - 1]}`, corta: `${d} ${MESES[m - 1].slice(0, 3)}` };
}

/** Los días especiales en orden de fecha, con sus textos (spec 105). */
export function diasEspecialesVista(upcoming: DiaEspecial[]): DiaEspecialVista[] {
  return [...upcoming]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => {
      const { larga, corta } = fechaEnPalabras(d.date);
      return {
        fecha: d.date,
        fechaTexto: larga,
        fechaCorta: corta,
        motivo: d.label ?? '',
        cerrado: d.isClosed,
        texto: d.isClosed ? 'Cerrado' : `${reloj(d.opensAt!)} – ${reloj(d.closesAt!)}`,
      };
    });
}

/**
 * La semana de BujíaOps → bloques como los de siempre: días CONSECUTIVOS con
 * el mismo horario se juntan («Lunes a jueves»); si no, uno por día.
 */
export function bloquesDeHorario(week: DiaHorario[]): { bloques: BloqueHorario[]; texto: string } {
  const dias = [...week].sort((a, b) => orden(a.weekday) - orden(b.weekday));
  const grupos: DiaHorario[][] = [];
  for (const d of dias) {
    const g = grupos[grupos.length - 1];
    const u = g?.[g.length - 1];
    const igual = u && u.isClosed === d.isClosed && u.opensAt === d.opensAt && u.closesAt === d.closesAt;
    if (g && igual && orden(d.weekday) === orden(u.weekday) + 1) g.push(d);
    else grupos.push([d]);
  }
  const bloques: BloqueHorario[] = [];
  const cortos: string[] = [];
  for (const g of grupos) {
    const [p, u] = [g[0], g[g.length - 1]];
    const nombre = (d: DiaHorario) => DIAS[d.weekday];
    const dias = g.length === 1 ? nombre(p) : g.length === 2 ? `${nombre(p)} y ${nombre(u).toLowerCase()}` : `${nombre(p)} a ${nombre(u).toLowerCase()}`;
    const corto = g.length === 1 ? ABREV[p.weekday] : g.length === 2 ? `${ABREV[p.weekday]} y ${ABREV[u.weekday].toLowerCase()}` : `${ABREV[p.weekday]} a ${ABREV[u.weekday].toLowerCase()}`;
    const diasSchema = g.map((d) => SCHEMA[d.weekday]);
    if (p.isClosed) {
      bloques.push({ dias, diasSchema, texto: 'Cerrado' });
      cortos.push(`${corto} cerrado`);
    } else {
      const texto = `${reloj(p.opensAt!)} – ${reloj(p.closesAt!)}`;
      bloques.push({ dias, diasSchema, abre: p.opensAt!, cierra: p.closesAt!, texto });
      cortos.push(`${corto} ${texto}`);
    }
  }
  return { bloques, texto: cortos.join(' · ') };
}

/** Sólo dígitos (y un `+` inicial), como en BujíaOps. */
const digitos = (raw: string) => raw.replace(/[^\d]/g, '');

/** Número para wa.me y E.164: con 52 al frente si vienen 10 dígitos; `null` si no es un teléfono. */
export function telefonoMx(raw: string | null | undefined): { digitos: string; e164: string } | null {
  const d = digitos(raw ?? '');
  if (d.length < 10 || d.length > 15) return null;
  const completo = d.length === 10 ? `52${d}` : d;
  return { digitos: completo, e164: `+${completo}` };
}

/** La dirección como texto y en dos renglones: «calle y colonia» / «lo demás». */
export function lineasDeDireccion(texto: string): string[] {
  const partes = texto.split(',').map((p) => p.trim()).filter(Boolean);
  return partes.length <= 2 ? [partes.join(', ')] : [partes.slice(0, 2).join(', '), partes.slice(2).join(', ')];
}

function mapaDe(s: Sucursal | undefined, direccion: string | null): { url: string; embedUrl: string; geo: DatosDelTaller['geo'] } | null {
  const loc = s?.location;
  if (!loc) return direccion ? busqueda(direccion, null) : null;
  const coords = loc.latitude !== null && loc.longitude !== null ? `${loc.latitude},${loc.longitude}` : null;
  const consulta = coords ?? direccion;
  if (!consulta) return null;
  const geo = coords ? { latitude: loc.latitude!, longitude: loc.longitude! } : null;
  return { ...busqueda(consulta, loc.placeId), geo };
}
function busqueda(consulta: string, placeId: string | null) {
  const q = encodeURIComponent(consulta);
  return {
    url: `https://www.google.com/maps/search/?api=1&query=${q}${placeId ? `&query_place_id=${encodeURIComponent(placeId)}` : ''}`,
    embedUrl: `https://www.google.com/maps?q=${q}&output=embed`,
    geo: null as DatosDelTaller['geo'],
  };
}

const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

/** BujíaOps donde trae dato; lo escrito a mano (src/data/taller.ts) donde no. */
export function construirDatos(t: TallerNormalizado): DatosDelTaller {
  // Sólo la primera sucursal: el sitio tiene un local. (Con varias, las demás no se enseñan.)
  const suc = t.sucursales?.[0];
  const horarioJson = suc?.week ? bloquesDeHorario(suc.week) : null;
  const wa = telefonoMx(t.contacto?.whatsappPhone);
  const email = t.contacto?.email && EMAIL.test(t.contacto.email) ? t.contacto.email : null;
  const mapa = mapaDe(suc, suc?.address ?? null);
  const direccionJson = suc?.address ?? null;
  const llamadas = telefonoMx(t.contacto?.callPhone) ?? telefonoMx(suc?.phone);

  const whatsapp = wa
    ? { numeroTexto: t.contacto!.whatsappPhone!, e164: wa.e164, url: `https://wa.me/${wa.digitos}` }
    : { numeroTexto: respaldo.whatsapp.numeroTexto, e164: respaldo.whatsapp.e164, url: respaldo.whatsapp.url };

  return {
    direccion: direccionJson
      ? { texto: direccionJson, lineas: lineasDeDireccion(direccionJson) }
      : { texto: respaldo.direccionTexto, lineas: [`${respaldo.direccion.calle}, ${respaldo.direccion.colonia}`, `${respaldo.direccion.ciudad}, ${respaldo.direccion.estado}`] },
    mapa: mapa ?? respaldo.mapa,
    geo: mapa?.geo ?? null,
    horario: horarioJson?.bloques ?? respaldo.horario,
    horarioTexto: horarioJson?.texto ?? respaldo.horarioTexto,
    whatsapp,
    telefono: (llamadas ?? wa)?.e164 ?? respaldo.whatsapp.e164,
    email: email ?? respaldo.contacto.email,
    equipo: t.equipo ?? [],
    diasEspeciales: diasEspecialesVista(suc?.upcoming ?? []),
    origen: {
      direccion: direccionJson ? 'bujiaops' : 'respaldo',
      mapa: mapa ? 'bujiaops' : 'respaldo',
      horario: horarioJson ? 'bujiaops' : 'respaldo',
      whatsapp: wa ? 'bujiaops' : 'respaldo',
      email: email ? 'bujiaops' : 'respaldo',
      equipo: t.equipo ? 'bujiaops' : 'respaldo',
    },
  };
}
