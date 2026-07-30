# downmark — glosario

Librería que convierte markdown en un árbol de nodos. Vive sola porque la va a usar más
de un proyecto: nació para "projects" (el canal Sebas ↔ agentes) pero no sabe nada de él.

**Nodo**:
Un objeto plano con `type` y, según el tipo, `value` o `children`. Es la unidad de salida
de la librería. No es HTML ni sabe cómo se va a ver.
_Avoid_: token, elemento, tag

**Nodo de bloque**:
Un Nodo que ocupa líneas propias: `paragraph`, `heading`, `codeblock`, `bullet`,
`ordered`, `item`, `quote`, `hr`.

**Nodo inline**:
Un Nodo que vive dentro de una línea: `text`, `code`, `strong`, `em`, `link`.

**Transformación de texto** (`walkText`):
Recorrer el árbol reemplazando solo los Nodos de texto, dejando el resto intacto. Es la
razón de ser de la librería: permite que un consumidor convierta un patrón propio (por
ejemplo `#38`) en un Nodo suyo sin tocar markup ni construir HTML.
_Avoid_: postprocesado, reemplazo, hook

**Salida a HTML** (`toHTML`):
Conveniencia para consumidores que no renderizan con componentes. NO es el camino
recomendado: construir HTML como string es exactamente lo que la librería existe para
evitar.
_Avoid_: render, output

## La regla que no se negocia

**El markdown no admite HTML crudo.** Un `<script>` sale como texto visible. Es lo único
que hace seguro ofrecer `toHTML`, y si algún día alguien quiere "soportar HTML" hay que
sacar `toHTML` en el mismo commit o dejar de poder recomendar la librería.
