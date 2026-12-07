// ─────────────────────────────────────────────────────────────────────────
// Tarjeta para compartir (og:image) de la venta: 1200×630 JPG, el tamaño que
// WhatsApp, Facebook y compañía muestran en grande. A la izquierda la foto
// del artículo; a la derecha, sobre papel de flyer, "EN VENTA", el nombre y
// el precio con las tipografías del sitio. Se genera al compilar con sharp
// (ya es dependencia del proyecto) y las fuentes TTF del impreso.
// JPG y no WebP/AVIF a propósito: es lo que todos los lectores de ligas leen.
// ─────────────────────────────────────────────────────────────────────────
import path from 'node:path';
import sharp from 'sharp';
import { colorSchemes, taller } from '../config/site';

export const OG = { width: 1200, height: 630 } as const;

const FUENTES = path.resolve('print/fonts');
const ANTON = { font: 'Anton', fontfile: path.join(FUENTES, 'Anton-Regular.ttf') };
const MONO = { font: 'Space Mono Bold', fontfile: path.join(FUENTES, 'SpaceMono-Bold.ttf') };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Texto a PNG transparente. Con `alto`, el tamaño de letra se ajusta solo a la caja. */
async function texto(t: string, color: string, fuente: typeof ANTON, caja: { ancho: number; alto?: number; dpi?: number }) {
  const img = sharp({
    text: {
      text: `<span foreground="${color}">${esc(t)}</span>`,
      font: fuente.font,
      fontfile: fuente.fontfile,
      width: caja.ancho,
      ...(caja.alto ? { height: caja.alto } : { dpi: caja.dpi ?? 150 }),
      rgba: true,
      wrap: 'word',
      spacing: 4,
    },
  });
  const { data, info } = await img.png().toBuffer({ resolveWithObject: true });
  return { data, ancho: info.width, alto: info.height };
}

const fotos = new Map<string, Promise<Buffer>>();
function bajar(url: string): Promise<Buffer> {
  if (!fotos.has(url)) {
    fotos.set(
      url,
      fetch(url, { signal: AbortSignal.timeout(20000) }).then(async (r) => {
        if (!r.ok) throw new Error(`[venta] la foto ${url} respondió ${r.status}`);
        return Buffer.from(await r.arrayBuffer());
      }),
    );
  }
  return fotos.get(url)!;
}

export interface DatosTarjeta {
  /** URL de la foto (versión web). Sin foto, el panel de texto ocupa todo. */
  foto?: string;
  titulo: string;
  /** Texto de la etiqueta de precio ("$8,500 MXN", "Precio a tratar"…). */
  precio?: string;
}

export async function tarjetaOg({ foto, titulo, precio }: DatosTarjeta): Promise<Buffer> {
  const { paper, ink, accent } = colorSchemes[taller.venta.colorScheme];
  const { width: W, height: H } = OG;
  const borde = 10;
  const xPanel = foto ? H : 0; // la foto es un cuadrado de H×H
  const margen = 48;
  const x = xPanel + margen;
  const anchoTexto = W - x - margen;

  const capas: sharp.OverlayOptions[] = [];
  if (foto) {
    const cuadro = await sharp(await bajar(foto)).rotate().resize(H, H, { fit: 'cover', position: sharp.strategy.attention }).toBuffer();
    capas.push({ input: cuadro, left: 0, top: 0 });
  }

  // Cinta "EN VENTA".
  const cinta = await texto('EN VENTA', paper, MONO, { ancho: anchoTexto, dpi: 190 });
  const cintaAlto = cinta.alto + 28;

  // Etiqueta de precio (abajo) y pie con el dominio.
  const pie = await texto('bujiaprojectmusic.com', ink, MONO, { ancho: anchoTexto, dpi: 130 });
  const yPie = H - margen - pie.alto;
  const etiqueta = precio ? await texto(precio.toUpperCase(), ink, ANTON, { ancho: anchoTexto - 60, dpi: 260 }) : null;
  const etiquetaCaja = etiqueta ? { ancho: etiqueta.ancho + 48, alto: etiqueta.alto + 36 } : null;
  const yEtiqueta = etiquetaCaja ? yPie - 34 - etiquetaCaja.alto : yPie;

  // Nombre: ocupa lo que queda entre la cinta y el precio.
  const yTitulo = margen + cintaAlto + 30;
  const nombre = await texto(titulo.toUpperCase(), ink, ANTON, { ancho: anchoTexto, alto: Math.min(250, Math.max(80, yEtiqueta - yTitulo - 30)) });

  const fondo = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs><pattern id="p" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.3" fill="rgba(0,0,0,0.16)"/></pattern></defs>
    <rect width="${W}" height="${H}" fill="${paper}"/>
    <rect x="${xPanel}" width="${W - xPanel}" height="${H}" fill="url(#p)"/>
    <rect x="${x - 14}" y="${margen}" width="${cinta.ancho + 44}" height="${cintaAlto}" fill="${ink}" transform="rotate(-1.5 ${x} ${margen})"/>
    ${
      etiquetaCaja
        ? `<rect x="${x + 8}" y="${yEtiqueta + 8}" width="${etiquetaCaja.ancho}" height="${etiquetaCaja.alto}" fill="${ink}"/>
    <rect x="${x}" y="${yEtiqueta}" width="${etiquetaCaja.ancho}" height="${etiquetaCaja.alto}" fill="${accent}" stroke="${ink}" stroke-width="5"/>`
        : ''
    }
  </svg>`;
  const marco = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    ${foto ? `<rect x="${H - borde / 2}" y="0" width="${borde}" height="${H}" fill="${ink}"/>` : ''}
    <rect x="${borde / 2}" y="${borde / 2}" width="${W - borde}" height="${H - borde}" fill="none" stroke="${ink}" stroke-width="${borde}"/>
  </svg>`;

  return sharp(Buffer.from(fondo))
    .composite([
      ...capas,
      { input: cinta.data, left: x + 8, top: margen + 14 },
      { input: nombre.data, left: x, top: yTitulo },
      ...(etiqueta && etiquetaCaja ? [{ input: etiqueta.data, left: x + 24, top: yEtiqueta + 18 }] : []),
      { input: pie.data, left: x, top: yPie },
      { input: Buffer.from(marco), left: 0, top: 0 },
    ])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}
