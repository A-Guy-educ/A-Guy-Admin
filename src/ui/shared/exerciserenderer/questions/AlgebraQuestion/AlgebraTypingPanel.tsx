import React from 'react'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import { HintLink } from '../shared/HintLink'

interface AlgebraTypingPanelProps {
  /** 2 fills the blank (□ = …), 3 writes the whole next line. */
  level: 2 | 3
  value: string
  prompt: string
  onValue: (value: string) => void
  onCheck: () => void
  onHint: () => void
  t: (key: string) => string
}

/** Under the notebook at the higher levels: one field and the check button. */
export function AlgebraTypingPanel(props: AlgebraTypingPanelProps) {
  const { level, value, prompt, onValue, onCheck, onHint, t } = props
  return (
    <div className="flex flex-col gap-content-gap-xs">
      <div className="flex items-center justify-between gap-content-gap-xs">
        <p className="text-body-md font-semibold text-foreground">{prompt}</p>
        <HintLink onClick={onHint} t={t} />
      </div>
      <div dir="ltr" className="flex items-center gap-content-gap-xs max-w-md mx-auto w-full">
        {level === 2 && (
          <span className="shrink-0 text-heading-lg">
            <MathMarkdown content={'$\\square =$'} />
          </span>
        )}
        <input
          type="text"
          dir="ltr"
          value={value}
          onChange={(e) => onValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              onCheck()
            }
          }}
          aria-label={t(level === 2 ? 'algebraBlankField' : 'algebraLineField')}
          placeholder={level === 2 ? '?' : t('algebraLineField')}
          autoComplete="off"
          spellCheck={false}
          className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-2 text-center text-body-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
      </div>
      <button
        type="button"
        onClick={onCheck}
        className="min-h-10 rounded-lg bg-primary px-3 text-body-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors duration-normal"
      >
        {t('algebraCheck')}
      </button>
    </div>
  )
}
