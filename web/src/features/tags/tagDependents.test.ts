import ts from 'typescript'
import { expect, test } from 'vitest'
import schema from '@/api/schema.d.ts?raw'
import { tagDependents } from '@/features/tags/tagDependents'

// The TagDetail fields as the generated API types have them. Read from the file's text, since vitest doesn't typecheck.
function tagDetailFields() {
  const file = ts.createSourceFile(
    'schema.d.ts',
    schema,
    ts.ScriptTarget.Latest,
  )
  const fields: string[] = []
  const visit = (node: ts.Node) => {
    if (
      ts.isPropertySignature(node) &&
      node.name.getText(file) === 'TagDetail' &&
      node.type &&
      ts.isTypeLiteralNode(node.type)
    )
      fields.push(
        ...node.type.members.map((member) => member.name?.getText(file) ?? ''),
      )
    ts.forEachChild(node, visit)
  }
  visit(file)
  return fields
}

test('every count TagDetail gives is a tag dependent, so the confirmations say what happens to it', () => {
  const counts = tagDetailFields().filter((field) => field.endsWith('_count'))
  const listed = tagDependents.map((dependent) => dependent.detail)

  expect(counts.length).toBeGreaterThan(0)
  expect(
    counts.filter((field) => !(listed as readonly string[]).includes(field)),
  ).toEqual([])
})
