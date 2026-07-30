import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse, parseInline, walkText, toHTML } from '../src/index.js'

// --- Inline ---

test('negrita y cursiva', () => {
  assert.deepEqual(parseInline('hola **mundo**'), [
    { type: 'text', value: 'hola ' },
    { type: 'strong', children: [{ type: 'text', value: 'mundo' }] },
  ])
  assert.deepEqual(parseInline('*solo*'), [
    { type: 'em', children: [{ type: 'text', value: 'solo' }] },
  ])
})

// `**` tiene que resolverse antes que `*`: si no, "**hola**" se lee como cursiva de
// "*hola*" y queda un asterisco suelto a cada lado.
test('los dos asteriscos ganan sobre uno', () => {
  const [node] = parseInline('**negrita**')
  assert.equal(node.type, 'strong')
})

// El caso que arruina cualquier mensaje técnico: snake_case no es cursiva.
test('el guión bajo dentro de una palabra NO es cursiva', () => {
  assert.deepEqual(parseInline('nombre_de_variable'), [
    { type: 'text', value: 'nombre_de_variable' },
  ])
  assert.equal(parseInline('_esto sí_')[0].type, 'em')
})

// Dentro de backticks, el markdown es texto literal. Es la razón por la que el código se
// resuelve primero.
test('adentro del código no hay markdown', () => {
  assert.deepEqual(parseInline('`**no es negrita**`'), [
    { type: 'code', value: '**no es negrita**' },
  ])
})

test('links y autolinks', () => {
  assert.deepEqual(parseInline('[acá](https://ip1.cc)'), [
    { type: 'link', href: 'https://ip1.cc', children: [{ type: 'text', value: 'acá' }] },
  ])
  const [auto] = parseInline('mirá https://ip1.cc/x').slice(1)
  assert.equal(auto.type, 'link')
  assert.equal(auto.href, 'https://ip1.cc/x')
})

// Se elige el match más TEMPRANO entre todas las reglas, no la primera regla que
// matchee: si no, en "**a** `b`" la negrita se resolvería dentro de lo que después iba a
// ser código, según cuál regla se aplique primero.
test('gana el match más temprano, no la primera regla', () => {
  const nodes = parseInline('`code` y **negrita**')
  assert.equal(nodes[0].type, 'code')
  assert.equal(nodes[2].type, 'strong')
})

// --- Bloques ---

test('párrafos y títulos', () => {
  const nodes = parse('# Título\n\nUn párrafo.')
  assert.equal(nodes[0].type, 'heading')
  assert.equal(nodes[0].level, 1)
  assert.equal(nodes[1].type, 'paragraph')
})

// Un párrafo escrito en varias líneas es UN párrafo: sin esto se rompía en un bloque por
// línea y los saltos se veían como espacio doble.
test('las líneas seguidas forman un solo párrafo', () => {
  const nodes = parse('linea uno\nlinea dos\n\notro')
  assert.equal(nodes.length, 2)
  assert.equal(nodes[0].type, 'paragraph')
})

// El cercado se evalúa antes que todo lo demás: adentro, `#` no es título y `-` no es
// lista.
test('el código cercado se come el markdown de adentro', () => {
  const nodes = parse('```go\n# no es título\n- no es lista\n```')
  assert.equal(nodes.length, 1)
  assert.equal(nodes[0].type, 'codeblock')
  assert.equal(nodes[0].lang, 'go')
  assert.equal(nodes[0].value, '# no es título\n- no es lista')
})

// Alguien que está tipeando todavía no cerró el cercado. Tratarlo como párrafo mostraría
// los backticks y perdería el formato de lo que ya escribió.
test('un cercado sin cerrar llega hasta el final', () => {
  const nodes = parse('```\nadentro\ny más')
  assert.equal(nodes[0].type, 'codeblock')
  assert.equal(nodes[0].value, 'adentro\ny más')
})

test('listas con viñetas y numeradas', () => {
  const nodes = parse('- uno\n- dos')
  assert.equal(nodes[0].type, 'bullet')
  assert.equal(nodes[0].children.length, 2)

  const ord = parse('1. uno\n2. dos')
  assert.equal(ord[0].type, 'ordered')
  assert.equal(ord[0].children.length, 2)
})

test('sublistas por indentación', () => {
  const nodes = parse('- padre\n  - hijo\n- otro')
  const [list] = nodes
  assert.equal(list.children.length, 2)
  // El primer ítem tiene su párrafo más la sublista.
  assert.equal(list.children[0].children[1].type, 'bullet')
})

// `---` matchea también el patrón de viñeta, así que el separador tiene que evaluarse
// antes que las listas.
test('--- es separador, no una lista vacía', () => {
  const nodes = parse('arriba\n\n---\n\nabajo')
  assert.equal(nodes[1].type, 'hr')
})

test('citas, con bloques adentro', () => {
  const nodes = parse('> dijo esto\n> - y una lista')
  assert.equal(nodes[0].type, 'quote')
  assert.equal(nodes[0].children[0].type, 'paragraph')
  assert.equal(nodes[0].children[1].type, 'bullet')
})

// Los finales de línea de Windows dejaban un \r que aparecía como espacio raro.
test('normaliza CRLF', () => {
  const nodes = parse('uno\r\ndos')
  assert.equal(nodes[0].children[0].value, 'uno\ndos')
})

// --- walkText, la razón de ser de la librería ---

test('walkText transforma solo los nodos de texto', () => {
  const nodes = parse('Ver **#38** y `#39` acá')
  const out = walkText(nodes, (text) => {
    const m = /#(\d+)/.exec(text)
    if (!m) return null
    return [
      { type: 'text', value: text.slice(0, m.index) },
      { type: 'link', href: `/tasks/${m[1]}`, children: [{ type: 'text', value: 'TASK' }] },
      { type: 'text', value: text.slice(m.index + m[0].length) },
    ]
  })
  const html = toHTML(out)
  // El #38 de adentro de la negrita SÍ se transformó...
  assert.match(html, /<strong><a href="\/tasks\/38"/)
  // ...y el #39 de adentro del código NO. Eso es lo que un reemplazo sobre el HTML no
  // puede distinguir, y es la razón por la que la librería emite un árbol.
  assert.match(html, /<code>#39<\/code>/)
})

test('walkText no muta el árbol original', () => {
  const nodes = parse('hola')
  const copy = JSON.parse(JSON.stringify(nodes))
  walkText(nodes, () => [{ type: 'text', value: 'otro' }])
  assert.deepEqual(nodes, copy)
})

// --- Seguridad de toHTML ---

// El markdown NO admite HTML crudo, y por eso toHTML se puede ofrecer sin que sea una
// trampa: un <script> en el texto sale visible, no ejecutable.
test('el HTML del texto se escapa', () => {
  const html = toHTML(parse('<script>alert(1)</script>'))
  assert.ok(!html.includes('<script>'), html)
  assert.match(html, /&lt;script&gt;/)
})

// La forma más vieja de XSS que existe: un link cuyo esquema es javascript: ejecuta
// código al tocarlo.
test('un href con javascript: se neutraliza', () => {
  const html = toHTML(parseInline('[tocá](javascript:alert(1))'))
  assert.ok(!html.includes('javascript:'), html)
  assert.match(html, /href="#"/)
})

test('los links llevan rel noopener', () => {
  const html = toHTML(parseInline('[x](https://ip1.cc)'))
  assert.match(html, /rel="noopener noreferrer"/)
})

// Un atributo tiene que poder llevar comillas del usuario sin salirse.
test('las comillas de un href se escapan', () => {
  const html = toHTML([{ type: 'link', href: 'https://x/"onmouseover="alert(1)', children: [] }])
  assert.ok(!html.includes('onmouseover="alert'), html)
})

// --- Bordes ---

test('vacío y basura no explotan', () => {
  assert.deepEqual(parse(''), [])
  assert.deepEqual(parse(null), [])
  assert.deepEqual(parse(undefined), [])
  assert.deepEqual(parseInline(''), [])
  assert.equal(toHTML([{ type: 'inventado' }]), '')
})

// Un asterisco suelto es un asterisco, no el arranque de algo. Es lo que uno escribe al
// hablar de multiplicación o de un glob.
test('marcadores sueltos quedan literales', () => {
  assert.deepEqual(parseInline('2 * 3'), [{ type: 'text', value: '2 * 3' }])
  assert.deepEqual(parseInline('un * suelto'), [{ type: 'text', value: 'un * suelto' }])
})

// --- Tablas ---

test('tabla básica', () => {
  const [t] = parse('| a | b |\n|---|---|\n| 1 | 2 |')
  assert.equal(t.type, 'table')
  assert.equal(t.header.length, 2)
  assert.equal(t.children.length, 1)
  assert.deepEqual(t.header[0].children, [{ type: 'text', value: 'a' }])
  assert.deepEqual(t.children[0].children[1].children, [{ type: 'text', value: '2' }])
})

// Los pipes de los extremos son opcionales en markdown.
test('tabla sin pipes en los extremos', () => {
  const [t] = parse('a | b\n--- | ---\n1 | 2')
  assert.equal(t.type, 'table')
  assert.equal(t.header.length, 2)
})

test('alineación', () => {
  const [t] = parse('| i | c | d |\n|:--|:-:|--:|\n| 1 | 2 | 3 |')
  assert.deepEqual(t.align, ['left', 'center', 'right'])
})

// Sin la línea separadora NO es una tabla. Es lo que evita que "opción a | opción b" o un
// comando con tubería se conviertan en tabla.
test('sin separadora no hay tabla', () => {
  const nodes = parse('esto | aquello')
  assert.equal(nodes[0].type, 'paragraph')
  const conPipe = parse('corré `ls | grep x` así')
  assert.equal(conPipe[0].type, 'paragraph')
})

// El caso que se rompía: un párrafo seguido de una tabla. La fila de encabezados no
// matchea ningún otro bloque, así que el párrafo se tragaba la tabla entera y todo salía
// como texto con pipes.
test('un párrafo antes de una tabla no se la traga', () => {
  const nodes = parse('Mirá esto:\n| a | b |\n|---|---|\n| 1 | 2 |')
  assert.equal(nodes.length, 2)
  assert.equal(nodes[0].type, 'paragraph')
  assert.equal(nodes[1].type, 'table')
})

// Las filas se normalizan al ancho del encabezado: una fila corta dejaría columnas
// faltantes y una larga rompería la alineación.
test('las filas se normalizan al ancho del encabezado', () => {
  const [t] = parse('| a | b | c |\n|---|---|---|\n| 1 |\n| 1 | 2 | 3 | 4 |')
  for (const row of t.children) {
    assert.equal(row.children.length, 3)
  }
})

test('markdown dentro de una celda', () => {
  const [t] = parse('| x |\n|---|\n| **fuerte** |')
  assert.equal(t.children[0].children[0].children[0].type, 'strong')
})

// Un pipe escapado es contenido, no separador: es la única forma de poner un pipe en una
// celda.
test('pipe escapado dentro de una celda', () => {
  const [t] = parse('| cmd |\n|---|\n| ls \\| grep |')
  assert.equal(t.children[0].children.length, 1)
  assert.equal(t.children[0].children[0].children[0].value, 'ls | grep')
})

test('la tabla sale a HTML con thead, tbody y alineación', () => {
  const html = toHTML(parse('| a | b |\n|---|--:|\n| 1 | 2 |'))
  assert.match(html, /<table><thead><tr><th>a<\/th>/)
  assert.match(html, /<th style="text-align:right">b<\/th>/)
  assert.match(html, /<tbody><tr><td>1<\/td>/)
})

// La alineación sale de una lista cerrada, no del texto del markdown: un style armado con
// texto del usuario es una vía de inyección.
test('una alineación inventada no llega al style', () => {
  const html = toHTML([
    { type: 'table', align: ['red;background:url(x)'], header: [{ type: 'cell', children: [] }], children: [] },
  ])
  assert.ok(!html.includes('background'), html)
})
