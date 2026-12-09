'use client'

import React, { useMemo, useState } from 'react'
import { RotateCcw, Undo2 } from 'lucide-react'
import type {
  IndependenceLevel,
  LevelChange,
  StepOutcome,
} from '@/infra/math/equation/equation_independence'
import { equationLatexWith } from '@/infra/math/equation/equation_latex'
import { generateOptions } from '@/infra/math/equation/equation_options'
import { getUnhelpfulReason } from '@/infra/math/equation/equation_solver'
import { startSystem, systemStage, type PairMove } from '@/infra/math/system/system_moves'
import { generateSystemOptions, type SystemOption } from '@/infra/math/system/system_options'
import { activeEquation, correctSystemMoves, isPairMove } from '@/infra/math/system/system_solver'
import { pairLatex, systemPairOf } from '@/infra/math/system/system_source'
import {
  fillsSystemHole,
  systemHint,
  systemHole,
  typedSystemMove,
} from '@/infra/math/system/system_typed'
import type { SystemMethod, SystemMove } from '@/infra/math/system/system_types'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import type { QuestionEquationBlock, UserAnswer } from '../../types'
import { readSystemAnswer } from '../../utils/answerChecking'
import { AlgebraLine } from '../AlgebraQuestion/AlgebraLine'
import { AlgebraOptionList } from '../AlgebraQuestion/AlgebraOptionList'
import { AlgebraTypingPanel } from '../AlgebraQuestion/AlgebraTypingPanel'
import { EQUATION_LEVELS, STEP_BUTTON } from '../EquationQuestion/DynamicEquationQuestion'
import { EquationOptionButtons } from '../EquationQuestion/EquationOptionButtons'
import { EquationTypingControls } from '../EquationQuestion/EquationTypingControls'
import { NotebookRule } from '../EquationQuestion/NotebookRow'
import { TypedLineRow } from '../EquationQuestion/TypedLineRow'
import { NOTE_KEYS } from '../EquationQuestion/equationLabels'
import { useEquationStep } from '../EquationQuestion/useEquationStep'
import { IndependenceBar } from '../shared/IndependenceBar'
import { StepFeedback, type FeedbackTone } from '../shared/StepFeedback'
import { useIndependence } from '../shared/useIndependence'
import { MethodChoice } from './MethodChoice'
import { SystemPlayedMove } from './SystemPlayedMove'
import { SystemSolvedPanel } from './SystemSolvedPanel'
import { replaySystemMoves } from './replaySystemMoves'
import { SYSTEM_NOTE_KEYS, systemCaption } from './systemLabels'

interface SystemQuestionProps {
  question: QuestionEquationBlock
  answer: UserAnswer
  onChange: (answer: UserAnswer) => void
  t: (key: string) => string
  prompt: React.ReactNode
  /** The student's saved equation independence level, when the host keeps one. */
  level?: IndependenceLevel
  onLevelChange?: (level: IndependenceLevel) => void
}

/** A move of the pair being worked on: what is typed, wrong picks, and how it went. */
interface PairDraft {
  typed: string
  rejected: string[]
  attempts: number
  hinted: boolean
}

const EMPTY_DRAFT: PairDraft = { typed: '', rejected: [], attempts: 0, hinted: false }

/** A note under the notebook, as markdown (captions and hints carry math). */
interface Message {
  tone: FeedbackTone
  text: string
}

/**
 * A system of two equations, solved line by line. While the pair is reduced
 * (and when a value goes back) the student picks the next line among correct
 * ones and typical mistakes (level 1), fills its blank (2) or writes it (3–4);
 * the one-unknown equations in between work as in dynamic mode. When the
 * author left the method open, the student picks it first.
 */
export function SystemQuestion(props: SystemQuestionProps) {
  const { question, answer, onChange, t, prompt } = props
  const [attempt, setAttempt] = useState(0)
  const [draft, setDraft] = useState<PairDraft>(EMPTY_DRAFT)
  const [message, setMessage] = useState<Message | null>(null)
  const independence = useIndependence({
    startLevel: question.startLevel,
    auto: question.autoLevel ?? true,
    top: 4,
    level: props.level,
    onLevelChange: props.onLevelChange,
  })
  const level = independence.progress.level
  const start = useMemo(() => {
    const pair = systemPairOf(question)
    return pair && startSystem(pair)
  }, [question])
  const saved = useMemo(() => readSystemAnswer(answer), [answer])
  const method = question.systemMethod ?? saved.method
  const played = useMemo(
    () => (start ? replaySystemMoves(start, saved.moves) : []),
    [start, saved.moves],
  )
  const current = played.at(-1)?.after ?? start
  const stage = current ? systemStage(current) : 'done'
  const active = (current && stage === 'single' && activeEquation(current)) || undefined
  const letter = current?.single?.letter ?? 'x'
  const optionCount = question.optionCount ?? 3
  const seed = `${question.id}:${attempt}:${played.length}`
  const pairMoves = useMemo(
    () =>
      current && method && (stage === 'reduce' || stage === 'back')
        ? correctSystemMoves(current, method).filter(isPairMove)
        : [],
    [current, method, stage],
  )
  const pairOptions = useMemo(
    () =>
      current && method && level === 1 && pairMoves.length
        ? generateSystemOptions(current, method, seed, optionCount)
        : [],
    [current, method, level, pairMoves.length, seed, optionCount],
  )
  const stepOptions = useMemo(
    () => (active && level < 4 ? generateOptions(active, seed, optionCount) : []),
    [active, level, seed, optionCount],
  )

  const save = (moves: SystemMove[], chosen: SystemMethod | null = saved.method) =>
    onChange({ type: 'system', method: question.systemMethod ? null : chosen, moves })

  const announce = (change: LevelChange) => {
    if (change === 'up') setMessage({ tone: 'good', text: t('equationLevelUp') })
    else if (change === 'down') setMessage({ tone: 'hint', text: t('equationLevelDown') })
    else setMessage(null)
  }

  const keep = (move: SystemMove, outcome: StepOutcome) => {
    announce(independence.record(outcome))
    setDraft(EMPTY_DRAFT)
    save([...played.map((p) => p.move), move])
  }

  const step = useEquationStep({
    active,
    level,
    letter,
    onCommit: (op, outcome) => keep({ kind: 'step', op }, outcome),
    onNote: (note) => setMessage(note && { tone: note.tone, text: t(note.key) }),
  })

  if (!start || !current) return <div className="flex flex-col gap-content-gap">{prompt}</div>

  const main: PairMove | undefined = pairMoves[0]
  const hole = level === 2 && main ? systemHole(current, main) : null

  const advance = (move: PairMove) =>
    keep(move, { helpful: true, hinted: draft.hinted, attempts: draft.attempts })

  const miss = (tone: FeedbackTone, text: string, rejectedKey?: string) => {
    setDraft((d) => ({
      ...d,
      attempts: d.attempts + 1,
      rejected: rejectedKey ? [...d.rejected, rejectedKey] : d.rejected,
    }))
    setMessage({ tone, text })
  }

  const choose = (option: SystemOption) =>
    option.correct
      ? advance(option.move)
      : miss('hint', t(SYSTEM_NOTE_KEYS[option.reason]), option.key)

  const check = () => {
    if (!method || !main) return
    if (hole) {
      const fits = fillsSystemHole(draft.typed, hole)
      if (fits === null) return miss('bad', t('algebraTypedUnreadable'))
      return fits ? advance(main) : miss('bad', t('algebraBlankWrong'))
    }
    const found = typedSystemMove(draft.typed, current, method)
    if (found === 'unreadable') return miss('bad', t('algebraTypedUnreadable'))
    return found ? advance(found) : miss('bad', t('algebraLineWrong'))
  }

  const showHint = () => {
    if (!method) return
    setDraft((d) => ({ ...d, hinted: true }))
    const hint = systemHint(current, method)
    if (hint?.kind !== 'move') return
    setMessage({
      tone: 'hint',
      text: `${t('algebraHintMove')} ${systemCaption(hint.move, current, t)}`,
    })
  }

  const restartStep = () => {
    setDraft(EMPTY_DRAFT)
    step.restart()
    setMessage(null)
  }
  const undo = () => {
    restartStep()
    save(played.slice(0, -1).map((p) => p.move))
  }
  // Starting over also reopens the method when the student picked it.
  const reset = () => {
    restartStep()
    setAttempt((n) => n + 1)
    save([], null)
  }
  const selectLevel = (next: IndependenceLevel) => {
    independence.setLevel(next)
    restartStep()
  }
  const chooseMethod = (next: SystemMethod) => {
    restartStep()
    save([], next)
  }

  const last = played.at(-1)
  const lastEquation = last?.move.kind === 'step' ? activeEquation(last.before) : null
  const note: Message | null =
    message ??
    (last?.move.kind === 'step' && !last.helpful && lastEquation && stage === 'single'
      ? { tone: 'hint', text: t(NOTE_KEYS[getUnhelpfulReason(lastEquation, last.move.op)]) }
      : null)
  const writing = stage === 'single' && step.writing

  const controls = () => {
    if (!method) return <MethodChoice onChoose={chooseMethod} t={t} />
    if (stage === 'done') {
      return <SystemSolvedPanel original={start.original} found={current.found} t={t} />
    }
    if (stage === 'single') {
      return writing ? (
        <EquationTypingControls
          level={level}
          picked={step.draft.picked}
          onCheck={step.checkLine}
          onChangeMove={restartStep}
          onPick={step.pick}
          onHint={step.showHint}
          t={t}
        />
      ) : (
        <EquationOptionButtons
          options={stepOptions}
          onChoose={step.pick}
          onHint={step.showHint}
          letter={letter}
          t={t}
        />
      )
    }
    if (level === 1) {
      return (
        <AlgebraOptionList
          options={pairOptions}
          rejected={draft.rejected}
          compact={false}
          prompt={t('algebraPrompt')}
          onChoose={choose}
          onHint={showHint}
          t={t}
        />
      )
    }
    return (
      <AlgebraTypingPanel
        level={hole ? 2 : 3}
        value={draft.typed}
        prompt={t(hole ? 'algebraComplete' : 'algebraWrite')}
        onValue={(typed) => setDraft((d) => ({ ...d, typed }))}
        onCheck={check}
        onHint={showHint}
        t={t}
      />
    )
  }

  return (
    <div className="flex flex-col gap-content-gap">
      {prompt}
      <IndependenceBar
        progress={independence.progress}
        levels={EQUATION_LEVELS}
        onSelect={selectLevel}
        t={t}
      />

      <div
        aria-live="polite"
        className="rounded-xl border border-border/40 bg-background/60 dark:bg-card px-2 py-section-sm"
      >
        <AlgebraLine latex={pairLatex(start.pair)} />
        {played.map((p, index) => (
          <SystemPlayedMove key={index} played={p} t={t} />
        ))}
        {method && hole && (
          <AlgebraLine latex={hole.latex} className="mt-2 text-muted-foreground" />
        )}
        {writing && (
          <>
            <NotebookRule />
            <TypedLineRow
              level={level as 2 | 3 | 4}
              draft={step.draft}
              onDraft={step.updateDraft}
              givenLeft={
                step.expected?.length === 1
                  ? equationLatexWith(step.expected[0], { letter }).left
                  : undefined
              }
              operation={step.draft.picked}
              onSubmit={step.checkLine}
              letter={letter}
              t={t}
            />
          </>
        )}
      </div>

      {note && (
        <StepFeedback tone={note.tone}>
          <MathMarkdown content={note.text} />
        </StepFeedback>
      )}

      {controls()}

      {played.length > 0 && (
        <div className="flex gap-1">
          <button type="button" onClick={undo} className={STEP_BUTTON}>
            <Undo2 className="w-3.5 h-3.5" />
            {t('equationUndo')}
          </button>
          <button type="button" onClick={reset} className={STEP_BUTTON}>
            <RotateCcw className="w-3.5 h-3.5" />
            {t('equationReset')}
          </button>
        </div>
      )}
    </div>
  )
}
