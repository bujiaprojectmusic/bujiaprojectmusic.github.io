// La invitación descargable de una sesión de escucha: un cartel de
// 1080 × 1350 (el formato de WhatsApp e Instagram) dibujado en el navegador
// sobre un <canvas> con los datos reales de tornamesa: el título en bloques
// de nota de rescate, la fecha como calcomanía, el horario, las carátulas
// del programa en cuadrícula chueca, y abajo «¿Vienes? Confirma» con un QR
// que abre el WhatsApp del taller con el «voy» ya escrito (la misma liga del
// botón «Aviso que voy»). El QR se codifica aquí (paquete qrcode, cargado
// sólo al apretar el botón). Las carátulas se piden con crossOrigin, así que
// tornamesa debe permitirlas (lo hace: Access-Control-Allow-Origin). Si una
// no carga, va un cuadro con la inicial. Textos y colores: taller.escucha.
import type { Pieza } from './escuchaPrograma';
import { texto, hora12 } from './escuchaPrograma';

export type DatosInvitacion = {
  titulo: string | null;
  fecha: string; // YYYY-MM-DD
  fechaTexto: string;
  inicio: string;
  fin: string;
  programa: Pieza[];
  /** La liga a la que lleva el QR (WhatsApp con el mensaje). */
  liga: string;
  /** El óvalo del taller, si hay; null = sin logo. */
  logo: string | null;
  /** Sólo se dibujan carátulas que esLiga acepte. */
  esLiga: (u: unknown) => u is string;
  textos: { tag: string; lugar: string; confirma: string; confirmaAcento: string; texto: string; deQuien: string };
  colores?: { accent?: string; ink?: string; rosa?: string; amar?: string; paper?: string };
};

export const ANCHO = 1080;
export const ALTO = 1350;
const DIAS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
const MESES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const rad = (g: number) => (g * Math.PI) / 180;

const cargarImagen = (src: string) =>
  new Promise<HTMLImageElement | null>((listo) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => listo(img);
    img.onerror = () => listo(null);
    img.src = src;
  });

const partirLineas = (ctx: CanvasRenderingContext2D, t: string, ancho: number) => {
  const lineas: string[] = [];
  let linea = '';
  for (const palabra of t.split(/\s+/).filter(Boolean)) {
    const prueba = linea ? `${linea} ${palabra}` : palabra;
    if (ctx.measureText(prueba).width > ancho && linea) {
      lineas.push(linea);
      linea = palabra;
    } else linea = prueba;
  }
  if (linea) lineas.push(linea);
  return lineas;
};

/** Dibuja el QR de `liga` en un canvas de `lado` px (con el paquete qrcode, cargado aquí). */
const dibujarQr = async (liga: string, lado: number) => {
  const { default: QRCode } = await import('qrcode');
  const c = document.createElement('canvas');
  await QRCode.toCanvas(c, liga, { margin: 0, width: lado, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } });
  return c;
};

/** Pinta la invitación y devuelve el canvas (1080 × 1350). */
export async function dibujarInvitacion(d: DatosInvitacion): Promise<HTMLCanvasElement> {
  const col = { accent: '#d4ff2f', ink: '#f4f0e6', rosa: '#ff2d8a', amar: '#ffd21f', paper: '#141414', ...d.colores };
  const MONO = '"Space Mono", ui-monospace, monospace';
  const ANTON = 'Anton, "Space Mono", sans-serif';
  // Que las fuentes estén antes de medir texto (si no hay document.fonts, se dibuja con lo que haya).
  try {
    await Promise.all([`96px ${ANTON}`, `700 20px ${MONO}`, `20px ${MONO}`].map((f) => document.fonts.load(f)));
  } catch {
    /* sin fuentes cargadas se usa la que caiga */
  }
  const [qr, logo, ...portadas] = await Promise.all([
    dibujarQr(d.liga, 190).catch(() => null),
    d.logo ? cargarImagen(d.logo) : Promise.resolve(null),
    ...d.programa.map((p) => (d.esLiga(p.disco?.caratula) ? cargarImagen(p.disco.caratula!) : Promise.resolve(null))),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = ANCHO;
  canvas.height = ALTO;
  const ctx = canvas.getContext('2d')!;
  // Fondo negro con rayas finas en diagonal.
  ctx.fillStyle = col.paper;
  ctx.fillRect(0, 0, ANCHO, ALTO);
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 2;
  for (let x = -ALTO; x < ANCHO; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + ALTO, ALTO);
    ctx.stroke();
  }
  const M = 60; // margen
  let y = M;

  // La etiqueta de arriba.
  ctx.save();
  ctx.translate(M, y + 26);
  ctx.rotate(rad(-1.2));
  ctx.font = `700 24px ${MONO}`;
  ctx.fillStyle = col.accent;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`${d.textos.tag} · ${d.textos.deQuien}`.toUpperCase(), 0, 0);
  ctx.restore();
  y += 52;

  // El título en bloques de nota de rescate: cada palabra un bloque de color, pegado chueco.
  const titulo = (texto(d.titulo) || d.textos.tag).toUpperCase();
  const palabras = titulo.split(/\s+/).filter(Boolean);
  const bloques = (tam: number) => {
    ctx.font = `${tam}px ${ANTON}`;
    const pad = tam * 0.19;
    const gap = tam * 0.12;
    const alto = tam * 1.26;
    const filas: { palabra: string; w: number; x: number; fila: number }[] = [];
    let x = 0;
    let fila = 0;
    for (const palabra of palabras) {
      const w = ctx.measureText(palabra).width + pad * 2;
      if (x + w > ANCHO - M * 2 && x > 0) {
        fila += 1;
        x = 0;
      }
      filas.push({ palabra, w, x, fila });
      x += w + gap;
    }
    return { filas, pad, gap, alto, lineas: fila + 1 };
  };
  let tam = 96;
  let plan = bloques(tam);
  while (plan.lineas > 3 && tam > 48) {
    tam -= 8;
    plan = bloques(tam);
  }
  const estilos = [
    { fondo: col.ink, tinta: '#111', giro: -2, borde: null as string | null },
    { fondo: col.amar, tinta: '#111', giro: 1.5, borde: null },
    { fondo: '#111', tinta: col.ink, giro: -1, borde: col.ink },
    { fondo: col.rosa, tinta: '#111', giro: 2, borde: null },
  ];
  plan.filas.forEach((b, i) => {
    const e = estilos[i % 4];
    const by = y + b.fila * (plan.alto + plan.gap);
    ctx.save();
    ctx.translate(M + b.x + b.w / 2, by + plan.alto / 2);
    ctx.rotate(rad(e.giro));
    ctx.fillStyle = e.fondo;
    ctx.fillRect(-b.w / 2, -plan.alto / 2, b.w, plan.alto);
    if (e.borde) {
      ctx.strokeStyle = e.borde;
      ctx.lineWidth = 4;
      ctx.strokeRect(-b.w / 2 + 2, -plan.alto / 2 + 2, b.w - 4, plan.alto - 4);
    }
    ctx.fillStyle = e.tinta;
    ctx.font = `${tam}px ${ANTON}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(b.palabra, 0, tam * 0.1);
    ctx.restore();
  });
  y += plan.lineas * (plan.alto + plan.gap) + 24;

  // Cuándo: la fecha como calcomanía ácida y la hora en grande.
  const f = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d.fecha);
  const dia = f ? new Date(Date.UTC(+f[1], +f[2] - 1, +f[3])) : null;
  const corta = dia ? `${DIAS[dia.getUTCDay()]} ${dia.getUTCDate()} ${MESES[dia.getUTCMonth()]}` : texto(d.fechaTexto).toUpperCase();
  ctx.font = `54px ${ANTON}`;
  const wCorta = Math.max(ctx.measureText(corta).width, (ctx.font = `700 16px ${MONO}`, ctx.measureText(texto(d.fechaTexto).toUpperCase()).width)) + 44;
  const hCal = 104;
  ctx.save();
  ctx.translate(M + wCorta / 2, y + hCal / 2);
  ctx.rotate(rad(-1.5));
  ctx.fillStyle = '#000';
  ctx.fillRect(-wCorta / 2 + 6, -hCal / 2 + 6, wCorta, hCal);
  ctx.fillStyle = col.accent;
  ctx.fillRect(-wCorta / 2, -hCal / 2, wCorta, hCal);
  ctx.fillStyle = '#111';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `54px ${ANTON}`;
  ctx.fillText(corta, -wCorta / 2 + 22, 14);
  ctx.font = `700 16px ${MONO}`;
  ctx.fillText(texto(d.fechaTexto).toUpperCase(), -wCorta / 2 + 22, 40);
  ctx.restore();
  const xHora = M + wCorta + 30;
  ctx.fillStyle = col.ink;
  ctx.font = `54px ${ANTON}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const horas = /^\d\d:\d\d$/.test(d.inicio) && /^\d\d:\d\d$/.test(d.fin) ? `${hora12(d.inicio, false)} – ${hora12(d.fin)}` : '';
  ctx.fillText(horas, xHora, y + hCal / 2 + 14);
  ctx.font = `700 16px ${MONO}`;
  ctx.fillStyle = 'rgba(244,240,230,0.8)';
  ctx.fillText(d.textos.lugar.toUpperCase(), xHora, y + hCal / 2 + 42);
  y += hCal + 44;

  // Las carátulas en cuadrícula, cada una un poco chueca, con borde claro.
  const pieAlto = 250;
  const altoDisponible = ALTO - pieAlto - y;
  const n = d.programa.length;
  let cols = 6;
  let gapG = 14;
  let lado = 0;
  for (;;) {
    lado = (ANCHO - M * 2 - gapG * (cols - 1)) / cols;
    const filas = Math.ceil(n / cols);
    if (filas * (lado + gapG) - gapG <= altoDisponible || cols >= 10) break;
    cols += 1;
  }
  const filasG = Math.ceil(n / cols);
  const yGrid = y + Math.max(0, (altoDisponible - (filasG * (lado + gapG) - gapG)) / 2);
  const giros = [1.5, -1, -2];
  d.programa.forEach((p, i) => {
    const cx = M + (i % cols) * (lado + gapG) + lado / 2;
    const cy = yGrid + Math.floor(i / cols) * (lado + gapG) + lado / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rad(giros[i % 3]));
    ctx.fillStyle = col.ink;
    ctx.fillRect(-lado / 2, -lado / 2, lado, lado);
    const img = portadas[i];
    const b = 4;
    if (img) {
      // Recorte cuadrado al centro (object-fit: cover).
      const s = Math.min(img.naturalWidth, img.naturalHeight);
      ctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, -lado / 2 + b, -lado / 2 + b, lado - b * 2, lado - b * 2);
    } else {
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(-lado / 2 + b, -lado / 2 + b, lado - b * 2, lado - b * 2);
      ctx.fillStyle = col.accent;
      ctx.font = `${lado * 0.5}px ${ANTON}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(texto(p.disco?.artista).charAt(0).toUpperCase(), 0, lado * 0.03);
    }
    ctx.restore();
  });

  // El pie: «¿Vienes? Confirma», el texto, el QR y el óvalo.
  const yPie = ALTO - pieAlto + 20;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `44px ${ANTON}`;
  ctx.fillStyle = col.ink;
  ctx.fillText(d.textos.confirma.toUpperCase(), M, yPie + 44);
  const wConfirma = ctx.measureText(`${d.textos.confirma.toUpperCase()} `).width;
  ctx.fillStyle = col.accent;
  ctx.fillText(d.textos.confirmaAcento.toUpperCase(), M + wConfirma, yPie + 44);
  ctx.font = `19px ${MONO}`;
  ctx.fillStyle = 'rgba(244,240,230,0.9)';
  partirLineas(ctx, d.textos.texto, 560).slice(0, 4).forEach((l, i) => ctx.fillText(l, M, yPie + 84 + i * 28));
  if (qr) {
    const xQ = 680;
    const yQ = yPie - 10;
    ctx.fillStyle = '#fff';
    ctx.fillRect(xQ - 12, yQ - 12, 214, 214);
    ctx.drawImage(qr, xQ, yQ, 190, 190);
  }
  if (logo) {
    const w = 140;
    const h = (logo.naturalHeight / logo.naturalWidth) * w;
    ctx.drawImage(logo, ANCHO - M - w, yPie + 85 - h / 2, w, h);
  }
  return canvas;
}

/** Arma la invitación y la baja como PNG con ese nombre de archivo. */
export async function descargarInvitacion(d: DatosInvitacion, nombre: string): Promise<void> {
  const canvas = await dibujarInvitacion(d);
  const blob = await new Promise<Blob | null>((listo) => canvas.toBlob(listo, 'image/png'));
  if (!blob) throw new Error('No se pudo armar la imagen');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Engancha una liga «Descargar invitación»: al apretar arma la imagen con los
 * datos que dé `datos()` y la baja; mientras, la liga dice «Armando…».
 */
export function enlazarInvitacion(a: HTMLAnchorElement, datos: () => DatosInvitacion, nombre: () => string, textoArmando = 'Armando…') {
  const original = a.textContent;
  a.addEventListener('click', async (ev) => {
    ev.preventDefault();
    if (a.dataset.ocupada) return;
    a.dataset.ocupada = '1';
    a.textContent = textoArmando;
    try {
      await descargarInvitacion(datos(), nombre());
      a.dataset.lista = '1';
    } catch {
      a.dataset.lista = '';
    } finally {
      delete a.dataset.ocupada;
      a.textContent = original;
    }
  });
}
