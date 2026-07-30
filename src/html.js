// toHTML es una CONVENIENCIA para consumidores que no renderizan con componentes.
//
// El camino recomendado es renderizar el árbol directamente (con Vue, React o lo que
// sea): así el HTML nunca se construye como string y no hay nada que inyectar. Esto
// existe para un script de línea de comandos o un generador estático, donde ese lujo no
// está disponible.
//
// Todo el texto pasa por escapeHTML y el markdown NO admite HTML crudo: un `<script>` en
// el markdown sale como texto visible, no como un tag. Esa es la única razón por la que
// esta función se puede ofrecer sin que sea una trampa.

/** Escapa lo que hace falta para que un texto no pueda salirse de su contexto. */
export function escapeHTML(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// Los esquemas permitidos en un href. `javascript:` es el que importa: un link con ese
// esquema ejecuta código al tocarlo, y es la forma más vieja de XSS que existe. Se
// permite además mailto y los relativos.
function safeHref(href) {
  const t = String(href).trim()
  if (/^(https?:|mailto:)/i.test(t)) return t
  // Relativos y anclas: no pueden llevar esquema, así que no pueden ejecutar nada.
  if (/^[/#?]/.test(t)) return t
  return '#'
}

// La alineación sale como atributo `style` con un valor de una lista cerrada, no con lo
// que venga del markdown: un style armado con texto del usuario es una vía de inyección.
function alignAttr(align) {
  if (align === 'left' || align === 'right' || align === 'center') {
    return ` style="text-align:${align}"`
  }
  return ''
}

export function toHTML(nodes) {
  return nodes.map(nodeToHTML).join('')
}

function nodeToHTML(n) {
  switch (n.type) {
    case 'text':
      return escapeHTML(n.value)
    case 'code':
      return `<code>${escapeHTML(n.value)}</code>`
    case 'codeblock': {
      const cls = n.lang ? ` class="language-${escapeHTML(n.lang)}"` : ''
      return `<pre><code${cls}>${escapeHTML(n.value)}</code></pre>`
    }
    case 'strong':
      return `<strong>${toHTML(n.children)}</strong>`
    case 'em':
      return `<em>${toHTML(n.children)}</em>`
    case 'link':
      // rel="noopener noreferrer" siempre: sin eso, el destino recibe window.opener y
      // puede manipular la página de origen.
      return `<a href="${escapeHTML(safeHref(n.href))}" rel="noopener noreferrer">${toHTML(n.children)}</a>`
    case 'paragraph':
      return `<p>${toHTML(n.children)}</p>`
    case 'heading':
      return `<h${n.level}>${toHTML(n.children)}</h${n.level}>`
    case 'quote':
      return `<blockquote>${toHTML(n.children)}</blockquote>`
    case 'bullet':
      return `<ul>${toHTML(n.children)}</ul>`
    case 'ordered':
      return `<ol>${toHTML(n.children)}</ol>`
    case 'item':
      return `<li>${toHTML(n.children)}</li>`
    case 'table': {
      const head = n.header
        .map((c, k) => `<th${alignAttr(n.align?.[k])}>${toHTML(c.children)}</th>`)
        .join('')
      const body = n.children
        .map(
          (row) =>
            '<tr>' +
            row.children
              .map((c, k) => `<td${alignAttr(n.align?.[k])}>${toHTML(c.children)}</td>`)
              .join('') +
            '</tr>',
        )
        .join('')
      return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`
    }
    case 'hr':
      return '<hr>'
    default:
      // Un nodo desconocido se ignora en vez de romper: quien extienda el parser con un
      // tipo nuevo no debería tener que tocar esto para que el resto siga andando.
      return ''
  }
}
