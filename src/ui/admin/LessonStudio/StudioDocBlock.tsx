'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { FileCode } from 'lucide-react'
import type { ContentBlock } from '@/server/payload/collections/Exercises/types'
import { LazyInlineBlockEditor, prefetchInlineBlockEditor } from './LazyInlineBlockEditor'
import { StudioBlockJsonModal } from './StudioBlockJsonModal'
import { RichTextDocView } from './docViews/RichTextDocView'
import { QuestionDocView } from './docViews/QuestionDocView'
import { LatexDocView } from './docViews/LatexDocView'
import { SvgDocView } from './docViews/SvgDocView'
import { AxisDocView } from './docViews/AxisDocView'
import { GeometryDocView } from './docViews/GeometryDocView'
import { MultiAxisDocView } from './docViews/MultiAxisDocView'
import { TableQuestionDocView } from './docViews/TableQuestionDocView'
import { MatchingQuestionDocView } from './docViews/MatchingQuestionDocView'
import { EquationQuestionDocView } from './docViews/EquationQuestionDocView'
import { AlgebraQuestionDocView } from './docViews/AlgebraQuestionDocView'
import { ProofQuestionDocView } from './docViews/ProofQuestionDocView'
import { HtmlDocView } from './docViews/HtmlDocView'

// Portal root for Payload's drawers/modals (@faceless-ui/modal, classPrefix "payload").
const PAYLOAD_MODAL_SELECTOR = '.payload__modal-container'

interface StudioDocBlockProps {
  block: ContentBlock
  onChange: (updated: ContentBlock) => void
  /**
   * Optional — when provided, a "×" appears on the block chrome (top-right,
   * hover-visible). Parent decides whether to render (typically only when
   * the containing blocks array has more than one entry, so we don't leave
   * the section/exercise with zero blocks — the ContentSchema requires min 1).
   */
  onDelete?: () => void
}

/**
 * Word-style wrapper: renders a read-only preview of a block, and swaps to
 * the full `InlineBlockRenderer` editor on click. Only the block that's being
 * edited shows editor chrome — the rest of the document stays clean.
 */
export const StudioDocBlock: React.FC<StudioDocBlockProps> = ({ block, onChange, onDelete }) => {
  const [editing, setEditing] = useState(false)
  const [showJson, setShowJson] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  const stopEditing = useCallback(() => setEditing(false), [])
  const openJson = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    setShowJson(true)
  }, [])
  const closeJson = useCallback(() => setShowJson(false), [])

  useEffect(() => {
    // Skip the outside-click auto-close while the JSON modal is open — a
    // click inside the modal (which is portalled logically-adjacent but not
    // inside `rootRef`) would otherwise dismiss the underlying editor and
    // unmount the modal mid-interaction.
    if (!editing || showJson) return
    const handler = (e: MouseEvent) => {
      const root = rootRef.current
      if (!root) return
      if (e.target instanceof Node && root.contains(e.target)) return
      // Payload drawers (e.g. the media picker / upload drawer opened by
      // MediaBlockEditor) portal into the modal container, outside `rootRef`.
      // Closing here would unmount the drawer mid-interaction, dropping the
      // selection and leaving Payload's modal state stuck open.
      if (e.target instanceof Element && e.target.closest(PAYLOAD_MODAL_SELECTOR)) return
      setEditing(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [editing, showJson])

  if (editing) {
    return (
      <>
        <div ref={rootRef} className="studio-doc-block studio-doc-block--editing">
          <div className="studio-doc-block-editing-toolbar">
            {onDelete && (
              <button
                type="button"
                className="studio-block-delete-btn"
                onClick={onDelete}
                title="Delete this block"
                aria-label="Delete block"
              >
                ×
              </button>
            )}
            <button
              type="button"
              className="studio-doc-json-btn"
              onClick={openJson}
              title="View / edit block JSON"
              aria-label="View / edit block JSON"
            >
              <FileCode size={14} /> JSON
            </button>
            <button type="button" className="studio-doc-done-btn" onClick={stopEditing}>
              Done
            </button>
          </div>
          <LazyInlineBlockEditor block={block} onChange={onChange} />
        </div>
        {showJson && <StudioBlockJsonModal block={block} onApply={onChange} onClose={closeJson} />}
      </>
    )
  }

  return (
    <>
      <div
        ref={rootRef}
        className="studio-doc-block"
        role="button"
        tabIndex={0}
        onClick={() => setEditing(true)}
        onMouseEnter={prefetchInlineBlockEditor}
        onFocus={prefetchInlineBlockEditor}
        onKeyDown={(e) => {
          // Only handle Enter/Space when the keydown originated on the outer
          // div itself (keyboard focus on the block). Events bubbling up from
          // child buttons (delete ×, JSON button) must fall through so their
          // own Enter/Space activation fires — otherwise preventDefault here
          // swallows the child's synthesized click.
          if (e.target !== e.currentTarget) return
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setEditing(true)
          }
        }}
      >
        {onDelete && (
          <button
            type="button"
            className="studio-block-delete-btn studio-block-delete-btn--doc"
            onClick={(e) => {
              // The wrapping div's click enters edit mode; stop propagation so
              // clicking the × doesn't also open the editor.
              e.stopPropagation()
              onDelete()
            }}
            title="Delete this block"
            aria-label="Delete block"
          >
            ×
          </button>
        )}
        <button
          type="button"
          className="studio-doc-json-btn studio-doc-json-btn--doc"
          onClick={openJson}
          title="View / edit block JSON"
          aria-label="View / edit block JSON"
        >
          <FileCode size={14} />
        </button>
        <DocView block={block} />
      </div>
      {showJson && <StudioBlockJsonModal block={block} onApply={onChange} onClose={closeJson} />}
    </>
  )
}

function DocView({ block }: { block: ContentBlock }) {
  if (block.type === 'rich_text') {
    return <RichTextDocView block={block} placeholder="Empty paragraph — click to edit" />
  }
  if (block.type === 'question_select' || block.type === 'question_free_response') {
    return <QuestionDocView block={block} />
  }
  if (block.type === 'latex') {
    return <LatexDocView block={block} />
  }
  if (block.type === 'svg') {
    return <SvgDocView block={block} />
  }
  if (block.type === 'question_axis') {
    return <AxisDocView block={block} />
  }
  if (block.type === 'question_geometry') {
    return <GeometryDocView block={block} />
  }
  if (block.type === 'question_multi_axis') {
    return <MultiAxisDocView block={block} />
  }
  if (block.type === 'question_table') {
    return <TableQuestionDocView block={block} />
  }
  if (block.type === 'question_matching') {
    return <MatchingQuestionDocView block={block} />
  }
  if (block.type === 'question_equation') {
    return <EquationQuestionDocView block={block} />
  }
  if (block.type === 'question_algebra') {
    return <AlgebraQuestionDocView block={block} />
  }
  if (block.type === 'question_proof') {
    return <ProofQuestionDocView block={block} />
  }
  if (block.type === 'html') {
    return <HtmlDocView block={block} />
  }
  return <UnsupportedDocView block={block} />
}

function UnsupportedDocView({ block }: { block: ContentBlock }) {
  const label = describeBlock(block)
  return (
    <div className="studio-doc-unsupported">
      <span className="studio-doc-unsupported-badge">{label}</span>
      <span className="studio-doc-unsupported-hint">Click to edit</span>
    </div>
  )
}

function describeBlock(block: ContentBlock): string {
  switch (block.type) {
    case 'question_table':
      return 'Table question'
    case 'question_matching':
      return 'Matching question'
    case 'question_proof':
      return 'Proof question'
    case 'media':
      return 'Media'
    default:
      return block.type
  }
}
