// ─────────────────────────────────────────────────────────────────────────
// Los datos del taller —horarios, ubicación, contacto y equipo— leídos de
// BujíaOps AL COMPILAR (scripts/taller/taller.mjs tiene la dirección y la
// huella; contrato `taller.json` v1, spec 097). Se capturan en BujíaOps
// (Ajustes → Página del taller) y salen estáticos en el HTML: el sitio no
// depende de BujíaOps al visitarlo.
//
// REGLA DE RESPALDO: lo que BujíaOps no trae —una sección en `null` (el taller
// la ocultó), vacía o con un dato inválido— el sitio lo CONSERVA tal como está
// escrito a mano en src/data/taller.ts. Nunca se queda una página sin horario
// o sin teléfono por un campo vacío. (src/lib/tallerDatos.ts hace la mezcla.)
// Sólo se leen estas cuatro cosas; quiénes somos, preguntas y galería del
// JSON no se usan.
//
// `TALLER_JSON=<archivo.json>` usa un archivo local en vez de la red (pruebas
// y trabajo sin conexión). Como en servicios: en CI, si BujíaOps no contesta
// el build FALLA (no se publica un sitio con datos viejos sin que alguien lo
// sepa); en local sólo avisa y sigue con lo escrito a mano. Un `404` sí es
// una respuesta (página sin publicar): todo cae al respaldo.
// ─────────────────────────────────────────────────────────────────────────
import fs from 'node:fs';
import { leerTaller, huellaDeTaller, TALLER_URL, TALLER_VERSION } from '../../scripts/taller/taller.mjs';
import { taller as sitio } from '../config/site';
import { HOSTS_DE_FOTOS } from './venta';
import { construirDatos, type DatosDelTaller } from './tallerDatos';

export interface TallerFoto {
  thumbnail: string;
  web: string;
}
export interface Integrante {
  name: string;
  role: string | null;
  photo: TallerFoto | null;
}
export interface DiaHorario {
  /** 0 = domingo … 6 = sábado. */
  weekday: number;
  isClosed: boolean;
  /** «HH:MM» (24 h). */
  opensAt: string | null;
  closesAt: string | null;
}
/** Un día concreto que no sigue la semana: festivo cerrado u horario recortado. */
export interface DiaEspecial {
  /** «YYYY-MM-DD» en la zona de la sucursal. */
  date: string;
  label: string | null;
  isClosed: boolean;
  opensAt: string | null;
  closesAt: string | null;
}
export interface Sucursal {
  name: string;
  address: string | null;
  phone: string | null;
  location: { latitude: number | null; longitude: number | null; placeId: string | null } | null;
  /** `null` = sin horario publicado. */
  week: DiaHorario[] | null;
  /** Días especiales próximos (los que BujíaOps anuncia: ~60 días). Vacío si no hay o no son legibles. */
  upcoming: DiaEspecial[];
}
export interface ContactoTaller {
  whatsappPhone: string | null;
  callPhone: string | null;
  email: string | null;
}
/** Lo que el sitio entiende del JSON; `null` = sección oculta, ausente o vacía. */
export interface TallerNormalizado {
  equipo: Integrante[] | null;
  sucursales: Sucursal[] | null;
  contacto: ContactoTaller | null;
}

const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const numero = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Sólo fotos https del servicio de medios de BujíaOps (las mismas de astro.config → image.domains). */
const fotoValida = (u: unknown): u is string => {
  try {
    const url = new URL(String(u));
    return url.protocol === 'https:' && HOSTS_DE_FOTOS.includes(url.hostname);
  } catch {
    return false;
  }
};
const foto = (f: any): TallerFoto | null => (fotoValida(f?.web) && fotoValida(f?.thumbnail) ? { thumbnail: f.thumbnail, web: f.web } : null);

function normalizarDia(d: any): DiaHorario | null {
  const weekday = numero(d?.weekday);
  if (weekday === null || !Number.isInteger(weekday) || weekday < 0 || weekday > 6) return null;
  const hora = /^([01]\d|2[0-3]):[0-5]\d$/;
  const isClosed = d.isClosed === true;
  const opensAt = texto(d.opensAt);
  const closesAt = texto(d.closesAt);
  // Un día abierto sin horas legibles no se puede enseñar: invalida el horario entero.
  if (!isClosed && !(opensAt && closesAt && hora.test(opensAt) && hora.test(closesAt))) return null;
  return { weekday, isClosed, opensAt: isClosed ? null : opensAt, closesAt: isClosed ? null : closesAt };
}

/** Un día especial ilegible (fecha que no existe, abierto sin horas) se descarta solo: no tumba a los demás ni la semana. */
function normalizarDiaEspecial(d: any): DiaEspecial | null {
  const date = texto(d?.date);
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  // El 30 de febrero pasa el patrón pero no existe: al convertirlo se corre.
  const real = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(real.getTime()) || real.toISOString().slice(0, 10) !== date) return null;
  const hora = /^([01]\d|2[0-3]):[0-5]\d$/;
  const isClosed = d.isClosed === true;
  const opensAt = texto(d.opensAt);
  const closesAt = texto(d.closesAt);
  if (!isClosed && !(opensAt && closesAt && hora.test(opensAt) && hora.test(closesAt))) return null;
  return { date, label: texto(d.label), isClosed, opensAt: isClosed ? null : opensAt, closesAt: isClosed ? null : closesAt };
}

function normalizarSucursal(b: any): Sucursal | null {
  const name = texto(b?.name);
  if (!name) return null;
  const crudaSemana: unknown[] = Array.isArray(b.hours?.week) ? b.hours.week : [];
  const dias = crudaSemana.map(normalizarDia);
  // Un solo día ilegible descarta TODO el horario (mejor el respaldo que un horario a medias).
  const week = dias.length > 0 && dias.every((d) => d !== null) ? (dias as DiaHorario[]) : null;
  const loc = b.location;
  return {
    name,
    address: texto(b.address),
    phone: texto(b.phone),
    location: loc && typeof loc === 'object' ? { latitude: numero(loc.latitude), longitude: numero(loc.longitude), placeId: texto(loc.placeId) } : null,
    week,
    upcoming: (Array.isArray(b.hours?.upcoming) ? b.hours.upcoming : []).map(normalizarDiaEspecial).filter((d: DiaEspecial | null): d is DiaEspecial => d !== null),
  };
}

/** Normalización defensiva: nada del JSON se usa sin revisar su forma. `null`, `[]` o basura → sección `null`. */
export function normalizar(crudo: any): TallerNormalizado {
  const equipo = Array.isArray(crudo?.team)
    ? crudo.team.flatMap((m: any): Integrante[] => {
        const name = texto(m?.name);
        return name ? [{ name, role: texto(m.role), photo: foto(m.photo) }] : [];
      })
    : [];
  const sucursales = Array.isArray(crudo?.branches) ? crudo.branches.map(normalizarSucursal).filter((s: Sucursal | null): s is Sucursal => s !== null) : [];
  const c = crudo?.contact;
  const contacto = c && typeof c === 'object' ? { whatsappPhone: texto(c.whatsappPhone), callPhone: texto(c.callPhone), email: texto(c.email) } : null;
  return {
    equipo: equipo.length ? equipo : null,
    sucursales: sucursales.length ? sucursales : null,
    // Un contacto sin ningún dato cuenta como oculto.
    contacto: contacto && (contacto.whatsappPhone || contacto.callPhone || contacto.email) ? contacto : null,
  };
}

export interface Taller {
  /** Lo que se pinta: BujíaOps donde trae dato, lo escrito a mano donde no. */
  datos: DatosDelTaller;
  /** Huella de lo que el sitio usa; la compara .github/workflows/venta.yml. */
  huella: string;
}

let cache: Promise<Taller> | undefined;

/** Los datos del taller de este build (se leen una sola vez). */
export function cargarTaller(): Promise<Taller> {
  cache ??= (async () => {
    let crudo: any = null;
    const archivo = process.env.TALLER_JSON;
    if (archivo) {
      crudo = JSON.parse(fs.readFileSync(archivo, 'utf8'));
      if (crudo?.version !== TALLER_VERSION) throw new Error(`${archivo}: versión de taller.json no soportada`);
    } else {
      try {
        crudo = await leerTaller(TALLER_URL);
      } catch (e) {
        // En CI no se publica el sitio con datos del taller posiblemente viejos
        // porque BujíaOps no contestó. En local sólo avisa.
        if (process.env.CI) throw e;
        console.warn(`[taller] ${(e as Error).message} — sigo con lo escrito a mano (sólo en local).`);
        crudo = null;
      }
    }
    const datos = construirDatos(normalizar(crudo));
    const origen = Object.entries(datos.origen).map(([k, v]) => `${k}=${v}`).join(' ');
    console.info(`[taller] ${crudo ? 'BujíaOps' : 'sin datos de BujíaOps (404)'}: ${origen}`);
    return { datos, huella: huellaDeTaller(crudo) };
  })();
  return cache;
}

/**
 * Las redes del header (taller.social en site.ts) con el WhatsApp de
 * BujíaOps: es el mismo teléfono que el del contacto, no se escribe dos veces.
 */
export async function redesDelTaller() {
  const { whatsapp } = await datosDelTaller();
  return sitio.social.map((s) => (s.name === 'whatsapp' ? { ...s, href: whatsapp.url } : s));
}

/** Atajo para componentes: los datos listos para pintar. */
export const datosDelTaller = async (): Promise<DatosDelTaller> => (await cargarTaller()).datos;
