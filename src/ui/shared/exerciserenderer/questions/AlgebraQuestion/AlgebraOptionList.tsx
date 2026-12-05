import React from 'react'
import { cn } from '@/infra/utils/ui'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import type { AlgebraOption } from '@/infra/math/algebra/algebra_options'

interface AlgebraOptionListProps {
  options: AlgebraOption[]
  /** Keys already picked wrongly on this line; shown crossed out and disabled. */
  rejected: string[]
  onChoose: (option: AlgebraOption) => void
  t: (key: string) => string
}

/** The candidate next lines, one per row since whole expressions run long. */
export function AlgebraOptionList({ options, rejected, onChoose, t }: AlgebraOptionListProps) {
  return (
    <>
      <p className="text-center text-body-md font-semibold text-foreground">{t('algebraPrompt')}</p>
      <div dir="ltr" className="flex flex-col gap-content-gap-xs max-w-md mx-auto w-full">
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
              <MathMarkdown content={`$${option.key}$`} />
            </button>
          )
        })}
      </div>
    </>
  )
}
