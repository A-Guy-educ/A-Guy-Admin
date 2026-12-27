/**
 * Remark plugin that turns blank tokens (see blankToken) in the prompt's text
 * into <fill-blank data-blank="i"> elements, which FillBlanksQuestion renders
 * as an input box or a dropdown.
 */
import { visit } from 'unist-util-visit'

interface Node {
  type: string
  value?: string
  children?: Node[]
  data?: Record<string, unknown>
}

const TOKEN = /(\d+)/g

/** A marker for blank i that markdown leaves alone. */
export const blankToken = (index: number) => `${index}`

function splitText(node: Node): Node[] {
  if (node.type !== 'text' || !node.value?.includes('')) return [node]
  const out: Node[] = []
  let from = 0
  for (const match of node.value.matchAll(TOKEN)) {
    if (match.index > from) out.push({ type: 'text', value: node.value.slice(from, match.index) })
    out.push({
      type: 'fillBlank',
      data: { hName: 'fill-blank', hProperties: { dataBlank: Number(match[1]) } },
    })
    from = match.index + match[0].length
  }
  if (from < node.value.length) out.push({ type: 'text', value: node.value.slice(from) })
  return out
}

export function remarkBlanks() {
  return (tree: Node) => {
    visit(tree, (node: Node) => {
      if (node.children) node.children = node.children.flatMap(splitText)
    })
  }
}
