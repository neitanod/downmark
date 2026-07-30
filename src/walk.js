// walkText transforma los nodos de TEXTO de un árbol, dejando el resto intacto.
//
// Es la razón de ser de downmark. El caso que la motivó: en "projects", `#38` en un
// mensaje tiene que convertirse en un link al título de esa task. Hacerlo con un
// reemplazo sobre el HTML renderizado tiene dos problemas graves:
//
//   1. Es cirugía sobre markup: un `#38` que caiga dentro de un atributo o de una URL se
//      rompe de formas impredecibles.
//   2. Obliga a construir HTML como string y a inyectarlo, que es exactamente lo que
//      convierte el mensaje de cualquiera en un XSS almacenado.
//
// Recorriendo el árbol, además, se obtiene gratis algo que un reemplazo de texto no
// puede: los nodos `code` y `codeblock` NO se visitan, así que un `#38` dentro de
// backticks queda literal — que es lo correcto, porque ahí se está mostrando texto.

/**
 * @param {object[]} nodes
 * @param {(text:string)=>(object[]|null|undefined)} fn
 *   Recibe el texto de un nodo y devuelve los nodos que lo reemplazan, o algo falsy para
 *   dejarlo como está.
 * @returns {object[]} un árbol NUEVO; el original no se toca.
 */
export function walkText(nodes, fn) {
  const out = []
  for (const node of nodes) {
    // El código no se visita: adentro de backticks el texto es literal por definición.
    if (node.type === 'code' || node.type === 'codeblock') {
      out.push(node)
      continue
    }
    if (node.type === 'text') {
      const replaced = fn(node.value)
      if (replaced && replaced.length) out.push(...replaced)
      else out.push(node)
      continue
    }
    if (node.children) {
      out.push({ ...node, children: walkText(node.children, fn) })
      continue
    }
    out.push(node)
  }
  return out
}
