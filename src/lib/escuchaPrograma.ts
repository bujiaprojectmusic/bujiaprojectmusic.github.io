// El programa de una sesión de escucha, pintado en el navegador como línea
// de tiempo (ver src/styles/escucha-programa.css). Lo comparten la sección
// de la home y la lista de /escucha: horas en 12 h, duración, y cómo llenar
// el molde <template> de un hito con una pieza del JSON de tornamesa. Todo
// lo que llega entra como texto; las carátulas sólo si `esLiga` las acepta.
export type Disco = { id?: number; artista: string; titulo: string; caratula: string | null; prestadoPor?: string | null };
export type Pieza = {
  orden: number;
  disco: Disco;
  lado: string;
  minutos: number | null;
  aproximado: boolean;
  inicio?: string;
  fin?: string;
  inicioIso?: string;
  finIso?: string;
};

export const texto = (v: unknown) => (typeof v === 'string' ? v : '');
export const esHora = (h: unknown) => /^\d\d:\d\d$/.test(texto(h));
export const hora12 = (h: string, sufijo = true) => {
  const [H, M] = h.split(':').map(Number);
  return `${H % 12 || 12}:${String(M).padStart(2, '0')}${sufijo ? ` ${H < 12 ? 'a.m.' : 'p.m.'}` : ''}`;
};
export const ampm = (h: string) => (Number(h.slice(0, 2)) < 12 ? 'a.m.' : 'p.m.');
/** «5:00 – 5:15 p.m.» (el a.m./p.m. una sola vez si es el mismo). */
export const rango = (a: string, b: string) => `${hora12(a, a.slice(0, 2) < '12' !== b.slice(0, 2) < '12')} – ${hora12(b)}`;
export const duracion = (m: number, aprox: boolean) => {
  const r = Math.round(m);
  return (aprox ? '≈ ' : '') + (r >= 60 ? `${Math.floor(r / 60)} h${r % 60 ? ` ${r % 60} min` : ''}` : `${r} min`);
};
export const conHoras = (p: Pieza) => esHora(p.inicio) && esHora(p.fin);

export const ponCaratula = (img: HTMLImageElement, inicial: HTMLElement, d: Disco | undefined, esLiga: (u: unknown) => u is string) => {
  if (esLiga(d?.caratula)) {
    img.src = d!.caratula!;
    img.alt = `Portada de ${texto(d!.titulo)}`;
    img.hidden = false;
    inicial.hidden = true;
  } else {
    img.removeAttribute('src');
    img.hidden = true;
    inicial.textContent = texto(d?.artista).charAt(0).toUpperCase();
    inicial.hidden = false;
  }
};

/**
 * Llena el <ol> con un hito por lado (molde #escucha-hito) y, al final, la
 * hora estimada en que termina. Devuelve los <li> de los hitos, en orden.
 */
export const pintarPrograma = (ol: HTMLElement, programa: Pieza[], molde: HTMLTemplateElement, esLiga: (u: unknown) => u is string) => {
  ol.replaceChildren();
  const lis: HTMLElement[] = [];
  for (const p of programa) {
    const li = molde.content.firstElementChild!.cloneNode(true) as HTMLElement;
    const q = (n: string) => li.querySelector<HTMLElement>(`[data-p="${n}"]`)!;
    const hay = conHoras(p);
    q('hora').textContent = hay ? hora12(p.inicio!, false) : '';
    q('ampm').textContent = hay ? ampm(p.inicio!) : '';
    ponCaratula(q('caratula') as HTMLImageElement, q('inicial'), p.disco, esLiga);
    q('artista').textContent = texto(p.disco?.artista);
    q('titulo').textContent = texto(p.disco?.titulo);
    q('lado').textContent = texto(p.lado);
    q('minutos').textContent = typeof p.minutos === 'number' ? duracion(p.minutos, p.aproximado === true) : '';
    q('horas').textContent = hay ? rango(p.inicio!, p.fin!) : '';
    q('horas').hidden = !hay;
    ol.append(li);
    lis.push(li);
  }
  const ultimo = programa[programa.length - 1];
  if (ultimo && conHoras(ultimo)) {
    const fin = document.createElement('li');
    fin.className = 'escucha-fin';
    const b = document.createElement('b');
    b.textContent = hora12(ultimo.fin!);
    fin.append(b, 'termina (estimado)');
    ol.append(fin);
  }
  return lis;
};

/**
 * De quién son los vinilos del programa, sin nombres: «Vinilos del taller» o,
 * si alguno es prestado, «Vinilos del taller y amigos».
 */
export const deQuien = (programa: Pieza[]) => (programa.some((p) => texto(p.disco?.prestadoPor)) ? 'Vinilos del taller y amigos' : 'Vinilos del taller');

/** El molde de un hito, igual en los dos componentes (se pega como HTML estático). */
export const MOLDE_HITO = `<li class="escucha-hito">
  <span class="escucha-hito__hora"><span data-p="hora"></span><small data-p="ampm"></small></span>
  <span class="escucha-hito__img">
    <img data-p="caratula" alt="" loading="lazy" decoding="async" />
    <span class="escucha-hito__sin" data-p="inicial" aria-hidden="true"></span>
  </span>
  <span class="escucha-hito__texto">
    <span class="escucha-hito__artista" data-p="artista"></span>
    <span class="escucha-hito__titulo" data-p="titulo"></span>
    <span class="escucha-hito__meta">
      <span class="escucha-hito__lado" data-p="lado"></span>
      <span data-p="minutos"></span>
      <span class="escucha-hito__horas" data-p="horas"></span>
    </span>
  </span>
</li>`;
