# Contenido anterior de los servicios (antes de BujíaOps)

Hasta ahora los cuatro servicios del sitio eran archivos `.mdx` en
`src/content/catalog/`. Desde que el sitio los lee de BujíaOps
(*Ajustes → Página del taller → Servicios*, ver README «Servicios (desde
BujíaOps)»), esos archivos se quitaron. Este documento conserva su texto
completo **para copiarlo a BujíaOps**: nombre, precio, descripción,
«Incluye» y «Cuánto tarda».

Notas para pasarlos:

- Los **slugs** deben quedar exactamente como están abajo
  (`servicio-express`, `ajuste-basico`, `ajuste-completo`, `ajuste-premium`):
  son las direcciones `/catalogo/<slug>` que ya se compartieron. Si falta
  alguno, el build lo avisa con un WARNING.
- El **orden** en BujíaOps es el orden del sitio: Express, Básico, Completo,
  Premium (el `order` de cada archivo está indicado).
- BujíaOps maneja **precio mínimo y máximo**: aquí sólo había un precio, así
  que mínimo = máximo (el sitio muestra «$500 MXN»; si quieren «Desde $500»,
  pongan un máximo mayor).
- Las **fotos originales** siguen en `src/assets/img/servicios/` (se
  referenciaban como `/img/servicios/...`); hay que subirlas a BujíaOps.
- El cuerpo conserva los componentes MDX que usaba (`<Note>`, `<Quote>`,
  `<Divider>`): BujíaOps no los soporta; sólo `description`, `includes` y
  `duration` llegan al sitio. Los bloques de aviso y las citas hay que
  decidir si se pasan como texto o se descartan.

---

## Servicio Express

- **Slug:** `servicio-express` (`/catalogo/servicio-express`)
- **Orden:** 1
- **Precio:** $200 MXN
- **Imagen:** `/img/servicios/AjusteExpress.png` (archivo: `src/assets/img/servicios/AjusteExpress.png`)
- **Extracto (tarjeta):** Cambio de cuerdas, limpieza básica y revisión rápida para dejar tu instrumento listo para tocar.

### Cuerpo original (MDX, tal cual)

````mdx
import Note from '../../components/content/Note.astro';
import Quote from '../../components/content/Quote.astro';
import Divider from '../../components/content/Divider.astro';

## Para cuando sólo necesita una manita

El **Servicio Express** es para instrumentos que no necesitan un ajuste
completo, pero sí un cambio de cuerdas, limpieza y una revisión rápida.

También funciona cuando necesitas dejar tu guitarra o bajo listo para
tocar, ensayar o grabar y no requiere correcciones mayores.

<Note variant="warning" title="Las cuerdas van por separado">

El precio del servicio **no incluye las cuerdas**.

Puedes traer las tuyas o preguntarnos por las opciones que tenemos
disponibles en el taller.

</Note>

### Incluye

- Retiro de cuerdas viejas.
- Limpieza básica del instrumento.
- Instalación de cuerdas nuevas.
- Templado de cuerdas.
- Afinación.
- Lubricación de puntos de fricción.
- Revisión rápida del estado general.

<Divider variant="tape" />

## ¿Qué te llevas?

Tu instrumento queda **limpio, encordado, afinado y listo para tocar**.

<Quote>
A veces no necesita cirugía. Nomás necesita cuerdas nuevas y un poco de cariño.
</Quote>

### Tiempo estimado

**20–30 minutos.**

Puede realizarse el mismo día dependiendo de la carga de trabajo del
taller.

<Note variant="tip" title="¿Necesita algo más?">

Si durante la revisión encontramos que tu instrumento necesita corregir
acción, curvatura, octavación u otro problema de ajuste, te lo decimos
antes de hacer cualquier trabajo adicional.

Probablemente te convenga pasar al **Ajuste Básico**.

</Note>
````

---

## Ajuste Básico

- **Slug:** `ajuste-basico` (`/catalogo/ajuste-basico`)
- **Orden:** 2
- **Precio:** $500 MXN
- **Imagen:** `/img/servicios/Ajustebasico.png` (archivo: `src/assets/img/servicios/Ajustebasico.png`)
- **Extracto (tarjeta):** Corrección y mantenimiento para instrumentos que están en buenas condiciones pero necesitan volver a quedar cómodos y afinados.

### Cuerpo original (MDX, tal cual)

````mdx
import Note from '../../components/content/Note.astro';
import Quote from '../../components/content/Quote.astro';
import Divider from '../../components/content/Divider.astro';

## Lo necesario para volver a ponerlo en forma

El **Ajuste Básico** está pensado para instrumentos que están en buenas
condiciones, pero empiezan a presentar pequeños desajustes por uso,
cambios de clima o tiempo sin mantenimiento.

Si la acción cambió, las cuerdas se sienten más altas, algunas notas ya
no afinan correctamente o simplemente sientes diferente tu instrumento,
por aquí podemos empezar.

### Incluye

Todo lo del **Servicio Express**, más:

- Ajuste de curvatura del brazo (alma).
- Ajuste de acción o altura de cuerdas.
- Ajuste del radio de las cuerdas.
- Ajuste de altura de cejuela cuando sea necesario.
- Octavación / quintado.
- Revisión general del instrumento.

<Divider variant="zigzag" />

## ¿Qué buscamos?

No existe una altura de cuerdas perfecta para todo el mundo.

El ajuste depende del instrumento, calibre, afinación y también de
**cómo tocas tú**.

<Quote>
Una guitarra bien ajustada no debería pelear contigo.
</Quote>

El objetivo es que tu instrumento quede **cómodo, estable, afinado y con
buena respuesta en todo el diapasón**.

### Tiempo estimado

**1 día**, dependiendo de la carga de trabajo del taller.

<Note variant="tip" title="Antes de traerlo">

Si utilizas una afinación o calibre de cuerdas específico, cuéntanos.

Drop D, Drop C#, afinaciones abiertas, cuerdas gruesas, cuerdas delgadas...
todo eso afecta el ajuste.

</Note>

<Divider variant="dashed" />

### ¿Básico o Completo?

Si además quieres limpieza e hidratación del diapasón, pulido de trastes,
revisión de electrónica, ajuste de pastillas y una revisión más completa,
te recomendamos el **Ajuste Completo**.
````

---

## Ajuste Completo

- **Slug:** `ajuste-completo` (`/catalogo/ajuste-completo`)
- **Orden:** 3
- **Precio:** $650 MXN
- **Imagen:** `/img/servicios/Ajustecompleto.png` (archivo: `src/assets/img/servicios/Ajustecompleto.png`)
- **Extracto (tarjeta):** Nuestro servicio recomendado: ajuste, limpieza, trastes, electrónica y revisión general del instrumento.

### Cuerpo original (MDX, tal cual)

````mdx
import Note from '../../components/content/Note.astro';
import Quote from '../../components/content/Quote.astro';
import Divider from '../../components/content/Divider.astro';

<Note variant="tip" title="★ EL MÁS RECOMENDADO">

Si no sabes cuál elegir, normalmente **éste es el servicio que recomendamos
para un mantenimiento general** de guitarra o bajo.

</Note>

## El mantenimiento que hacemos a los nuestros

El **Ajuste Completo** es para instrumentos que tienen uso constante o
que llevan varios meses sin recibir mantenimiento.

No sólo buscamos corregir la acción o la afinación. Revisamos el
instrumento como un conjunto para dejarlo cómodo, limpio y funcionando
correctamente.

### Incluye

Todo lo del **Ajuste Básico**, más:

- Ajuste de altura de pastillas.
- Revisión y ajuste de tornillería general.
- Limpieza del instrumento.
- Limpieza e hidratación del diapasón.
- Pulido de trastes.
- Revisión y mantenimiento básico de electrónica.
- Revisión general del estado de los trastes.

<Divider variant="tape" />

## Ajustar no es sólo bajar las cuerdas

Podemos dejar las cuerdas pegadísimas al diapasón, pero si el instrumento
trastea por todos lados, eso no es un buen ajuste.

Revisamos curvatura, acción, radio, cejuela, octavación y trastes buscando
un equilibrio entre **comodidad, estabilidad y la forma en que tú tocas**.

<Quote>
Punk no es igual a descuidado.
</Quote>

## ¿Qué te llevas?

Un instrumento **ajustado, limpio, afinado y listo para volver a tocar**.

También aprovechamos el servicio para detectar desgaste o problemas que
puedan necesitar atención más adelante.

### Tiempo estimado

**1 día**, dependiendo de la carga de trabajo del taller.

<Note variant="note" title="No cambiamos cosas porque sí">

Si durante el servicio encontramos electrónica dañada, trastes que
necesitan trabajo adicional o alguna pieza que deba reemplazarse,
**primero te avisamos**.

Eso no se agrega automáticamente a tu cuenta.

</Note>

<Divider variant="stars" />

### ¿Hace muchísimo que no recibe mantenimiento?

Si el instrumento lleva años guardado, está particularmente sucio,
tiene herrajes que necesitan desmontarse o quieres hacer una limpieza
mucho más profunda, checa nuestro **Ajuste Premium**.
````

---

## Ajuste Premium

- **Slug:** `ajuste-premium` (`/catalogo/ajuste-premium`)
- **Orden:** 4
- **Precio:** $800 MXN
- **Imagen:** `/img/servicios/Ajustepremium.png` (archivo: `src/assets/img/servicios/Ajustepremium.png`)
- **Extracto (tarjeta):** Mantenimiento profundo para instrumentos que llevan mucho tiempo sin servicio o necesitan una limpieza y revisión más completa.

### Cuerpo original (MDX, tal cual)

````mdx
import Note from '../../components/content/Note.astro';
import Quote from '../../components/content/Quote.astro';
import Divider from '../../components/content/Divider.astro';

## Cuando necesita algo más que un ajuste

El **Ajuste Premium** es nuestro mantenimiento más profundo.

Está pensado para instrumentos que llevan mucho tiempo sin recibir
servicio, han acumulado suciedad y desgaste o simplemente quieres hacerles
un mantenimiento mucho más detallado.

Aquí no sólo ajustamos.

**Desarmamos lo necesario, limpiamos, revisamos y volvemos a poner todo
en orden.**

### Incluye

Todo lo del **Ajuste Completo**, más:

- Limpieza profunda de herrajes.
- Limpieza y lubricación de afinadores.
- Limpieza profunda de cuerpo y brazo.
- Revisión detallada de tornillería y hardware.
- Reemplazo de tornillería en mal estado cuando sea necesario.
- Revisión general del instrumento.

<Divider variant="zigzag" />

## Mugre con historia

Nos gustan los instrumentos usados.

Rayones, golpes, stickers y desgaste no son algo que intentemos borrar
porque sí.

Una cosa es **desgaste**, otra es suciedad acumulada, corrosión o hardware
que dejó de funcionar correctamente.

<Quote>
No queremos dejarlo nuevo. Queremos dejarlo bien.
</Quote>

### ¿Qué te llevas?

Un instrumento profundamente limpio, ajustado y revisado, conservando
el carácter y desgaste que ya son parte de él.

<Note variant="note" title="Reliquia ≠ restauración">

El Ajuste Premium es un **mantenimiento profundo**, no una restauración.

No incluye trabajos de pintura, reparación estructural, retrasteo,
nivelado de trastes, reparación de acabados ni reemplazo de componentes
electrónicos.

Si encontramos algo de eso, te lo mostramos y cotizamos por separado.

</Note>

### Tiempo estimado

**2 a 3 días**, dependiendo del estado del instrumento y de la carga de
trabajo del taller.

<Divider variant="tape" />

## ¿Vale la pena?

Si tu guitarra o bajo lleva mucho tiempo guardado, lo compraste usado,
no conoces su historial o simplemente quieres darle un mantenimiento
profundo, éste es el servicio indicado.

Si el instrumento recibe mantenimiento regularmente, probablemente
**no necesitas pagar el Premium**.

El Ajuste Completo debería ser suficiente.

<Quote>
Te recomendamos lo que necesita tu instrumento, no lo más caro.
</Quote>
````

