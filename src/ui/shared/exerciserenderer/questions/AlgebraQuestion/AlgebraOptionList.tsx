import React from 'react'
import { cn } from '@/infra/utils/ui'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import { HintLink } from '../shared/HintLink'

/** What a button needs: a stable key and the math it shows. */
interface ListedOption {
  key: string
  display: string
}

interface AlgebraOptionListProps<T extends ListedOption> {
  options: T[]
  /** Keys already picked wrongly on this line; shown crossed out and disabled. */
  rejected: string[]
  /** Short faces (an operation like 4 × 2) sit side by side; whole lines get a row each. */
  compact: boolean
  prompt: string
  onChoose: (option: T) => void
  onHint: () => void
  t: (key: string) => string
}

/** The options for the next step: operations or whole next lines (algebra and systems). */
export function AlgebraOptionList<T extends ListedOption>(props: AlgebraOptionListProps<T>) {
  const { options, rejected, compact, prompt, onChoose, onHint, t } = props
  return (
    <div className="flex flex-col gap-content-gap-xs">
      <div className="flex items-center justify-between gap-content-gap-xs">
        <p className="text-body-md font-semibold text-foreground">{prompt}</p>
        <HintLink onClick={onHint} t={t} />
      </div>
      <div
        dir="ltr"
        className={cn(
          'gap-content-gap-xs',
          compact
            ? cn('grid', options.length === 2 ? 'grid-cols-2' : 'grid-cols-3')
            : 'flex flex-col max-w-md mx-auto w-full',
        )}
      >
        {options.map((option) => {
          const wrong = rejected.includes(option.key)
          return (
            <button
              key={option.key}
              type="button"
              disabled={wrong}
              onClick={() => onChoose(option)}
              className={cn(
                'min-h-14 rounded-xl border px-3 text-heading-lg font-normal text-foreground transition-all duration-normal',
                wrong
                  ? 'border-destructive/50 bg-destructive/5 line-through opacity-60'
                  : 'border-border bg-background hover:border-success/50 hover:bg-success/5 active:scale-[.98]',
              )}
            >
              <MathMarkdown content={`$${option.display}$`} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
