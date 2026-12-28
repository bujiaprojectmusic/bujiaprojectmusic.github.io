// ─────────────────────────────────────────────────────────────────────────
// Las sesiones de escucha de vinilos vienen de tornamesa, un servicio aparte
// del sitio (y de BujíaOps): https://github.com/richartl/tornamesa. Expone
// un JSON público de sólo lectura (contrato `escucha.json` v1) con la
// próxima sesión publicada y la anterior. Este archivo es el ÚNICO lugar con
// esa dirección: la usa la sección de la home (que lo lee desde el
// navegador, no al compilar) y las pruebas. Sin dependencias.
// ─────────────────────────────────────────────────────────────────────────

/** La dirección de escucha.json en tornamesa (producción). */
export const ESCUCHA_URL = 'https://tornamesa.bujiaprojectmusic.com/escucha.json';

/** Todas las sesiones publicadas (y canceladas), de la más nueva a la más vieja: para /escucha. */
export const SESIONES_URL = new URL('sesiones.json', ESCUCHA_URL).href;

/** Qué suena ahora en el taller, sin caché: lo relee el cinturón cada 15 s si el canal en vivo no se puede. */
export const AHORA_URL = new URL('ahora.json', ESCUCHA_URL).href;
/** El canal en vivo (Server-Sent Events): manda `ahora` en cuanto cambia. */
export const EVENTOS_URL = new URL('eventos', ESCUCHA_URL).href;

/** Versión del contrato que este sitio entiende. */
export const ESCUCHA_VERSION = 1;
