// Parseo de bloques: párrafos, títulos, listas, citas, código cercado, separadores.
//
// El texto se recorre por líneas y no con un regex sobre todo el documento: los bloques
// de markdown dependen del contexto de la línea anterior (una lista sigue siendo lista
// mientras las líneas empiecen con guión), y eso un regex global no lo sabe.

import { parseInline } from './inline.js'

const HEADING = /^(#{1,6})\s+(.*)$/
// El cercado pide TRES backticks o más. Con dos alcanzaría para confundirse con código
// inline vacío (``), que es un caso que aparece cuando alguien escribe mal.
const FENCE = /^(`{3,})\s*([\w+-]*)\s*$/
const HR = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/
const BULLET = /^(\s*)[-*+]\s+(.*)$/
const ORDERED = /^(\s*)(\d{1,9})[.)]\s+(.*)$/
const QUOTE = /^\s*>\s?(.*)$/
// Una tabla necesita DOS líneas para existir: la de encabezados y la separadora con
// guiones. Se exige la separadora porque sin ella cualquier texto con un pipe —una
// alternativa escrita "a | b", un comando con tubería— se convertiría en tabla.
const TABLE_SEP = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/

/**
 * parse convierte markdown en un árbol de bloques.
 * @param {string} src
 * @returns {object[]}
 */
export function parse(src) {
  // \r\n se normaliza: un archivo con finales de Windows dejaba un \r al final de cada
  // línea que aparecía como espacio raro en el texto renderizado.
  const lines = String(src ?? '').replace(/\r\n?/g, '\n').split('\n')
  return parseLines(lines)
}

function parseLines(lines) {
  const out = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    // Línea vacía: separa bloques y no produce nodo.
    if (!line.trim()) {
      i++
      continue
    }

    // --- Código cercado ---
    // Va PRIMERO: adentro de un cercado, `# esto` no es un título y `- esto` no es una
    // lista. Cualquier otra regla que se evalúe antes se comería el contenido.
    const fence = FENCE.exec(line)
    if (fence) {
      const marker = fence[1]
      const lang = fence[2] || ''
      const body = []
      i++
      // Un cercado sin cerrar llega hasta el final del texto. Es lo que espera quien
      // está escribiendo y todavía no cerró; tratarlo como párrafo mostraría los
      // backticks y perdería el formato de lo que ya escribió.
      while (i < lines.length && !isFenceEnd(lines[i], marker)) {
        body.push(lines[i])
        i++
      }
      if (i < lines.length) i++ // consumir el cierre
      out.push({ type: 'codeblock', lang, value: body.join('\n') })
      continue
    }

    // --- Separador ---
    // Antes de las listas: `---` y `***` matchean también el patrón de viñeta.
    if (HR.test(line)) {
      out.push({ type: 'hr' })
      i++
      continue
    }

    // --- Título ---
    const h = HEADING.exec(line)
    if (h) {
      out.push({ type: 'heading', level: h[1].length, children: parseInline(h[2].trim()) })
      i++
      continue
    }

    // --- Cita ---
    if (QUOTE.test(line)) {
      const body = []
      while (i < lines.length && QUOTE.test(lines[i])) {
        body.push(QUOTE.exec(lines[i])[1])
        i++
      }
      // El contenido se parsea recursivamente: una cita puede tener párrafos, listas y
      // hasta otra cita adentro.
      out.push({ type: 'quote', children: parseLines(body) })
      continue
    }

    // --- Tabla ---
    // Va antes de las listas y de los párrafos: la separadora (`---|---`) matchea también
    // el patrón del separador horizontal y el de viñeta, así que si se evaluara después
    // la tabla se partiría en pedazos.
    if (lines[i + 1] !== undefined && TABLE_SEP.test(lines[i + 1]) && line.includes('|')) {
      const header = splitRow(line)
      const align = splitRow(lines[i + 1]).map(alignOf)
      i += 2
      const rows = []
      // Las filas siguen mientras tengan un pipe. Una línea sin pipe cierra la tabla en
      // vez de tragársela: quien dejó de escribir celdas empezó otro bloque.
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitRow(lines[i]))
        i++
      }
      out.push({
        type: 'table',
        align,
        header: header.map((c) => ({ type: 'cell', children: parseInline(c) })),
        // Las filas se normalizan al ancho del encabezado: una fila con menos celdas
        // dejaría columnas faltantes y una con más rompería la alineación. Se completa
        // con celdas vacías y se recorta el excedente, que es lo que hace legible una
        // tabla escrita a mano.
        children: rows.map((cells) => ({
          type: 'row',
          children: header.map((_, k) => ({
            type: 'cell',
            children: parseInline(cells[k] ?? ''),
          })),
        })),
      })
      continue
    }

    // --- Listas ---
    const isBullet = BULLET.test(line) && !HR.test(line)
    const isOrdered = ORDERED.test(line)
    if (isBullet || isOrdered) {
      const [list, next] = parseList(lines, i, isOrdered)
      out.push(list)
      i = next
      continue
    }

    // --- Párrafo ---
    // Se junta con las líneas siguientes hasta una vacía o el arranque de otro bloque.
    // Sin eso, un párrafo escrito en varias líneas se rompería en un bloque por línea y
    // los saltos se verían como espacio doble.
    const para = []
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i], lines[i + 1])) {
      para.push(lines[i].trim())
      i++
    }
    out.push({ type: 'paragraph', children: parseInline(para.join('\n')) })
  }

  return out
}

// splitRow parte una fila de tabla por pipes.
//
// Los pipes de los extremos son opcionales, así que se recortan antes de partir: si no,
// "| a | b |" daría una celda vacía al principio y otra al final.
function splitRow(line) {
  let t = line.trim()
  if (t.startsWith('|')) t = t.slice(1)
  if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1)
  // Un pipe escapado (\|) es contenido, no separador: es la única forma de poner un pipe
  // dentro de una celda.
  return t.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'))
}

function alignOf(spec) {
  const s = spec.trim()
  if (s.startsWith(':') && s.endsWith(':')) return 'center'
  if (s.endsWith(':')) return 'right'
  if (s.startsWith(':')) return 'left'
  return null
}

function isFenceEnd(line, marker) {
  const t = line.trimEnd()
  return /^`{3,}\s*$/.test(t) && t.trim().length >= marker.length
}

// startsBlock dice si una línea arranca un bloque nuevo, para cortar un párrafo. Se usa
// solo para eso: la decisión real de qué bloque es la toma el bucle de arriba.
//
// Recibe la línea SIGUIENTE porque una tabla no se puede reconocer con una sola: hace
// falta ver la separadora. Sin eso, un párrafo seguido de una tabla se tragaba la tabla
// entera —la fila de encabezados no matchea ningún otro bloque— y todo salía como texto
// con pipes.
function startsBlock(line, next) {
  return (
    FENCE.test(line) ||
    HR.test(line) ||
    HEADING.test(line) ||
    QUOTE.test(line) ||
    BULLET.test(line) ||
    ORDERED.test(line) ||
    (line.includes('|') && next !== undefined && TABLE_SEP.test(next))
  )
}

// parseList arma una lista y sus sublistas usando la indentación.
//
// Devuelve también el índice donde sigue el documento, en vez de mutar un contador
// compartido: con un contador por referencia, una sublista que consume mal deja el bucle
// de afuera leyendo líneas que ya se procesaron, y eso duplica contenido.
function parseList(lines, start, ordered) {
  const re = ordered ? ORDERED : BULLET
  const baseIndent = re.exec(lines[start])[1].length
  const items = []
  let i = start

  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      // Una vacía dentro de una lista solo la corta si lo que sigue no es más lista:
      // las listas con ítems separados por líneas en blanco son válidas y comunes.
      const next = lines[i + 1]
      if (!next || !(BULLET.test(next) || ORDERED.test(next))) break
      i++
      continue
    }
    const m = re.exec(line)
    const other = (ordered ? BULLET : ORDERED).exec(line)
    // Otro tipo de marcador al mismo nivel cierra esta lista y empieza otra: mezclar
     // viñetas y números en la misma lista se lee como un error de tipeo.
    if (!m) {
      if (other && other[1].length === baseIndent) break
      if (!other && !line.startsWith(' ')) break
      if (!other) break
    }
    if (m && m[1].length < baseIndent) break

    if (m && m[1].length === baseIndent) {
      const content = ordered ? m[3] : m[2]
      const children = [{ type: 'paragraph', children: parseInline(content) }]
      i++
      // Sublista: las líneas siguientes con MÁS indentación pertenecen a este ítem.
      while (i < lines.length) {
        const sub = BULLET.exec(lines[i]) || ORDERED.exec(lines[i])
        if (!sub || sub[1].length <= baseIndent) break
        const [nested, next] = parseList(lines, i, !!ORDERED.exec(lines[i]))
        children.push(nested)
        i = next
      }
      items.push({ type: 'item', children })
      continue
    }
    break
  }

  return [{ type: ordered ? 'ordered' : 'bullet', children: items }, i]
}
