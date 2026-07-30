> [English](README.md) · **Castellano**

# downmark

Markdown a un **árbol de nodos**, no a HTML. Sin dependencias.

```js
import { parse, walkText, toHTML } from 'downmark'

parse('hola **mundo**')
// [ { type: 'paragraph', children: [
//     { type: 'text', value: 'hola ' },
//     { type: 'strong', children: [ { type: 'text', value: 'mundo' } ] } ] } ]
```

## Por qué existe

Casi toda librería chica de markdown devuelve un string de HTML. Eso alcanza para un
blog y no alcanza para una app donde el markdown lo escribe un usuario, por dos razones
que se descubren tarde:

**1. Renderizar un string de HTML obliga a inyectarlo.** En Vue eso es `v-html`; en React,
`dangerouslySetInnerHTML`. El nombre del segundo es honesto: cualquier texto que un
usuario escriba puede ejecutar JavaScript con la sesión de quien lo lee. Un árbol de nodos
se renderiza con componentes, y ahí no hay nada que inyectar.

**2. Transformar el resultado se vuelve cirugía sobre markup.** El caso concreto que
motivó esta librería: en una app de conversaciones, `#38` en un mensaje tiene que
convertirse en un link a la task 38. Con un string de HTML habría que buscar `#38` con un
reemplazo de texto —y romperlo cuando caiga dentro de un atributo o de una URL—. Con un
árbol se transforman solo los nodos de texto:

```js
const conLinks = walkText(parse(mensaje), (texto) => {
  // devolver los nodos que reemplazan a este texto, o null para dejarlo igual
})
```

Y se obtiene gratis algo que un reemplazo de texto no puede: **`walkText` no visita los
nodos de código**, así que un `#38` entre backticks queda literal — que es lo correcto,
porque ahí se está mostrando texto.

## API

| | |
|---|---|
| `parse(md)` | markdown completo → array de nodos de bloque |
| `parseInline(linea)` | una línea → array de nodos inline |
| `walkText(nodos, fn)` | transforma los nodos de texto; devuelve un árbol nuevo |
| `toHTML(nodos)` | conveniencia para quien no renderiza con componentes |
| `escapeHTML(s)` | el escape que usa `toHTML` |

### Nodos

Bloques: `paragraph`, `heading` (con `level`), `codeblock` (con `lang` y `value`),
`bullet`, `ordered`, `item`, `quote`, `hr`, `table` (con `align`, `header` y filas `row`
de celdas `cell`).
Inline: `text` (con `value`), `code` (con `value`), `strong`, `em`, `link` (con `href`).

Todos los que contienen otros llevan `children`.

## Qué soporta

Títulos, párrafos, negrita, cursiva, código inline, código cercado con lenguaje, listas
con viñetas y numeradas, sublistas por indentación, citas, separadores, links, autolinks
y **tablas** (con alineación por columna y pipes escapados).

## Qué NO soporta, a propósito

- **HTML crudo.** Un `<script>` en el markdown sale como texto visible. Es la única razón
  por la que `toHTML` se puede ofrecer sin que sea una trampa.
- Notas al pie, listas de tareas. Se pueden agregar; no estaban en el 95% de lo que
  escribimos.

## Decisiones que parecen detalles

Cada una salió de un caso que se veía mal:

- **El código inline se resuelve primero.** Adentro de backticks, `**esto**` son
  asteriscos literales. Resolverlo al final obligaría a deshacer lo que las otras reglas
  ya marcaron.
- **Se elige el match más temprano de todas las reglas**, no la primera regla que
  matchee. Aplicándolas en orden, `` **a** `b` `` daría un resultado distinto según cuál
  regla se pruebe antes.
- **`_` no es cursiva dentro de una palabra.** En `nombre_de_variable` no hay cursiva, y
  tratarlo así arruina cualquier mensaje técnico.
- **`**` antes que `*`.** Si no, `**negrita**` se lee como cursiva de `*negrita*`.
- **El separador se evalúa antes que las listas**, porque `---` y `***` matchean también
  el patrón de viñeta.
- **Un cercado sin cerrar llega hasta el final.** Es lo que espera quien está tipeando;
  tratarlo como párrafo mostraría los backticks y perdería el formato de lo ya escrito.
- **`parseList` devuelve dónde sigue el documento** en vez de mutar un contador
  compartido: con un contador por referencia, una sublista que consume mal deja el bucle
  externo releyendo líneas y duplicando contenido.
- **Un `href` que no sea `http(s)`, `mailto:` o relativo se neutraliza a `#`.** Un link
  con esquema `javascript:` ejecuta código al tocarlo: es la forma más vieja de XSS que
  existe.
- **Un nodo de tipo desconocido se ignora** en vez de romper: quien extienda el parser no
  debería tener que tocar `toHTML` para que el resto siga andando.
- **Una tabla necesita su línea separadora para existir.** Sin exigirla, `opción a | opción
  b` o `ls | grep x` se convertirían en tabla.
- **La tabla se evalúa antes que las listas y los párrafos.** Su separadora (`---|---`)
  matchea también el patrón del separador horizontal, y la fila de encabezados no matchea
  ningún otro bloque — así que un párrafo anterior se tragaba la tabla entera.
- **Las filas se normalizan al ancho del encabezado.** Una fila corta dejaría columnas
  faltantes; una larga rompería la alineación.
- **La alineación se emite desde una lista cerrada**, no con el texto del markdown: un
  `style` armado con texto del usuario es una vía de inyección.

## Tests

```bash
npm test    # node --test, sin dependencias
```

Los tests están escritos como casos, no como cobertura: cada uno es un texto que se
renderizaba mal o un vector de inyección concreto.

## Licencia

MIT — ver [LICENSE](LICENSE).
