'use client'

import React from 'react'
import type { QuestionProofBlock } from '@/server/payload/collections/Exercises/types'
import { geometryLinkTint } from '@/ui/shared/exerciserenderer/graphics/geometryHighlights'
import { useProofLinks } from '@/ui/shared/exerciserenderer/questions/ProofQuestion/useProofLinks'
import { AttachmentDocView } from './AttachmentDocView'
import { AttachmentLayout } from './AttachmentLayout'
import { RichTextDocView } from './RichTextDocView'

interface ProofQuestionDocViewProps {
  block: QuestionProofBlock
}

/**
 * Read-only preview of a question_proof: prompt, given, then the claim/reason
 * table. Blank cells list their options with the correct one in bold. Renders
 * the optional `attachment` diagram alongside per `attachment.layout`. A
 * geometry diagram is linked as students get it: pointing at a row (with its
 * correct answers) or an option lights up what it names, and a tap on the
 * diagram tints the rows naming that part.
 */
export const ProofQuestionDocView: React.FC<ProofQuestionDocViewProps> = ({ block }) => {
  const { table, attachment } = block
  const links = useProofLinks(
    table,
    table.answers,
    attachment?.kind === 'geometry' ? attachment.geometry : undefined,
  )
  const questionNode = (
    <>
      <div className="studio-doc-question-prompt">
        <RichTextDocView block={block.prompt} placeholder="Untitled proof question" />
      </div>
      {block.given?.value && (
        <div className="studio-doc-question-prompt">
          <RichTextDocView block={block.given} />
        </div>
      )}
      <div className="studio-doc-table-wrap">
        <table className="studio-doc-table studio-doc-table--bordered" {...links?.tableProps}>
          <thead>
            <tr>
              {table.headers.map((h, i) => (
                <th key={i} style={{ textAlign: 'start' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rowsData.map((row, rowIdx) => (
              <tr
                key={rowIdx}
                {...links?.rowProps(rowIdx)}
                style={links?.isLinked(rowIdx) ? { background: geometryLinkTint(0.15) } : undefined}
              >
                {row.map((cell, colIdx) => {
                  const key = `${rowIdx}-${colIdx}`
                  const options = table.options[key]
                  return (
                    <td key={colIdx} style={{ textAlign: 'start' }}>
                      {options
                        ? options.map((option, i) => (
                            <React.Fragment key={i}>
                              {i > 0 && ' / '}
                              <span
                                onPointerEnter={() => links?.previewOption(option)}
                                onPointerLeave={() => links?.previewOption(null)}
                              >
                                {option === table.answers[key] ? <strong>{option}</strong> : option}
                              </span>
                            </React.Fragment>
                          ))
                        : cell}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )

  if (attachment) {
    return (
      <div className="studio-doc-question">
        <AttachmentLayout
          layout={attachment.layout}
          question={questionNode}
          attachment={
            <AttachmentDocView
              hostBlockId={block.id}
              attachment={attachment}
              links={links ? { highlight: links.highlight, onPick: links.pick } : undefined}
            />
          }
        />
      </div>
    )
  }

  return <div className="studio-doc-question">{questionNode}</div>
}
