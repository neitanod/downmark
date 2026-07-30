// Parseo de lo que va DENTRO de una línea: negrita, cursiva, código, links.
//
// Devuelve nodos, no HTML. Ver el README para el porqué; el resumen es que el consumidor
// necesita poder transformar los nodos de texto (por ejemplo, convertir `#38` en un
// link) y sobre un string de HTML eso es cirugía sobre markup.

/** @typedef {{type:'text',value:string}} TextNode */
/** @typedef {{type:'code',value:string}} CodeNode */
/** @typedef {{type:'strong'|'em',children:Node[]}} MarkNode */
/** @typedef {{type:'link',href:string,children:Node[]}} LinkNode */
/** @typedef {TextNode|CodeNode|MarkNode|LinkNode} Node */

// El código inline se resuelve PRIMERO y su contenido no se vuelve a mirar: dentro de
// backticks, `**esto**` son asteriscos literales y no negrita. Hacerlo al final
// obligaría a deshacer lo que los otros ya hubieran marcado.
const CODE = /`([^`\n]+)`/

// Los links se piden con el texto entre corchetes y el destino entre paréntesis. El
// destino no admite espacios ni paréntesis para no tener que balancearlos: un link con
// paréntesis en la URL se escribe con %28.
const LINK = /\[([^\]\n]*)\]\(([^)\s]+)\)/

// Autolink: una URL suelta. Se exige el esquema explícito —http o https— porque adivinar
// que "www.algo" es un link convierte cualquier texto que mencione un dominio en un link
// que nadie pidió.
const AUTOLINK = /https?:\/\/[^\s<>()[\]"']+/

// Negrita y cursiva. `**` antes que `*` porque el regex de `*` matchearía la mitad de un
// `**`, y ahí "**hola**" se leería como cursiva de "*hola*".
const STRONG = /\*\*(?=\S)([\s\S]*?\S)\*\*/
const EM = /(?<![*\w])\*(?=\S)([^*\n]*\S)\*(?!\*)/
// El subrayado como cursiva se acepta pero NO dentro de una palabra: en snake_case,
// `nombre_de_variable` no es cursiva, y tratarlo así arruina cualquier mensaje técnico.
const EM_U = /(?<![\w_])_(?=\S)([^_\n]*\S)_(?![\w_])/

// El orden es el de precedencia y no es cosmético: está explicado arriba en cada regex.
const RULES = [
  { re: CODE, make: (m) => ({ type: 'code', value: m[1] }) },
  { re: LINK, make: (m) => ({ type: 'link', href: m[2], children: parseInline(m[1]) }) },
  { re: AUTOLINK, make: (m) => ({ type: 'link', href: m[0], children: [{ type: 'text', value: m[0] }] }) },
  { re: STRONG, make: (m) => ({ type: 'strong', children: parseInline(m[1]) }) },
  { re: EM, make: (m) => ({ type: 'em', children: parseInline(m[1]) }) },
  { re: EM_U, make: (m) => ({ type: 'em', children: parseInline(m[1]) }) },
]

/**
 * parseInline convierte una línea de markdown en nodos.
 * @param {string} src
 * @returns {Node[]}
 */
export function parseInline(src) {
  if (!src) return []

  // Se busca el match MÁS TEMPRANO de todas las reglas, y a igual posición gana la de
  // mayor precedencia. Aplicar las reglas en orden sobre todo el texto daría un
  // resultado distinto según cuál aparezca antes: `**a** \`b\`` haría que la negrita se
  // resuelva dentro de lo que después iba a ser código.
  let best = null
  for (const rule of RULES) {
    const m = rule.re.exec(src)
    if (!m) continue
    if (!best || m.index < best.m.index) best = { m, rule }
  }
  if (!best) return [{ type: 'text', value: src }]

  const { m, rule } = best
  const out = []
  if (m.index > 0) out.push(...parseInline(src.slice(0, m.index)))
  out.push(rule.make(m))
  const rest = src.slice(m.index + m[0].length)
  if (rest) out.push(...parseInline(rest))
  return out
}
