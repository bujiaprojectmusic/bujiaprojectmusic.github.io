# La Jirafa Elektrika — base Astro

Base para migrar el fanzine de Ghost a un sitio estático con **Astro + MDX**,
desplegado en **GitHub Pages**. Reemplaza:

| Ghost | Astro |
|---|---|
| Posts + tag `#fanzine` | `src/content/posts/*.mdx` con `fanzine: true` |
| Snippets (portada, índice, section title...) | Componentes en `src/components/*.astro` |
| Code Injection (print system) | `src/styles/print.css` |
| Theme settings (colores) | `src/config/site.ts` |
| Newsletter / comentarios / member area | **no migrados** (no los usabas) |

## Cómo levantar en local (Docker, sin build)

```bash
docker compose up
```

Esto levanta un contenedor con la imagen oficial `node:20-alpine`, monta el
repo como volumen, corre `npm install` (solo si falta `node_modules`) y
levanta `astro dev` en modo watch — no hay `Dockerfile` ni build de imagen.
El sitio queda en **http://localhost:4321**.

Para parar: `docker compose down`. El `node_modules` vive en un volumen
Docker aparte (`node_modules`), así que no se reinstala cada vez que subís
el contenedor, y no te pisa el bind mount del código.

Si preferís correr sin Docker: `npm install && npm run dev`.

## Piezas y volúmenes (pipeline editorial, issue #13)

Desde el #13 el contenido del fanzine se separa en **piezas** y
**volúmenes**:

- Una **pieza** es una colaboración: `src/content/piezas/<AAAA-MM-slug>/index.mdx`
  con frontmatter validado (`titulo`, `seccion`, `autor`, `credito`,
  `licencia`, `consentimiento_ref`, `paginas`, `fotos`…) y el cuerpo
  marcado por páginas relativas `<Pagina n={1}>` … `<Pagina n={paginas}>`.
  Las fotos van como masters de 2400 px en `src/assets/piezas/<AAAA-MM-slug>/`
  y se declaran en `fotos` (con `alt`, `pie`, `credito`,
  `personas_identificables`); en el cuerpo se intercalan entre los párrafos
  con `<Foto foto="/piezas/<AAAA-MM-slug>/x.jpg" ancho="completo|columna|mitad" />`
  (el impreso respeta el orden del MDX; dos `mitad` seguidas van lado a lado)
  y se destacan con `<FotoCita foto="…" cita="…" autor="…" />` (foto a página
  completa con una frase encima: a sangre si da ≥ 150 ppi, si no con margen).
  La forma vieja `<Foto n={1} estilo="side|polaroid|vieja|xerox" />` sigue
  valiendo. Sin datos de contacto:
  `consentimiento_ref` es una referencia interna y rechaza correos y
  teléfonos; una clave desconocida rompe el build.
- Un **volumen** es `src/content/volumenes/vol-NN.yml`: `numero`, `titulo`,
  `fecha`, `publishDate`, `colorScheme`, `portada`, y `piezas` en orden con
  la página **final** donde empieza cada una (`desde`). Portada = 1, índice
  = 2 (generado), piezas desde la 3, Fin = N-1, contraportada = N; N se
  calcula (múltiplo de 4). Los huecos se rellenan con páginas diseñadas
  (`colabora | notas | taller`, aviso en el build): en el impreso salen
  diseñadas y en la web no se ven, salvo que se declaren en el yml con
  `{ relleno: notas, desde: 8 }` (entonces también se muestran en
  pantalla); traslapes y piezas `draft` son error.
  `paginas_minimo: 16` rellena hasta ahí aunque sobren páginas.
  `sin_listar: true` publica `/fanzine/vol-NN` sin listarlo: `noindex` (sin
  franja de prueba), fuera de `/fanzine`, `/volumenes` y el sitemap, y sin la
  tarjeta de descarga de PDF; `scripts/check-dist-volumenes.mjs` lo verifica.
  `mostrar_credito_mascota: false` apaga sólo el crédito de la mascota / arte
  de la casa (issue #37); `portada.completa: true` usa la imagen como portada
  entera (sin velo ni título encima). En el cuerpo, `<Foto n={1}
  estilo="galeria" hasta={2} />` pone varias fotos en rejilla (dos por página);
  ver `COMPONENTES_MDX.md` § 2c para `Foto` y `FotoCita`.

**Índice `/fanzine`** (issue #40): un puesto de revistas con las portadas
de los volúmenes públicos (`portada.imagen` del yml, o `cover` del MDX), del
más reciente al más antiguo, cada una con su sticker "Vol. XX" y enlazada a
su volumen (`src/components/PuestoRevistas.astro`). Los de `prueba`,
`sin_listar` o `draft` no salen. El texto de presentación, el lema y el
mensaje del estado vacío (cuando no hay ningún volumen público) se editan en
`src/content/pages/fanzine-indice.mdx`, sin tocar la página.

**Agregar una pieza**: copiá `src/content/piezas/_plantilla.mdx` a
`src/content/piezas/<AAAA-MM-slug>/index.mdx`, llená el frontmatter, poné
las fotos en `src/assets/piezas/<AAAA-MM-slug>/`, escribí el cuerpo en
`<Pagina>` con props literales (nada de expresiones JS: el impreso las
exporta) y dejá `draft: true` hasta que esté aprobada. `npm run
test:content` valida esquemas y composición sin compilar el sitio.

**Armar un volumen**: copiá `src/content/volumenes/_plantilla.yml` a
`vol-NN.yml`, listá las piezas con su `desde` y `draft: false` en las
piezas. `npm run build` compone `/fanzine/vol-NN` (y
`scripts/check-dist-volumenes.mjs` revisa sobre el HTML que los pliegos,
el índice, los créditos y las fotos estén bien); `npm run print` saca
los PDF del mismo yml. `volumen-01.mdx` quedó como legado (`legado: true`):
`/fanzine/vol-01` sale de `vol-01.yml` y `/blog/volumen-01` sigue
redirigiendo.

## Escribir un volumen nuevo (modelo viejo: un MDX con pliegos)

Este modelo sigue valiendo para fixtures como `vol-00`; para contenido
real usá piezas + volúmenes (arriba).

Copiá `src/content/posts/volumen-01.mdx` como punto de partida. El
frontmatter define metadata (`volume`, `date`, `colorScheme`, `tags`...) y
el cuerpo son **16 pliegos** (`<Pliego n={1}>` … `<Pliego n={16}>`), uno
por página de media carta, con este mapa fijo (el mismo del impreso):

| n | tipo | qué va |
|---|---|---|
| 1 | `portada` | `<Portada volume title subtitle image />` |
| 2 | `indice` | `<Indice items={[{ page: "03", title: "…" }, …]} />` — los `page` son los `n` de los pliegos y linkean a `#pagina-N` |
| 3–14 | `normal` (o `relleno` mientras no haya contenido) | texto Markdown, `<SectionTitle>`, `<Columnas>`, `<Polaroid>`, los componentes de `COMPONENTES_MDX.md`… |
| 15 | `fin` | página de Fin (créditos, próximo número) |
| 16 | `contraportada` | `<Contraportada texto="" />` |

```mdx
import Pliego from '../../components/fanzine/Pliego.astro';

<Pliego n={3} scheme="acido">
  <SectionTitle scheme="acido">Editorial</SectionTitle>

  Texto normal en Markdown…
</Pliego>

<Pliego n={7} tipo="relleno" />   {/* placeholder TODO hasta tener contenido */}
```

Cómo se ve: **en la web es una página con scroll vertical continuo**,
una sola columna, con los componentes punk apilados (portada, índice,
piezas, fin, contraportada). No hay doble página ni pasar de página en
pantalla; los `<Pliego tipo="relleno">` (páginas en blanco del
cuadernillo) no se muestran. El índice apunta a `#pagina-N` y hay un
atajo fijo "↑ Inicio / ≡ Índice". **Las páginas existen sólo al
imprimir** (`@media print`: cada `<Pliego>` es una hoja, portada sola,
N páginas con N ≥ 16 y múltiplo de 4). El volumen se sirve en **`/fanzine/vol-NN`** (dos dígitos,
sale del `volume` del frontmatter, no del nombre del archivo ni del
título; `volume` es obligatorio con `fanzine: true`). Las URLs viejas
(`/blog/<archivo>`, `/fanzine/<archivo>`) se generan como redirección
(meta refresh + canonical) y quedan fuera del sitemap. Nada del fanzine
se sirve bajo `/blog/`. Layout propio: `src/layouts/FanzineLayout.astro`.

`npm run build` corre antes `scripts/check-volumes.mjs`, que **falla si un
volumen no tiene N `<Pliego>` con N ≥ 16 y múltiplo de 4, `n` del 1 al N
en orden y sin repetir, y portada/índice/fin/contraportada en las páginas
1, 2, N-1 y N** (también se puede correr solo: `npm run check:volumes`).

### Volumen 00 de prueba (`src/content/posts/vol-00/`)

`/fanzine/vol-00` es un volumen de **20 páginas con contenido ficticio**
que sirve de fixture para probar todo el sistema (pliegos, componentes,
videos con fachada, presupuesto de datos, y más adelante el PDF de Typst).
Tiene `prueba: true` en el frontmatter: eso lo saca del sitemap, del menú y
del archivo `/fanzine`, le pone `noindex,nofollow`, muestra la franja
"EDICIÓN DE PRUEBA" arriba de la página web y, al imprimir, la marca en el
pie de cada página. Todo lo suyo
vive en dos carpetas: `src/content/posts/vol-00/` (el MDX) y
`src/assets/fanzine/vol-00/` (fotos, mascota y `CREDITOS.md`).

- **Apagarlo**: `draft: true` en `src/content/posts/vol-00/index.mdx`
  (deja de generarse).
- **Borrarlo**: borrar esas dos carpetas. Nada más lo referencia.

Componentes disponibles dentro de un pliego:

- `<Portada volume={} title="" subtitle="" image="" />`
- `<Indice items={[{page, title}, ...]} />`
- `<SectionTitle scheme="rosa|acido|azul|negro">...</SectionTitle>`
- `<Columnas n={2|3}>...</Columnas>`
- `<Polaroid src="" alt="" caption="" tilt={-4} />`
- `<Contraportada texto="" />`

`pageBreak` en `<SectionTitle>` ya no hace falta adentro de un pliego (la
página la define el pliego); sigue existiendo para posts sin pliegos. Mete
el salto de página como `<div>`
standalone *antes* del título (nunca en el título mismo — el `clip-path`
del sticker rompe con `break-before` aplicado directo, como ya habías
aprendido en Ghost).

Posts que **no** son de fanzine (`fanzine: false`, el default) usan el
header estándar con título + imagen destacada, igual que un post normal
de Ghost sin el tag `#fanzine`.

## El impreso (Typst)

El fanzine en papel se genera con **Typst** (versión fijada en
`print/TYPST_VERSION`), no con el navegador. Todas las medidas (media carta
396 × 612 pt, sangrado, márgenes, folio, tamaños de letra, páginas múltiplo
de 4) viven en **`print/reglas.json`** y están documentadas, con la hoja de
prueba de impresión y el checklist físico, en
[`docs/IMPRESO.md`](docs/IMPRESO.md). Comandos: `npm run print:install`,
`npm run print` (los dos PDF de cada volumen: pantalla e imprenta, con
chequeos de desborde, índice, ppi, fuentes y QR), `npm run print:test`
(fixtures), `npm run print:prueba` / `print:verify` (hoja de prueba) y
`npm run print:check` (reglas vs docs). Los PDF se generan en CI
(artifacts `fanzine-pdfs` e `impreso-prueba`), se copian a
`dist/fanzine/<slug>/` y no se commitean; en `/fanzine/vol-NN`, debajo
de la portada, va la tarjeta "Llévatelo: este volumen en PDF"
(`DescargaPdf.astro`): "Para leer" (pantalla), "Para imprimir en casa"
(**cuadernillo en carta** a color, a doble cara y engrapar) y, como ligas
chicas, el cuadernillo xerox, la versión xerox página por página, el PDF
de imprenta y "Cómo imprimir", más los pasos para engrapar. Si una pieza
no cabe en su página, el build falla y dice cuál: el texto nunca se achica.
En `/fanzine/colabora` están el **manifiesto** y los **principios y
acuerdo de colaboración editorial** (textos en
`src/content/pages/fanzine-manifiesto.mdx` y `fanzine-acuerdo.mdx`,
ligados desde el header y el footer del fanzine).

## Componentes punk, texturas y assets de marca (issue #7)

Portada (parche, sello de volumen, mascota, título balanceado), Índice,
Polaroid y PhotoOld con cinta, Contraportada con créditos, Columnas (1 en
móvil, 2/3 en desktop, máximo 2 al imprimir), stickers y cintas
(`src/components/fanzine/{Sticker,Cinta,Parche}.astro`) y texturas sólo CSS/SVG
(`src/styles/fanzine-textures.css`: `.tx-grain`, `.tx-halftone`,
`.tx-duotone`, `.fz-anim`). Los SVG de marca van en `src/assets/fanzine/`;
mientras falten, salen placeholders marcados TODO y el build no se rompe. Se
ven todos en `/fanzine/muestra` (noindex, fuera del sitemap). Detalle en
[`COMPONENTES_MDX.md`](COMPONENTES_MDX.md).

## Catálogo de componentes: registro, `/fanzine/kit` y `jirafa-kit.pdf` (issue #17)

- **Registro único:** `src/components/fanzine/registro.json` (49 + entradas:
  inventario completo + propuestos). Regla: nada entra a un volumen sin
  estar `aprobado` con sus dos versiones (web + Typst); `soloWeb` se omite
  del impreso con aviso. El export (`npm run print`) falla nombrando
  pieza, línea y componente si una pieza usa uno que no está, está
  `propuesto` o no tiene gemelo.
- **`/fanzine/kit`** (noindex, fuera del sitemap): cada componente
  aprobado en rosa / xerox / overol, props, MDX copiable y miniatura Typst.
  `/fanzine/kit/fachadas` es el fixture de las fachadas de video.
- **`npm run print:kit`:** `print/build/kit/jirafa-kit.pdf` y
  `jirafa-kit-bn.pdf` (una página por componente) + miniaturas PNG;
  `copy-dist.mjs` los publica en `dist/fanzine/kit/`. Artifact `fanzine-kit`.
- **`npm run check:componentes`:** CSS ≤ 1.5 KB gzip y SVG ≤ 2 KB gzip por
  componente, sin raster. **`npm run test:web`:** fachadas con Playwright
  (0 peticiones a YouTube/Spotify/Bandcamp antes del clic).
- **Fachadas:** `VideoOldTV`, `VideoCinema` y `Playlist` (youtube | spotify
  | bandcamp) no meten iframe hasta el clic; sin JS son enlaces. Script
  compartido ≤ 1 KB gzip, sólo en páginas con video.
- **Vol. 01 (parte b):** `CintaCanela`, `SelloGoma`, `TituloRescate` y
  `CollageXerox` (`src/components/fanzine/`, gemelos en
  `print/lib/componentes/punk.typ`); 5–8 siguen `propuesto`.
- **Componente nuevo:** Redacción propone 2–3 por volumen en el PR del
  volumen, Ricardo aprueba en la puerta 2, se abre un issue con la
  plantilla `componente-punk` y entra al registro. Detalle en
  `COMPONENTES_MDX.md` § 9.

## Mandar colaboraciones: `/fanzine/colabora/enviar` (issue #12)

La puerta de entrada para colaboradores: intro, "Cómo enviar", tabla de
campos, plantilla para copiar, permisos de publicación y el botón **"Mandar
mi colaboración"** (un `mailto:` a `bujiaprojectmusic+fanzine@gmail.com` con
asunto y cuerpo ya puestos). El asunto, la plantilla, los campos y el texto
de permisos viven en **un solo lugar**, `src/config/colabora.ts` (copia fiel
del issue #12 / doc "Plantilla para colaboradores"): de ahí salen el `<pre>`
y el `mailto:` (`mailtoColabora()`, `encodeURIComponent` y `%0D%0A`). El
correo y el **interruptor de publicación** están en `src/config/site.ts`
(`fanzine.colabora`):

- `publicada: false` (default, mientras el texto de permisos está en
  revisión legal): la página se genera pero con `noindex`, fuera del
  sitemap, sin enlaces desde el sitio y con el aviso "Borrador – pendiente
  de revisión legal".
- `publicada: true`: se indexa, entra al sitemap, se enlaza desde `/fanzine`
  y `/fanzine/colabora` y desaparece el aviso.

El único dato de contacto que se publica ahí es ese correo. El botón
"Copiar plantilla" usa < 1 KB de JS inline y sin JS no aparece (la plantilla
se copia del `<pre>`). Tests: `npm run test:content`
(`tests/content/colabora.test.mjs`). El manifiesto y el acuerdo de
colaboración siguen en `/fanzine/colabora`.

## QA del fanzine: `npm run qa:fanzine` (issue #14)

Un solo comando, sobre `dist/` (`npm run build`) y `print/build/`
(`npm run print`), que corre en CI en cada PR y en `main` (job `build` de
`deploy.yml`) y escribe la tabla por chequeo en el *Job summary* y el informe
completo en `qa-fanzine-report/` (artifact del mismo nombre):

| Chequeo | Qué revisa | Falla / avisa |
|---|---|---|
| Enlaces y anclas | todo `href`/`src` interno resuelve a un archivo de `dist/`; toda `#ancla` existe en la página destino | internos y anclas fallan; externos (HEAD/GET con reintentos) sólo avisan |
| Índice ↔ pliegos | cada entrada del índice apunta a un pliego que existe (y no es relleno), el número impreso coincide con su posición, el título coincide con `titulo — autor` de la pieza, ninguna pieza del yml falta; `/volumenes` y `/fanzine` enlazan cada volumen publicado | falla |
| Metadatos y créditos | cada pieza muestra su `credito`; cada `<img>` de `/fanzine/**` tiene `alt` (vacío sólo si `aria-hidden="true"`/`role="presentation"`, lo pone `OptimizedImage`); cada foto pintada lleva "Foto: crédito"; portada con imagen lleva crédito; `licencia` y `consentimiento_ref` | falla |
| Privacidad | correos y teléfonos MX en `src/content/piezas/**`, `src/content/volumenes/**`, `dist/fanzine/**` (texto, `mailto:`, `tel:`), `print/build/**/volumen.json` y el texto de los PDF (`pdftotext`); el log enmascara el dato (`pe***@***.com`) | falla |
| Accesibilidad (axe) | `/fanzine`, `/fanzine/colabora`, `/volumenes` y cada volumen a 390 y 1280 px | `serious`/`critical` fallan; `moderate`/`minor` avisan |
| Impreso | desbordes, tamaño mínimo de letra, páginas (múltiplo de 4, ≥ 16), ppi (aviso < 300, error < 150) y gemelos Typst desde `print/build/manifest.json`, más `print:check` | falla (sin manifest: aviso en local, error en CI) |

Excepciones: `.github/qa/enlaces-ignorar.txt` (externos que no se prueban,
una URL o prefijo con `*` por línea) y `.github/qa/privacidad-permitidos.txt`
(`<valor> <ámbito>`: el correo de colaboración sólo en `/fanzine/colabora`,
el contacto público del taller en todos lados). Opciones:
`--sin-externos`, `--sin-axe`, `--sin-impreso`, `--dist`, `--contenido`,
`--impreso`, `--salida`. Mensajes en español con archivo y línea o selector.
`npm run qa:test` corre las pruebas negativas (`tests/qa/`, fixtures en
`tests/qa/fixtures/`, fuera de `src/`): cada chequeo falla cuando debe.

## La venta: BujíaOps es el CMS (`/venta`)

Lo que el taller tiene en venta **no se escribe en este repo**. Se captura en
BujíaOps (*Ajustes → Página del taller → Venta de garage*) y este sitio lo
pinta con su propio estilo en `/venta` y `/venta/<artículo>`.

- **De dónde sale:** `https://bujiapm.bujiops.app/venta.json` (contrato
  `venta.json` v1 de BujíaOps: sólo lectura, sin llave, sólo artículos
  disponibles). La dirección vive en un solo lugar:
  [`scripts/venta/venta.mjs`](scripts/venta/venta.mjs).
- **Se lee al compilar** ([`src/lib/venta.ts`](src/lib/venta.ts)): las páginas
  salen estáticas, con las fotos bajadas y optimizadas (AVIF/WebP, servidas
  desde este dominio) y con su **tarjeta para compartir** — un JPG de 1200×630
  por artículo en `/venta/<slug>/og.jpg` con la foto, el nombre y el precio
  ([`src/lib/ventaOg.ts`](src/lib/ventaOg.ts)). WhatsApp y Facebook no ejecutan
  JavaScript: por eso la vista previa tiene que venir en el HTML.
- **Se mantiene al día de dos maneras:**
  1. En el navegador, [`VentaAlDia.astro`](src/components/taller/VentaAlDia.astro)
     vuelve a leer `venta.json`: quita lo vendido, agrega lo nuevo (con liga a
     su página en BujíaOps) y marca **Vendido** el detalle de lo que ya no está.
  2. [`.github/workflows/venta.yml`](.github/workflows/venta.yml) revisa cada
     media hora si la venta cambió (compara su huella con
     `/venta/huella.txt`) y, sólo si cambió, dispara el deploy. Para no
     esperar: *Actions → Venta y servicios al día → Run workflow*.
- **El botón «Me interesa por WhatsApp»** le escribe al taller, o al dueño si
  el artículo es de un tercero (misma regla que la página del taller en
  BujíaOps), con el nombre del artículo y su liga ya escritos.
- **En la home:** la sección «En venta» (clave `'venta'` en
  `taller.homeSections`) enseña los primeros artículos; sin nada en venta no
  se pinta.
- **Textos y color** de la sección: `taller.venta` en
  [`src/config/site.ts`](src/config/site.ts).
- **Si BujíaOps no contesta al compilar**, el build de CI falla en vez de
  publicar el sitio sin la venta (eso borraría páginas ya compartidas); se
  vuelve a correr. En local sólo avisa y sigue con la venta vacía. `404` no es
  falla: quiere decir que la página del taller está en borrador, y la venta
  sale vacía.
- **Sin red o para pruebas:** `VENTA_JSON=tests/fixtures/venta.json npm run dev`.
- **Pruebas:** `npm run test:content` (contrato, precios, WhatsApp, huella) y
  `npm run test:web` (vista previa para compartir y puesta al día, sobre `dist/`).

## Sesiones de escucha: tornamesa (home y /escucha)

Las tardes de vinilos del taller **no se escriben en este repo ni se
compilan**. Viven en [tornamesa](https://github.com/richartl/tornamesa), un
servicio aparte del sitio y de BujíaOps, y la home las enseña en la sección
«Sesión de escucha» (clave `'escucha'` en `taller.homeSections`, debajo del
hero).

- **De dónde sale:** `https://tornamesa.bujiaprojectmusic.com/escucha.json`
  (contrato `escucha.json` v1: sólo lectura, sin llave; trae la próxima sesión
  publicada —o la que está sonando— y la anterior, con el programa **por
  lados**, duración, carátulas y ligas). La dirección vive en un solo lugar:
  [`scripts/escucha/escucha.mjs`](scripts/escucha/escucha.mjs).
- **Se lee en el navegador, no al compilar**
  ([`EscuchaSection.astro`](src/components/taller/EscuchaSection.astro)): el
  HTML trae el esqueleto oculto y el script lo llena al cargar. Publicar o
  cambiar una sesión en tornamesa se ve aquí al momento, **sin deploy**. Sin
  JavaScript, sin red, con otra versión del contrato o sin sesión por venir,
  la sección no existe (`taller.escucha.home.conSoloAnterior` la deja salir
  sólo con «la vez pasada»).
- **Qué enseña:** «Hoy» / «Mañana» / «En N días» con el reloj del visitante,
  fecha y horario, título y nota, las carátulas con su lado y **a qué hora
  empieza y termina cada una**, la duración total (con `≈` si algún lado es
  estimado), el cupo, «Aviso que voy» (WhatsApp del taller con el mensaje ya
  escrito) y «Agregar al calendario» (`.ics` de tornamesa). Debajo, la sesión
  anterior compacta.
- **Sonando ahora:** mientras la sesión está en curso, arriba del programa va
  el disco que toca en este momento (por el reloj del visitante y las horas
  del JSON), con lo que sigue; entre lados, «Cambio de disco». El día de la
  sesión se pone al día cada medio minuto sin recargar, y cada cinco vuelve a
  leer el JSON por si cambió el programa.
- **Lo que llega del JSON entra como texto**, y las carátulas y ligas sólo se
  aceptan si son `https` del mismo servidor que `escucha.json`.
- **Textos y color** de la sección: `taller.escucha` en
  [`src/config/site.ts`](src/config/site.ts).
- **Pruebas:** `npm run test:web` simula `escucha.json` con
  [`tests/fixtures/escucha.json`](tests/fixtures/escucha.json) (copia de
  `contrato/escucha.ejemplo.json` del repo tornamesa; si el contrato cambia,
  se copia de nuevo) y revisa la sección sobre `dist/` con el reloj congelado.

**Lo que de verdad suena manda.** `escucha.json` trae `ahora` (qué suena en el
taller en este momento) y, por sesión, `reproduccion` (lo que apretaron en
tornamesa: reproducir, siguiente lado, pausa, terminar). Con eso la sección
de la home se porta como un widget:

- Si hay `reproduccion`, el badge dice «Reproducción en curso» o «En pausa» y
  «Sonando ahora» enseña el lado que dice tornamesa, no el que tocaría por el
  reloj (el horario del programa ya viene recalculado desde las horas reales).
- El día de la sesión, o mientras algo suena, la página vuelve a leer el JSON
  cada medio minuto y sólo repinta si algo cambió. Nada de esto despliega el
  sitio.

**El cinturón «Reproduciendo ahora»** (`src/components/taller/Cinturon.astro`,
en `TallerLayout`, o sea en todas las páginas): una franja debajo del header
con portada, artista y álbum, sin lados, mientras en el taller haya un disco
puesto («puse tal vinilo» desde tornamesa). La página abre el **canal en
vivo** de tornamesa (`/eventos`, Server-Sent Events) y pinta `ahora` en
cuanto llega; si el canal no se puede, relee `ahora.json` cada 15 s. Cuando
tornamesa lo quita (a mano, o 10 minutos después de la duración del disco),
el cinturón desaparece al momento. Sin nada puesto no existe. Pruebas:
`tests/web/cinturon.test.mjs`.

**`/escucha`** (`src/pages/escucha.astro`, en el menú como «Escucha») lleva
arriba la misma sección que la home y abajo `EscuchaLista.astro`: todas las
sesiones publicadas y canceladas de `sesiones.json`, cada una con su programa
como lista (hora en que empieza cada lado, carátula, artista, disco, lado,
minutos), estado («Próxima», «Hoy», «Reproducción en curso», «Ya sonó»,
«Cancelada») y liga al calendario para las que vienen. Pruebas:
`tests/web/escucha-pagina.test.mjs`.


## Servicios (desde BujíaOps)

Los servicios del taller **tampoco se escriben en este repo**: ya no hay
`.mdx` de `category: 'servicio'` en `src/content/catalog/` (su texto anterior
quedó en [`docs/servicios-contenido-anterior.md`](docs/servicios-contenido-anterior.md)
para pasarlo a BujíaOps). Se capturan en BujíaOps (*Ajustes → Página del
taller → Servicios*) y el sitio los pinta con su propio estilo.

- **De dónde sale:** `GET /servicios.json` del mismo servidor que `venta.json`
  (contrato `servicios.json` v1: público, sólo lectura, sin llave; `404` =
  página del taller sin publicar). La dirección se deriva de `VENTA_URL` en
  [`scripts/servicios/servicios.mjs`](scripts/servicios/servicios.mjs), que
  también calcula la huella.
- **Se lee al compilar** ([`src/lib/servicios.ts`](src/lib/servicios.ts)): las
  páginas salen estáticas, con las fotos bajadas y optimizadas (AVIF/WebP,
  servidas desde este dominio; el sitio no depende de BujíaOps para
  enseñarlas). Dónde se ven: `/servicios` (todos), `/catalogo` (servicios y,
  si algún día hay, productos), la sección «Nuestros servicios» de la home y
  `/catalogo/<slug>` (descripción, «Incluye», «Cuánto tarda» y todas las fotos).
- **Precio:** «Desde $500» (el `min`); si `min` = `max`, «$500 MXN»; sin
  precio en BujíaOps, no se enseña ninguno. **Orden:** el del JSON.
- **Las cuatro direcciones de siempre** (`/catalogo/servicio-express`,
  `ajuste-basico`, `ajuste-completo`, `ajuste-premium`) siguen existiendo
  mientras BujíaOps publique los servicios con esos mismos slugs. Si falta
  alguno, el build imprime un `AVISO` (no falla) y esa dirección queda en 404.
- **Un slug que cambió, redirige.** En BujíaOps de producción el servicio
  express se llama `ajuste-express`, así que `/catalogo/servicio-express`
  redirige a `/catalogo/ajuste-express`. GitHub Pages no tiene redirecciones de
  servidor: cada una es una página estática con `<meta http-equiv="refresh">`
  y `<link rel="canonical">` (lo que genera `Astro.redirect` en el build, igual
  que las URLs viejas del fanzine), fuera del sitemap. Se declaran en
  `REDIRECCIONES_DE_SLUG` ([`src/lib/redirecciones.ts`](src/lib/redirecciones.ts)):
  una línea por redirección. Sólo se genera si el destino existe y la
  dirección anterior no es hoy un servicio real; si no, no hay redirección (y
  el `AVISO` de arriba vuelve a avisar).
- **Se mantiene al día** con el mismo workflow de la venta
  ([`venta.yml`](.github/workflows/venta.yml), «Venta y servicios al día»):
  cada media hora compara la huella viva con `/servicios/huella.txt` y, si
  cualquiera (venta, servicios o datos del taller) cambió, dispara **un** deploy. No
  hay JavaScript en el navegador que vuelva a leer los servicios: un cambio
  se ve cuando termina el deploy.
- **Si BujíaOps no contesta al compilar** (o no trae ningún servicio), el
  build de CI falla en vez de publicar el sitio sin servicios; se vuelve a
  correr. En local sólo avisa y sigue con la lista vacía. Para vaciarlos a
  propósito en CI: `SERVICIOS_PERMITIR_VACIO=1`.
- **Sin red o para pruebas:**
  `SERVICIOS_JSON=tests/fixtures/servicios.json npm run dev` (las fotos del
  fixture apuntan a `media.bujiops.app`: sin acceso a ese servidor el build
  no puede bajarlas; usa un JSON con `images: []`).
- **Pruebas:** `npm run test:content` (contrato, precios, huella, falla en CI)
  y `npm run test:web` (páginas y fotos sobre `dist/`).

## Datos del taller (desde BujíaOps)

El **horario, la ubicación, el contacto y el equipo** tampoco se escriben sólo
en este repo: se capturan en BujíaOps (*Ajustes → Página del taller*) y salen
por `GET /taller.json` (contrato `taller.json` v1, spec 097 de BujíaOps:
público, sólo lectura, sin llave; `404` = página del taller sin publicar). La
dirección se deriva de `VENTA_URL` en
[`scripts/taller/taller.mjs`](scripts/taller/taller.mjs), que también calcula la
huella. Se lee **al compilar** ([`src/lib/taller.ts`](src/lib/taller.ts)); la
mezcla con el respaldo está en [`src/lib/tallerDatos.ts`](src/lib/tallerDatos.ts).

| Dato | De dónde | Dónde se ve |
|---|---|---|
| Horario (`branches[0].hours.week`) | BujíaOps; días consecutivos iguales se juntan («Lunes a jueves») | footer de todas las páginas del taller, «Dónde estamos» en `/nosotros`, pie del fanzine (`BaseLayout`), JSON-LD |
| Dirección y mapa (`branches[0].address`, `location`) | BujíaOps; el mapa busca por coordenadas si las hay, si no por la dirección | footer, «Dónde estamos», JSON-LD (`streetAddress`, `geo`, `hasMap`) |
| WhatsApp, correo (`contact`) | BujíaOps; el WhatsApp se vuelve `https://wa.me/<número>` | footer, «Dónde estamos», íconos de redes del header y «Síguenos», botón «Me interesa por WhatsApp» de `/venta/<artículo>`, JSON-LD |
| Teléfono de llamadas (`contact.callPhone`, o el de la sucursal) | BujíaOps | sólo el `telephone` del JSON-LD |
| Días especiales (`branches[0].hours.upcoming`: festivos y días con otro horario, con su motivo) | BujíaOps (*Ajustes → Sucursales → Días especiales*); sin respaldo a mano | banda bajo el header (faltan 7 días o menos), «Días que no estaremos» en `/nosotros` (todos), renglones del pie (14 días) |
| Equipo (`team`) | BujíaOps; fotos por `astro:assets` como las de servicios | componente [`Equipo.astro`](src/components/taller/Equipo.astro), **todavía no puesto en ninguna página** (hoy el sitio no muestra equipo): `<Equipo />` en un MDX |

- **Regla de respaldo:** lo que BujíaOps no trae —una sección en `null` (el
  taller la ocultó), vacía, o un dato ilegible (teléfono de menos de 10 dígitos,
  correo sin `@`, un día abierto sin horas)— el sitio **lo conserva como está
  escrito a mano en [`src/data/taller.ts`](src/data/taller.ts)**: nunca se queda
  una página sin horario o sin teléfono. Es dato por dato (el horario puede venir
  de BujíaOps y el correo del respaldo). El log del build lo dice:
  `[taller] BujíaOps: direccion=bujiaops … email=respaldo`. El **equipo** es la
  excepción: no hay equipo escrito a mano, así que sin equipo en BujíaOps no se
  pinta nada.
- **Sólo se usan estas cuatro cosas.** Quiénes somos, preguntas y galería del
  JSON no se leen, y no entran a la huella. Con varias sucursales sólo se usa la
  primera (el sitio tiene un local).
- **Días especiales (spec 105):** el HTML lleva todos con su fecha y **la
  ventana se decide en el navegador**, con el hoy del visitante y sin red
  ([`festivosScript.ts`](src/components/taller/festivosScript.ts)): lo pasado
  desaparece aunque no se haya recompilado. La banda se puede cerrar (se
  recuerda por fecha). Sin JavaScript se ve la lista completa y no la banda. Un
  día ilegible (fecha que no existe, abierto sin horas) se descarta solo.
- **Sigue a mano, a propósito:** redes sociales (Facebook, Instagram), el
  bloque de contraportada y los rellenos del **fanzine** (`DatosTaller`,
  `Relleno`, `vol-00`), porque tienen gemelo Typst que lee `src/data/taller.ts`
  (`npm run print`) y un volumen impreso no debe cambiar solo.
- **Se mantiene al día** con el mismo workflow
  ([`venta.yml`](.github/workflows/venta.yml)): compara la huella viva con
  `/taller/huella.txt` y republica si difieren. Un `404` de BujíaOps no
  republica (todo está en el respaldo).
- **Si BujíaOps no contesta al compilar** (red, 5xx, otra versión del contrato),
  el build de CI **falla**; en local sólo avisa y sigue con lo escrito a mano. Un
  `404` no es falla: todo cae al respaldo.
- **Sin red o para pruebas:**
  `TALLER_JSON=tests/fixtures/taller.json npm run dev` (la foto de Ricardo en el
  fixture apunta a `media.bujiops.app`: sin acceso a ese servidor, sólo
  fallaría el build si `<Equipo />` estuviera en una página).
- **Pruebas:** `npm run test:content` (contrato, horario, mapa, respaldo,
  huella, falla en CI) y `npm run test:web` (footer, «Dónde estamos», JSON-LD y
  la redirección de `servicio-express` sobre `dist/`).

## Presupuesto de datos (issue #8)

El fanzine tiene que ser vistoso pero ligero. Los límites viven **sólo en
[`budget.json`](budget.json)** (móvil 390×844, caché vacía, bytes
transferidos comprimidos): primera vista ≤ 300 KB, HTML ≤ 30 KB, CSS ≤ 25 KB,
fuentes ≤ 60 KB, JS ≤ 5 KB y página/volumen completo (scroll hasta el final)
≤ 3 MB. Los PDF descargables no cuentan. `npm run check:budget` sirve `dist/`
con gzip (como GitHub Pages), mide cada página con Chromium (Playwright) y
escribe una tabla por página con las 6 métricas, los recursos más pesados y
las peticiones a terceros. `/fanzine` y cada `/fanzine/vol-NN` **tumban el
CI** si rebasan; `/`, `/nosotros` y `/archive/primera-skatelecaster` sólo
avisan. Corre en `.github/workflows/deploy.yml` en cada PR y en `main`, con
el resumen en el *Job summary*. En local:

```sh
npm run build
npx playwright install chromium   # una vez
npm run check:budget              # sirve dist/ y mide
npm run check:budget -- --url http://localhost:4321   # contra npx astro preview (sin gzip)
npm run check:budget -- --paginas /fanzine/vol-00 --json reporte.json --md resumen.md
```

Si no hay `dist/` corré `npm run build` primero (sin Typst también sirve
para medir: el bloque de descarga sólo dice "PDF no disponible").

## Personalización (colores, tipografía, redes)

Todo vive en `src/config/site.ts`:

- `colorSchemes` → los 4 esquemas punk (rosa/ácido/azul/negro) que se
  aplican por sección vía `scheme-*` en las clases.
- `baseTheme` → color de fondo / tinta / acento general del sitio
  (equivalente a `background_color` / `main_color` del `package.json`
  del theme Xoxo).
- `fonts` → tipografía de cuerpo y de titulares (Space Mono por default).
- `social`, `site` → título, tagline, redes.

La **dirección, el horario, el WhatsApp, el correo y la liga al mapa** del
taller se capturan en BujíaOps y el sitio los lee al compilar (ver
[Datos del taller](#datos-del-taller-desde-bujíaops)). `src/data/taller.ts`
sigue siendo el **respaldo**: lo que BujíaOps no trae se queda como está ahí.

Los valores se inyectan como CSS custom properties (`--paper`, `--ink`,
`--accent`, `--font-body`, `--font-head`) desde `BaseLayout.astro`, y los
esquemas de color puntuales viven directamente en `src/styles/tokens.css`.

**Importante:** este scaffold reconstruye el sistema visual a partir de lo
que hay en el zip del theme (colores base, tipografía, layout). El CSS/JS
puntual que armaste directo en **Code Injection de Ghost** (los snippets
exactos de portada/índice, el sticker `clip-path` "Xerox Riot" tal cual lo
ajustaste, el JS de Polaroid) no viene en el zip del theme — si me pasás
ese código lo porteo 1:1 en vez de la aproximación que dejé acá.

## Export a PDF

El botón "Descargar PDF" llama `window.print()`. `src/styles/print.css`
define la página en 5.5in × 8.5in con márgenes cero horizontales,
reactiva las columnas explícitamente para impresión, y hace que portada/
índice/contraportada escapen el margen vertical — mismo sistema que ya
tenías en Code Injection, portado a un archivo CSS normal.

## Deploy a GitHub Pages

1. Creá el repo en GitHub y pusheá este proyecto a `main`.
2. En **Settings → Pages**, poné "Source: GitHub Actions".
3. El workflow `.github/workflows/deploy.yml` hace build y deploy solo con
   cada push a `main`. En los PRs corre el mismo build (sin deploy) y sube
   el sitio como artifact `github-pages-<árbol git>`; al mergear, si `main`
   queda con el mismo árbol (el PR estaba al día), el job `reusar` lo
   encuentra, `build` e `impreso` se saltan y `deploy` publica ese artifact
   en segundos en vez de repetir los ~5 min de build. Si `main` avanzó entre
   el PR y el merge (otro árbol) o el run del PR no terminó en verde, se
   compila de nuevo.
4. Cada PR verifica sólo lo que cambió (job `cambios`):
   - **PDF de los volúmenes y kit**: caché por huella
     (`scripts/print/cache.mjs`). La huella de cada volumen es su
     `volumen.json` exportado más los archivos que nombra (fotos, QR, SVG) y
     el motor del impreso. Sólo se compila el volumen que cambió; los demás
     salen de la caché con los chequeos que ya pasaron. Si cambia el motor
     (Typst, reglas), se compilan todos. Local: `npm run print -- --sin-cache`
     fuerza compilar todo.
   - **Tests de fixtures, hoja de prueba y doble compilación**: sólo si el
     PR toca el motor del impreso.
   - **Presupuesto de datos y tests de fachadas**: sólo si el PR toca la web.
   - **Build de Astro, QA y tests de contenido**: siempre.
   - Cambios sólo en `README.md` o `docs/evidencia/` no corren el workflow.
   Al mergear con reuso, el job `sembrar-cache` lleva la caché del PR a la de
   `main`, para que el siguiente PR tampoco recompile lo que no cambió. `astro.config.mjs` ya calcula `site`/`base`
   automáticamente a partir de `GITHUB_REPOSITORY` — no hay que tocar nada
   a mano, funciona tanto si el repo es `usuario.github.io` (sitio en raíz)
   como si es un repo normal (`usuario/mi-fanzine`, sitio en `/mi-fanzine/`).

## Pendiente / a tu criterio

- Migrar contenido existente de Ghost a `.mdx` (puedo ayudarte a exportar
  vía la Content API de Ghost y convertir a MDX si querés automatizarlo).
- Búsqueda, RSS, sitemap (el integration de `@astrojs/sitemap` ya está
  instalado, solo falta que le pases `site` — ya configurado).
- Newsletter: si en algún momento lo querés retomar fuera de Ghost, se
  puede enganchar un form a Buttondown/Listmonk/etc. — no está armado acá
  porque dijiste que no le sacás valor.
