import React from 'react'
import { cn } from '@/infra/utils/ui'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'

interface AlgebraLineProps {
  latex: string
  /** Lines after the first start with `=`. */
  continued?: boolean
  className?: string
}

/** One notebook row. Math stays LTR on Hebrew pages. */
export function AlgebraLine({ latex, continued, className }: AlgebraLineProps) {
  return (
    <div
      dir="ltr"
      className={cn(
        'flex items-center justify-center gap-content-gap-xs max-w-md mx-auto text-center text-heading-xl font-normal',
        className,
      )}
    >
      {continued && <span className="text-foreground">=</span>}
      <MathMarkdown content={`$${latex}$`} />
    </div>
  )
}
