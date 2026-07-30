// downmark — un renderizador de markdown que devuelve un ÁRBOL, no HTML.
//
// La decisión que define la librería está en el README: emitir nodos permite que el
// consumidor transforme los nodos de TEXTO (por ejemplo, convertir `#38` en un link a
// una task) sin hacer cirugía sobre markup, y permite renderizar con componentes en vez
// de con `v-html` — que es lo que convierte cada mensaje de un usuario en un XSS.

export { parse } from './blocks.js'
export { parseInline } from './inline.js'
export { walkText } from './walk.js'
export { toHTML, escapeHTML } from './html.js'
