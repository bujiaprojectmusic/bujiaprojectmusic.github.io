// La ventana de los días especiales, decidida en el NAVEGADOR y sin red
// (spec 105): el sitio es estático, así que el HTML trae todos los días con su
// fecha y aquí se elige cuáles se ven según el hoy del visitante.
//  - [data-festivo][data-fecha] con data-ventana=N: se ve si faltan 0..N días
//    (nace con `hidden`: sin JavaScript no se ve).
//  - sin data-ventana: nace visible y sólo se esconde si ya pasó.
//  - data-hoy marca el día mismo.
//  - [data-festivos]: contenedor que se esconde si no le queda ningún día.
//  - [data-festivos-cerrar]: la X de un contenedor. Recuerda cada fecha en
//    localStorage, así no vuelve por esos días pero sí por uno nuevo.
// Lo importan la banda, la lista y el pie; el módulo corre una vez por página.

const LLAVE = 'festivo-cerrado:';

function hoyYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function diasHasta(fecha: string, hoy: string): number {
  return Math.round((Date.parse(`${fecha}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86_400_000);
}

// Sin almacenamiento (modo privado, bloqueado) la X cierra sólo por esta vista.
function cerrado(fecha: string): boolean {
  try {
    return localStorage.getItem(LLAVE + fecha) === '1';
  } catch {
    return false;
  }
}
function recordar(fecha: string) {
  try {
    localStorage.setItem(LLAVE + fecha, '1');
  } catch {
    /* sin almacenamiento: no hay dónde recordarlo */
  }
}

function aplicarVentanas() {
  const hoy = hoyYmd();
  document.querySelectorAll<HTMLElement>('[data-festivo][data-fecha]').forEach((el) => {
    const faltan = diasHasta(el.dataset.fecha!, hoy);
    const ventana = el.dataset.ventana;
    el.hidden = faltan < 0 || (ventana !== undefined && faltan > Number(ventana));
    el.toggleAttribute('data-hoy', faltan === 0);
  });

  document.querySelectorAll<HTMLElement>('[data-festivos]').forEach((caja) => {
    const fechas = [...caja.querySelectorAll<HTMLElement>('[data-festivo]')].filter((e) => !e.hidden).map((e) => e.dataset.fecha!);
    const boton = caja.querySelector<HTMLButtonElement>('[data-festivos-cerrar]');
    caja.hidden = fechas.length === 0 || (boton !== null && fechas.every(cerrado));
    boton?.addEventListener('click', () => {
      fechas.forEach(recordar);
      caja.hidden = true;
    });
  });
}

aplicarVentanas();
